import { intId, route } from "@/lib/api";
import { appointmentRows } from "@/lib/appointments";
import { unbilled } from "@/lib/billing";
import { query } from "@/lib/db";
import { findPatient } from "@/lib/patients";

// What the "New bill" screen needs.
export const GET = route(async ({ request }) => {
  const params = request.nextUrl.searchParams;
  const patient = await findPatient(String(intId(params.get("patient"), "Patient")));
  let appointment = null;
  const id = Number(params.get("appointment"));
  if (id) {
    [appointment = null] = await appointmentRows("a.id = ? AND a.patient_id = ?", [id, patient.id]);
    if (appointment) {
      const [d] = await query("SELECT consultation_fee FROM doctors WHERE id = ?", [appointment.doctor_id]);
      appointment.consultation_fee = d.consultation_fee;
    }
  }
  return {
    patient: { id: patient.id, name: `${patient.first_name} ${patient.last_name}`.trim(), patient_code: patient.patient_code, phone: patient.phone },
    appointment,
    unbilled: await unbilled(patient.id),
  };
});
