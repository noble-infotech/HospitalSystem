import { ApiError, intId, text } from "./api";
import { appointmentRows } from "./appointments";
import { query } from "./db";
import { isDay } from "./format";
import { ALL_TEETH, CONDITIONS, isOwnDoctor } from "./rules";

export const parseChart = (v) => (typeof v === "string" ? JSON.parse(v || "{}") : v || {});

export async function latestChart(patientId) {
  const [row] = await query(
    `SELECT c.dental_chart FROM consultations c JOIN appointments a ON a.id = c.appointment_id
      WHERE a.patient_id = ? AND JSON_LENGTH(c.dental_chart) > 0 ORDER BY a.date DESC, c.id DESC LIMIT 1`, [patientId]);
  return row ? parseChart(row.dental_chart) : {};
}

export const treatments = (where, params, q = query) =>
  q(`SELECT t.id, t.teeth, t.notes, t.price, t.status, t.completed_on, p.name,
            EXISTS(SELECT 1 FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id
                    WHERE ii.treatment_id = t.id AND i.is_cancelled = 0) AS billed
       FROM treatment_items t JOIN procedures_list p ON p.id = t.procedure_id
      WHERE ${where} ORDER BY CAST(t.status AS CHAR), t.created_at, t.id`, params);

/** The appointment, if this user may open its clinical record. */
export async function visitFor(user, idParam) {
  const [appt] = await appointmentRows("a.id = ?", [intId(idParam, "Visit")]);
  if (!appt) throw new ApiError(404, "Visit not found.");
  if (user.role === "doctor" && !isOwnDoctor(user, appt.doctor_id))
    throw new ApiError(403, "Doctors can only open their own patients' visits.");
  return appt;
}

export function cleanChart(chart) {
  if (!chart || typeof chart !== "object" || Array.isArray(chart)) throw new ApiError(400, "Dental chart data is malformed.");
  const tidy = {};
  for (const [tooth, conditions] of Object.entries(chart)) {
    if (!ALL_TEETH.has(tooth)) throw new ApiError(400, `Unknown tooth number ${tooth.slice(0, 5)}.`);
    if (!Array.isArray(conditions) || conditions.some((c) => !CONDITIONS.some(([code]) => code === c)))
      throw new ApiError(400, `Unknown condition on tooth ${tooth}.`);
    const list = CONDITIONS.map(([code]) => code).filter((code) => conditions.includes(code));
    if (list.length) tidy[tooth] = list;
  }
  return tidy;
}

/** "36 37" or "36,37" → "36, 37". Empty means the whole mouth. */
export function cleanTeeth(value) {
  const teeth = String(value ?? "").split(/[\s,]+/).filter(Boolean);
  const bad = teeth.filter((t) => !ALL_TEETH.has(t));
  if (bad.length) throw new ApiError(400, `Not a valid tooth number: ${bad.join(", ").slice(0, 60)}. Use FDI numbers like 11–48 or 51–85.`);
  return [...new Set(teeth)].join(", ").slice(0, 60);
}

export function cleanRecord(body) {
  const number = (name, label, max, decimals = 0) => {
    const raw = String(body[name] ?? "").trim();
    if (!raw) return null;
    const n = Number(raw);
    if (!(n >= 0 && n <= max) || (!decimals && !Number.isInteger(n))) throw new ApiError(400, `${label}: enter a number from 0 to ${max}.`);
    return decimals ? n.toFixed(decimals) : n;
  };
  const hygiene = String(body.oral_hygiene ?? "");
  if (!["", "good", "fair", "poor"].includes(hygiene)) throw new ApiError(400, "Choose oral hygiene from the list.");
  const followUp = String(body.follow_up_date ?? "");
  if (followUp && !isDay(followUp)) throw new ApiError(400, "Enter a valid follow-up date.");
  const record = {
    bp_systolic: number("bp_systolic", "BP systolic", 350),
    bp_diastolic: number("bp_diastolic", "BP diastolic", 250),
    pulse: number("pulse", "Pulse", 300),
    blood_sugar: number("blood_sugar", "Blood sugar", 1500),
    weight_kg: number("weight_kg", "Weight", 500, 1),
    oral_hygiene: hygiene,
    follow_up_date: followUp || null,
    dental_chart: JSON.stringify(cleanChart(body.dental_chart ?? {})),
  };
  for (const name of ["complaints", "extraoral_findings", "intraoral_findings", "investigations", "diagnosis", "prescription", "advice"])
    record[name] = text(body[name], 5000);
  return record;
}
