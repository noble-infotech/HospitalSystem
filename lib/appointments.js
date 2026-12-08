import { query } from "./db";
import { nowTimeIST, todayIST } from "./format";

export const personName = (a) => `COALESCE(NULLIF(TRIM(CONCAT(${a}.first_name,' ',${a}.last_name)),''), ${a}.username)`;
export const DOCTOR_NAME = "CONCAT('Dr. ', COALESCE(NULLIF(TRIM(CONCAT(u.first_name,' ',u.last_name)),''), u.username))";

export const activeDoctors = (q = query) =>
  q(`SELECT d.id, d.specialization, ${DOCTOR_NAME} AS name FROM doctors d JOIN users u ON u.id = d.user_id
      WHERE d.is_active = 1 AND u.is_active = 1 ORDER BY u.first_name`);

export async function appointmentRows(where, params, order = "a.date, a.token", q = query) {
  return q(
    `SELECT a.id, a.patient_id, a.doctor_id, a.date, a.time, a.kind, a.token, a.status, a.reason, a.notes, a.completed_at,
            TRIM(CONCAT(p.first_name,' ',p.last_name)) AS patient_name, p.patient_code, p.phone, ${DOCTOR_NAME} AS doctor_name,
            EXISTS(SELECT 1 FROM consultations c WHERE c.appointment_id = a.id) AS has_consultation,
            (SELECT MAX(i.id) FROM invoices i WHERE i.appointment_id = a.id AND i.is_cancelled = 0) AS invoice_id,
            (SELECT CONCAT(i.fy, '/', IF(i.seq < 10000, LPAD(i.seq, 4, '0'), i.seq)) FROM invoices i
              WHERE i.appointment_id = a.id AND i.is_cancelled = 0 ORDER BY i.id DESC LIMIT 1) AS invoice_number
       FROM appointments a JOIN patients p ON p.id = a.patient_id
       JOIN doctors d ON d.id = a.doctor_id JOIN users u ON u.id = d.user_id
      WHERE ${where} ORDER BY ${order}`,
    params,
  );
}

const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const weekday = (day) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 = Monday

/** Free start times ("HH:MM") for a doctor on a day, plus why there are none. */
export async function freeSlots(doctorId, day, q = query) {
  const [doctor] = await q("SELECT slot_minutes FROM doctors WHERE id = ? AND is_active = 1", [doctorId]);
  if (!doctor) return { slots: [], message: "Pick a doctor and a date." };
  if ((await q("SELECT 1 FROM doctor_leave WHERE doctor_id = ? AND date = ?", [doctorId, day])).length)
    return { slots: [], message: "The doctor is on leave that day." };
  const blocks = await q(
    "SELECT start_time, end_time FROM doctor_availability WHERE doctor_id = ? AND weekday = ? ORDER BY start_time",
    [doctorId, weekday(day)],
  );
  if (!blocks.length) return { slots: [], message: "The doctor doesn't work on that day of the week." };
  const today = todayIST();
  const taken = new Set(
    (await q("SELECT time FROM appointments WHERE doctor_id = ? AND date = ? AND status <> 'cancelled' AND time IS NOT NULL", [doctorId, day]))
      .map((r) => r.time.slice(0, 5)),
  );
  const now = minutes(nowTimeIST());
  const slots = new Set();
  if (day >= today && doctor.slot_minutes > 0) {
    for (const block of blocks) {
      for (let m = minutes(block.start_time); m + doctor.slot_minutes <= minutes(block.end_time); m += doctor.slot_minutes) {
        if (!taken.has(clock(m)) && !(day === today && m <= now)) slots.add(clock(m));
      }
    }
  }
  return { slots: [...slots].sort(), message: slots.size ? "" : "No free slots left that day." };
}
