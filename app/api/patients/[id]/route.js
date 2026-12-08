import { audit, readJson, route } from "@/lib/api";
import { query } from "@/lib/db";
import { cleanPatient, findPatient } from "@/lib/patients";
import { appointmentRows, DOCTOR_NAME } from "@/lib/appointments";
import { invoiceRows, unbilled } from "@/lib/billing";
import { canSeeClinical } from "@/lib/rules";
import { latestChart, treatments } from "@/lib/visits";

export const GET = route(async ({ request, user, params }) => {
  const patient = await findPatient(params.id);
  await audit(request, user, "view", `Viewed ${patient.patient_code}`, patient.id);
  const data = {
    patient,
    appointments: await appointmentRows("a.patient_id = ?", [patient.id], "a.date DESC, a.token DESC"),
    invoices: await invoiceRows("i.patient_id = ?", [patient.id]),
    unbilledCount: (await unbilled(patient.id)).length,
    clinical: null,
  };
  // Receptionists never receive clinical information.
  if (canSeeClinical(user)) {
    data.clinical = {
      chart: await latestChart(patient.id),
      treatments: await treatments("t.patient_id = ? AND t.status <> 'cancelled'", [patient.id]),
      visits: await query(
        `SELECT c.id, a.id AS appointment_id, a.date, a.doctor_id, c.complaints, c.diagnosis, ${DOCTOR_NAME} AS doctor_name
           FROM consultations c JOIN appointments a ON a.id = c.appointment_id JOIN doctors d ON d.id = a.doctor_id
           JOIN users u ON u.id = d.user_id WHERE a.patient_id = ? ORDER BY a.date DESC, c.id DESC`, [patient.id]),
    };
  }
  return data;
});

export const PUT = route(async ({ request, user, params }) => {
  const patient = await findPatient(params.id);
  const data = cleanPatient(await readJson(request));
  const columns = Object.keys(data);
  const changed = columns.filter((c) => String(data[c] ?? "") !== String(patient[c] ?? ""));
  await query(
    `UPDATE patients SET ${columns.map((c) => `${c} = ?`).join(",")}, consent_at = COALESCE(consent_at, UTC_TIMESTAMP()) WHERE id = ?`,
    [...Object.values(data), patient.id],
  );
  await audit(request, user, "update", `Edited ${patient.patient_code}: ${changed.join(", ") || "no fields"}`, patient.id);
  return { id: patient.id };
});
