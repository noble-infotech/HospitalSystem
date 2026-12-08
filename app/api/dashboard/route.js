import { route } from "@/lib/api";
import { activeDoctors, appointmentRows } from "@/lib/appointments";
import { query } from "@/lib/db";
import { todayIST, utcRange } from "@/lib/format";
import { canSeeCollections } from "@/lib/rules";

export const GET = route(async ({ user }) => {
  const today = todayIST();
  const range = utcRange(today);
  const mine = user.role === "doctor" && user.doctor_id;
  let doctors = await activeDoctors();
  if (mine) doctors = doctors.filter((d) => d.id === mine);
  const appointments = await appointmentRows(mine ? "a.date = ? AND a.doctor_id = ?" : "a.date = ?", mine ? [today, mine] : [today]);
  const onLeave = (await query("SELECT doctor_id FROM doctor_leave WHERE date = ?", [today])).map((r) => r.doctor_id);
  const toBill = await appointmentRows(
    "a.date = ? AND a.status = 'completed' AND NOT EXISTS(SELECT 1 FROM invoices i WHERE i.appointment_id = a.id AND i.is_cancelled = 0)",
    [today], "a.completed_at");
  const [{ n }] = await query("SELECT COUNT(*) AS n FROM patients WHERE created_at >= ? AND created_at < ?", range);
  let collected = null;
  if (canSeeCollections(user)) {
    [{ s: collected }] = await query(
      "SELECT COALESCE(SUM(amount),0) AS s FROM payments WHERE is_void = 0 AND received_at >= ? AND received_at < ?", range);
  }
  return { today, doctors: doctors.map((d) => ({ ...d, on_leave: onLeave.includes(d.id) })), appointments, toBill, newPatients: n, collected };
});
