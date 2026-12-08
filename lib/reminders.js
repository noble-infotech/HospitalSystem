// Reminders 15 minutes before booked appointments: an on-screen list, and automatic calls through Exotel.
import { DOCTOR_NAME } from "./appointments";
import { query } from "./db";
import { addDays, nowTimeIST, todayIST } from "./format";

const MINUTES = 15;

export const callingOn = () =>
  ["EXOTEL_SID", "EXOTEL_API_KEY", "EXOTEL_API_TOKEN", "EXOTEL_CALLER_ID", "EXOTEL_PATIENT_APP_ID"].every((k) => process.env[k]);

/** Booked appointments starting within the next 15 minutes (clinic time). */
export async function upcoming() {
  const [h, m] = nowTimeIST().split(":").map(Number);
  const later = h * 60 + m + MINUTES;
  const clock = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}:00`;
  // Just before midnight the window runs into tomorrow.
  const windows = [[todayIST(), clock(h * 60 + m), clock(Math.min(later, 1439))]];
  if (later >= 1440) windows.push([addDays(todayIST(), 1), "00:00:00", clock(later - 1440)]);
  return query(
    `SELECT a.id, a.time, a.status, a.patient_id, a.doctor_id,
            TRIM(CONCAT(p.first_name,' ',p.last_name)) AS patient_name, p.phone AS patient_phone,
            ${DOCTOR_NAME} AS doctor_name, u.phone AS doctor_phone,
            (SELECT status FROM reminder_calls r WHERE r.appointment_id = a.id AND r.party = 'patient') AS patient_call,
            (SELECT status FROM reminder_calls r WHERE r.appointment_id = a.id AND r.party = 'doctor') AS doctor_call
       FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN doctors d ON d.id = a.doctor_id JOIN users u ON u.id = d.user_id
      WHERE a.status IN ('scheduled','checked_in') AND (${windows.map(() => "(a.date = ? AND a.time >= ? AND a.time <= ?)").join(" OR ")})
      ORDER BY a.date, a.time`, windows.flat());
}

const international = (phone) => (phone.startsWith("+") ? phone : phone.length === 10 ? `+91${phone}` : `+${phone}`);

// Exotel rings the number and plays the call flow (recorded message) with this app ID.
async function ring(phone, appId) {
  const { EXOTEL_SID: sid, EXOTEL_API_KEY: key, EXOTEL_API_TOKEN: token, EXOTEL_CALLER_ID: callerId } = process.env;
  const response = await fetch(`${process.env.EXOTEL_API_URL || "https://api.exotel.com"}/v1/Accounts/${sid}/Calls/connect.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${key}:${token}`).toString("base64")}` },
    body: new URLSearchParams({
      From: international(phone), CallerId: callerId, CallType: "trans",
      Url: `http://my.exotel.com/${sid}/exoml/start_voice/${appId}`,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Exotel replied ${response.status}: ${(await response.text()).slice(0, 150)}`);
}

export async function runReminders() {
  if (!callingOn()) return;
  const patientApp = process.env.EXOTEL_PATIENT_APP_ID;
  for (const a of await upcoming()) {
    const calls = [];
    // No need to call a patient who is already waiting at the clinic.
    if (a.status === "scheduled") calls.push(["patient", a.patient_phone, patientApp]);
    // Doctors are only called if a separate call flow is set up for them.
    if (process.env.EXOTEL_DOCTOR_APP_ID) calls.push(["doctor", a.doctor_phone, process.env.EXOTEL_DOCTOR_APP_ID]);
    for (const [party, phone, appId] of calls) {
      // Claim the call first, so it is made once even if two checks overlap.
      const claim = await query("INSERT IGNORE INTO reminder_calls (appointment_id, party, status) VALUES (?,?,'calling')", [a.id, party]);
      if (!claim.affectedRows) continue;
      let status = "called";
      let detail = "";
      if (!phone) status = "no number";
      else {
        try {
          await ring(phone, appId);
        } catch (e) {
          status = "failed";
          detail = e.message.slice(0, 255);
          console.error(`Reminder call to ${party} for appointment ${a.id} failed: ${detail}`);
        }
      }
      await query("UPDATE reminder_calls SET status = ?, detail = ? WHERE appointment_id = ? AND party = ?", [status, detail, a.id, party]);
      await query("INSERT INTO audit_log (action, patient_id, description) VALUES ('call',?,?)",
        [a.patient_id, `Reminder call to ${party}: ${status}`]);
    }
  }
}

export function startReminders() {
  if (globalThis.reminderTimer) return;
  let busy = false;
  const check = async () => {
    if (busy) return;
    busy = true;
    try { await runReminders(); } catch (e) { console.error("Reminder check failed:", e.message); }
    busy = false;
  };
  globalThis.reminderTimer = setInterval(check, 30000);
  check();
}
