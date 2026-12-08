import { ApiError, audit, intId, isAdmin, readJson, route } from "@/lib/api";
import { tx } from "@/lib/db";
import { isOwnDoctor, STATUS, TRANSITIONS } from "@/lib/rules";

export const POST = route(async ({ request, user, params }) => {
  const id = intId(params.id, "Appointment");
  const { status } = await readJson(request);
  const appt = await tx(async (q) => {
    const [a] = await q("SELECT id, patient_id, doctor_id, token, status FROM appointments WHERE id = ? FOR UPDATE", [id]);
    if (!a) throw new ApiError(404, "Appointment not found.");
    // Only the doctor (or an admin) starts or finishes a consultation.
    if (["in_consultation", "completed"].includes(status) && !(isAdmin(user) || isOwnDoctor(user, a.doctor_id)))
      throw new ApiError(403, "Only the patient's doctor can do that.");
    if (!TRANSITIONS[a.status].includes(status))
      throw new ApiError(400, `Cannot change from ${STATUS[a.status]} to ${STATUS[status] || "that"}.`);
    const stamp = status === "checked_in" ? ", checked_in_at = UTC_TIMESTAMP()" : status === "completed" ? ", completed_at = UTC_TIMESTAMP()" : "";
    await q(`UPDATE appointments SET status = ?${stamp} WHERE id = ?`, [status, id]);
    return a;
  });
  await audit(request, user, "status", `Token #${appt.token} → ${STATUS[status]}`, appt.patient_id);
  return { ok: true };
});
