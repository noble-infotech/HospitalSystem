import { ApiError, audit, intId, readJson, route } from "@/lib/api";
import { query } from "@/lib/db";
import { todayIST } from "@/lib/format";
import { saveStaff } from "@/lib/staff";

export const GET = route(async ({ params }) => {
  const id = intId(params.id, "Staff member");
  const [staff] = await query("SELECT id, username, first_name, last_name, role, phone, email, is_active FROM users WHERE id = ?", [id]);
  if (!staff) throw new ApiError(404, "Staff member not found.");
  const [doctor] = await query("SELECT * FROM doctors WHERE user_id = ?", [id]);
  const availability = doctor
    ? await query("SELECT weekday, start_time, end_time FROM doctor_availability WHERE doctor_id = ? ORDER BY weekday, start_time", [doctor.id]) : [];
  const leaves = doctor
    ? await query("SELECT id, date, reason FROM doctor_leave WHERE doctor_id = ? AND date >= ? ORDER BY date", [doctor.id, todayIST()]) : [];
  return { staff, doctor: doctor || null, availability, leaves };
}, { admin: true });

export const PUT = route(async ({ request, user, params }) => {
  const body = await readJson(request);
  const saved = await saveStaff(body, intId(params.id, "Staff member"), user);
  await audit(request, user, "update", `Edited staff login ${body.username} (${body.role})`);
  return saved;
}, { admin: true });
