import { ApiError } from "./api";
import { pool, query } from "./db";
import { ALERTS, BLOOD_GROUPS, GENDERS, TEXT_FIELDS, TOBACCO } from "./patientFields";

const PHONE = /^\+?[0-9]{10,13}$/;

export function cleanPatient(body) {
  const data = {};
  const errors = {};
  for (const [name, [, max]] of Object.entries(TEXT_FIELDS)) {
    data[name] = String(body[name] ?? "").trim();
    if (data[name].length > max) errors[name] = `Keep this under ${max} characters.`;
  }
  if (!data.first_name) errors.first_name = "This field is required.";
  if (!PHONE.test(data.phone)) errors.phone = "Enter a valid phone number (10–13 digits).";
  if (data.emergency_contact_phone && !PHONE.test(data.emergency_contact_phone))
    errors.emergency_contact_phone = "Enter a valid phone number (10–13 digits).";
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.email = "Enter a valid email address.";

  const choice = (name, options) => {
    data[name] = String(body[name] ?? "");
    if (!options.some(([v]) => v === data[name])) errors[name] = "Pick one of the options.";
  };
  choice("gender", GENDERS);
  choice("blood_group", BLOOD_GROUPS);
  choice("tobacco_use", TOBACCO);

  const years = String(body.age_years ?? "").trim();
  data.age_years = Number(years);
  if (years === "") errors.age_years = "Enter the age.";
  else if (!(Number.isInteger(data.age_years) && data.age_years >= 0 && data.age_years <= 130)) errors.age_years = "Enter an age from 0 to 130.";

  for (const [name] of ALERTS) data[name] = body[name] === true ? 1 : 0;
  data.consent_given = body.consent_given === true ? 1 : 0;
  if (!data.consent_given) errors.consent_given = "Patient consent is required to register.";

  if (Object.keys(errors).length) throw new ApiError(400, "Please correct the highlighted fields.", errors);
  return data;
}

/** Inserts with the next P000001-style ID; retries if two people save at once. */
export async function insertPatient(data, userId) {
  for (let attempt = 1; ; attempt++) {
    const [{ m }] = await query("SELECT MAX(patient_code) AS m FROM patients");
    const code = `P${String((m ? Number(m.slice(1)) : 0) + 1).padStart(6, "0")}`;
    const row = { ...data, patient_code: code, created_by: userId };
    const columns = Object.keys(row);
    try {
      const [result] = await pool.execute(
        `INSERT INTO patients (${columns.join(",")}, consent_at) VALUES (${columns.map(() => "?").join(",")}, UTC_TIMESTAMP())`,
        Object.values(row),
      );
      return { id: result.insertId, patient_code: code };
    } catch (e) {
      if (e.code !== "ER_DUP_ENTRY" || attempt >= 10) throw e;
    }
  }
}

export async function findPatient(id) {
  if (!/^\d+$/.test(id)) throw new ApiError(404, "Patient not found.");
  const [patient] = await query("SELECT * FROM patients WHERE id = ?", [id]);
  if (!patient) throw new ApiError(404, "Patient not found.");
  return patient;
}
