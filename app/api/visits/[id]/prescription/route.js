import { ApiError, audit, clinic, route } from "@/lib/api";
import { query } from "@/lib/db";
import { canSeeClinical } from "@/lib/rules";
import { treatments, visitFor } from "@/lib/visits";

export const GET = route(async ({ request, user, params }) => {
  const appt = await visitFor(user, params.id);
  const [record] = await query("SELECT * FROM consultations WHERE appointment_id = ?", [appt.id]);
  if (!record) throw new ApiError(404, "No notes have been saved for this visit.");
  const [patient] = await query("SELECT * FROM patients WHERE id = ?", [appt.patient_id]);
  const [doctor] = await query("SELECT specialization, qualification, registration_number FROM doctors WHERE id = ?", [appt.doctor_id]);
  await audit(request, user, "view", `Printed prescription for token #${appt.token}`, patient.id);
  return {
    clinic: clinic(), appointment: appt, record, patient, doctor,
    done: await treatments("t.done_at = ?", [appt.id]),
    planned: await treatments("t.patient_id = ? AND t.status = 'planned'", [patient.id]),
  };
}, { allow: canSeeClinical });
