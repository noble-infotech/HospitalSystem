import { ApiError, audit, readJson, route, text } from "@/lib/api";
import { activeDoctors, appointmentRows, DOCTOR_NAME, freeSlots } from "@/lib/appointments";
import { tx } from "@/lib/db";
import { isDay, todayIST } from "@/lib/format";

export const GET = route(async ({ request, user }) => {
  const params = request.nextUrl.searchParams;
  const day = isDay(params.get("date")) ? params.get("date") : todayIST();
  // Doctors see their own list unless they pick another.
  const doctor = params.has("doctor") ? Number(params.get("doctor")) || 0 : (user.role === "doctor" && user.doctor_id) || 0;
  const rows = await appointmentRows(
    doctor ? "a.date = ? AND a.doctor_id = ?" : "a.date = ?", doctor ? [day, doctor] : [day], "u.first_name, a.doctor_id, a.token");
  return { day, doctor, appointments: rows, doctors: await activeDoctors() };
});

export const POST = route(async ({ request, user }) => {
  const body = await readJson(request);
  const walkIn = body.kind === "walk_in";
  const doctorId = Number(body.doctor_id) || 0;
  const patientId = Number(body.patient_id) || 0;
  const date = walkIn ? todayIST() : String(body.date ?? "");
  const time = walkIn ? null : String(body.time ?? "");
  if (!patientId) throw new ApiError(400, "Choose a patient.");
  if (!isDay(date) || date < todayIST()) throw new ApiError(400, "Appointments can't be booked in the past.");

  const created = await tx(async (q) => {
    // Locking the doctor makes bookings for the same doctor wait their turn.
    const [doctor] = await q(
      `SELECT d.id, ${DOCTOR_NAME} AS name FROM doctors d JOIN users u ON u.id = d.user_id WHERE d.id = ? AND d.is_active = 1 AND u.is_active = 1 FOR UPDATE`, [doctorId]);
    if (!doctor) throw new ApiError(400, "Choose a doctor.");
    const [patient] = await q("SELECT id FROM patients WHERE id = ?", [patientId]);
    if (!patient) throw new ApiError(400, "Choose a patient.");
    if ((await q("SELECT 1 FROM doctor_leave WHERE doctor_id = ? AND date = ?", [doctorId, date])).length)
      throw new ApiError(400, "The doctor is on leave that day.");
    if (!walkIn && !(await freeSlots(doctorId, date, q)).slots.includes(time))
      throw new ApiError(400, "That slot is not available. Pick another time.");
    const [{ m }] = await q("SELECT MAX(token) AS m FROM appointments WHERE doctor_id = ? AND date = ?", [doctorId, date]);
    const token = (m || 0) + 1;
    const result = await q(
      `INSERT INTO appointments (patient_id, doctor_id, date, time, kind, token, status, reason, notes, checked_in_at, created_by)
       VALUES (?,?,?,?,?,?,?,?,?, ${walkIn ? "UTC_TIMESTAMP()" : "NULL"}, ?)`,
      [patientId, doctorId, date, time, walkIn ? "walk_in" : "booked", token, walkIn ? "checked_in" : "scheduled",
        text(body.reason, 255), text(body.notes, 255), user.id]);
    return { id: result.insertId, token, date, doctor: doctor.name };
  });
  await audit(request, user, "create",
    walkIn ? `Walk-in token #${created.token} with ${created.doctor}` : `Booked appointment #${created.token} on ${date} ${time} with ${created.doctor}`, patientId);
  return Response.json(created, { status: 201 });
});
