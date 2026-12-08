import { ApiError, audit, readJson, route, text } from "@/lib/api";
import { DOCTOR_NAME } from "@/lib/appointments";
import { query, tx } from "@/lib/db";
import { todayIST } from "@/lib/format";
import { canMarkDone, canSeeClinical } from "@/lib/rules";
import { cleanRecord, cleanTeeth, latestChart, parseChart, treatments, visitFor } from "@/lib/visits";

export const GET = route(async ({ request, user, params }) => {
  const appt = await visitFor(user, params.id);
  const [patient] = await query("SELECT * FROM patients WHERE id = ?", [appt.patient_id]);
  const [record] = await query("SELECT * FROM consultations WHERE appointment_id = ?", [appt.id]);
  const past = await query(
    `SELECT c.id, a.id AS appointment_id, a.date, c.complaints, c.diagnosis, ${DOCTOR_NAME} AS doctor_name FROM consultations c JOIN appointments a ON a.id = c.appointment_id
       JOIN doctors d ON d.id = a.doctor_id JOIN users u ON u.id = d.user_id
      WHERE a.patient_id = ? AND a.id <> ? ORDER BY a.date DESC, c.id DESC LIMIT 5`, [patient.id, appt.id]);
  for (const visit of past) visit.done = await treatments("t.done_at = ?", [visit.appointment_id]);
  await audit(request, user, "view", `Opened visit notes for token #${appt.token}`, patient.id);
  return {
    appointment: appt,
    patient,
    record: record || null,
    // A new visit starts from the chart of the last one.
    chart: record ? parseChart(record.dental_chart) : await latestChart(patient.id),
    treatments: await treatments("t.patient_id = ? AND t.status <> 'cancelled'", [patient.id]),
    past,
  };
}, { allow: canSeeClinical });

/** Saves the notes and, in the same step, any treatment-plan change or "finish visit". */
export const PUT = route(async ({ request, user, params }) => {
  const appt = await visitFor(user, params.id);
  const body = await readJson(request);
  const record = cleanRecord(body.record || {});
  const columns = Object.keys(record);
  const log = [["update", `Saved consultation for token #${appt.token}`]];

  await tx(async (q) => {
    await q(
      `INSERT INTO consultations (appointment_id, ${columns.join(",")}, updated_by) VALUES (?,${columns.map(() => "?").join(",")},?)
       ON DUPLICATE KEY UPDATE ${columns.map((c) => `${c} = VALUES(${c})`).join(",")}, updated_by = VALUES(updated_by)`,
      [appt.id, ...Object.values(record), user.id]);

    const describe = async (itemId) => {
      const [t] = await q("SELECT p.name, t.teeth FROM treatment_items t JOIN procedures_list p ON p.id = t.procedure_id WHERE t.id = ?", [itemId]);
      return t.teeth ? `${t.name} — tooth ${t.teeth}` : t.name;
    };
    const markDone = async (itemId) => {
      if (!canMarkDone(user)) throw new ApiError(403, "Only the dentist can mark a procedure as done.");
      const r = await q(
        "UPDATE treatment_items SET status='completed', done_at=?, doctor_id=?, completed_on=? WHERE id=? AND patient_id=? AND status='planned'",
        [appt.id, appt.doctor_id, todayIST(), itemId, appt.patient_id]);
      if (!r.affectedRows) throw new ApiError(400, "Only a planned procedure can be marked done.");
    };

    if (body.add) {
      const [procedure] = await q("SELECT id, name, default_price FROM procedures_list WHERE id = ? AND is_active = 1", [Number(body.add.procedure_id) || 0]);
      if (!procedure) throw new ApiError(400, "Choose a procedure.");
      const raw = String(body.add.price ?? "").trim();
      const price = raw === "" ? Number(procedure.default_price) : Number(raw);
      if (!(price >= 0 && price < 1e8)) throw new ApiError(400, "Enter a valid fee.");
      const r = await q(
        "INSERT INTO treatment_items (patient_id, procedure_id, teeth, notes, price, planned_at, created_by) VALUES (?,?,?,?,?,?,?)",
        [appt.patient_id, procedure.id, cleanTeeth(body.add.teeth), text(body.add.notes, 255), price.toFixed(2), appt.id, user.id]);
      const done = body.add.done_today && canMarkDone(user); // a nurse's "done today" is saved as planned
      if (done) await markDone(r.insertId);
      log.push(["update", `Procedure ${done ? "done" : "planned"}: ${await describe(r.insertId)}`]);
    }
    if (body.done_id) {
      await markDone(Number(body.done_id));
      log.push(["update", `Procedure done: ${await describe(Number(body.done_id))}`]);
    }
    if (body.cancel_id) {
      const r = await q("UPDATE treatment_items SET status='cancelled' WHERE id=? AND patient_id=? AND status='planned'",
        [Number(body.cancel_id), appt.patient_id]);
      if (!r.affectedRows) throw new ApiError(400, "Only a planned procedure can be cancelled.");
      log.push(["update", `Procedure removed from plan: ${await describe(Number(body.cancel_id))}`]);
    }
    if (body.finish) {
      if (user.role !== "doctor") throw new ApiError(403, "Only the doctor can finish the visit.");
      const r = await q("UPDATE appointments SET status='completed', completed_at=UTC_TIMESTAMP() WHERE id=? AND status='in_consultation'", [appt.id]);
      if (!r.affectedRows) throw new ApiError(400, "This visit is not in progress.");
      log.push(["status", `Token #${appt.token} → Completed`]);
    }
  });
  for (const [action, description] of log) await audit(request, user, action, description, appt.patient_id);
  return { ok: true };
}, { allow: canSeeClinical });
