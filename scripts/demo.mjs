// Demo staff, dentists, patients, a past visit with a part-paid bill, and today's appointments.
import { addDays, nowTimeIST, todayIST } from "../lib/format.js";
import { hashPassword } from "../lib/password.js";
import { billNumber, financialYear } from "../lib/rules.js";

const PASSWORD = "Clinic@2026";
const days = (list, from, to) => list.map((d) => [d, from, to]);
const DOCTORS = [
  ["dr.kumar", "Arjun", "Kumar", "Dental Surgeon", "BDS", 300, 30,
    [...days([0, 1, 2, 3, 4, 5], "09:00", "13:00"), ...days([0, 1, 2, 3, 4], "17:00", "20:00")]],
  ["dr.meena", "Meena", "Rao", "Orthodontist", "BDS, MDS (Orthodontics)", 500, 20, days([0, 1, 2, 3, 4, 5], "10:00", "14:00")],
  ["dr.sameer", "Sameer", "Iyer", "Endodontist", "BDS, MDS (Endodontics)", 500, 45, days([0, 2, 4, 5], "16:00", "20:00")],
];
const PEOPLE = [
  ["Ravi", "Shankar", "M", 45, "9840011111", "Penicillin", { has_diabetes: 1, current_medications: "Metformin 500mg twice daily", tobacco_use: "smoking", dental_history: "Filling on 46 in 2021. Last check-up 2 years ago.", referred_by: "Google Maps" }],
  ["Lakshmi", "Venkat", "F", 32, "9840022222", "", { has_thyroid_disorder: 1, is_pregnant: 1, current_medications: "Thyroxine 50mcg", referred_by: "Friend (Divya S.)" }],
  ["Aarav", "Menon", "M", 6, "9840033333", "", { has_asthma: 1, dental_history: "First dental visit." }],
  ["Fatima", "Begum", "F", 58, "9840044444", "", { has_hypertension: 1, on_blood_thinners: 1, current_medications: "Amlodipine 5mg, Aspirin 75mg", dental_history: "Upper partial denture since 2018." }],
  ["Karthik", "Raj", "M", 27, "9840055555", "", { tobacco_use: "chewing", referred_by: "Instagram" }],
  ["Divya", "Subramanian", "F", 24, "9840066666", "Sulfa drugs", { dental_history: "Braces 2012–2014." }],
];

export async function demo(db) {
  const hash = await hashPassword(PASSWORD);
  const one = async (sql, params = []) => (await db.execute(sql, params))[0][0];
  const insert = async (table, row) => (await db.execute(
    `INSERT INTO ${table} (${Object.keys(row).join(",")}) VALUES (${Object.keys(row).map(() => "?").join(",")})`, Object.values(row)))[0].insertId;

  async function user(username, first_name, last_name, role, phone = "") {
    await db.execute(
      `INSERT INTO users (username, password_hash, first_name, last_name, role, phone) VALUES (?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), first_name = VALUES(first_name), last_name = VALUES(last_name)`,
      [username, hash, first_name, last_name, role, phone]);
    return (await one("SELECT id FROM users WHERE username = ?", [username])).id;
  }
  const admin = await user("admin", "Clinic", "Owner", "admin");
  await user("reception", "Priya", "Nair", "receptionist", "9876500001");
  await user("nurse", "Anita", "Joseph", "nurse");

  const doctors = [];
  for (const [username, first, last, specialization, qualification, fee, slot, blocks] of DOCTORS) {
    const userId = await user(username, first, last, "doctor");
    const details = { specialization, qualification, consultation_fee: fee, slot_minutes: slot, registration_number: `A-${1000 + doctors.length * 137}` };
    let id = (await one("SELECT id FROM doctors WHERE user_id = ?", [userId]))?.id;
    if (id) await db.execute("UPDATE doctors SET specialization=?, qualification=?, consultation_fee=?, slot_minutes=?, registration_number=? WHERE id=?", [...Object.values(details), id]);
    else id = await insert("doctors", { user_id: userId, ...details });
    await db.execute("DELETE FROM doctor_availability WHERE doctor_id = ?", [id]);
    for (const [weekday, start_time, end_time] of blocks) await insert("doctor_availability", { doctor_id: id, weekday, start_time, end_time });
    doctors.push({ id, name: `Dr. ${first} ${last}`, fee, slot, blocks });
  }

  const patients = [];
  for (const [first_name, last_name, gender, age_years, phone, allergies, extra] of PEOPLE) {
    let id = (await one("SELECT id FROM patients WHERE phone = ? AND first_name = ?", [phone, first_name]))?.id;
    if (!id) {
      const last = (await one("SELECT MAX(patient_code) AS m FROM patients")).m;
      id = await insert("patients", {
        patient_code: `P${String((last ? Number(last.slice(1)) : 0) + 1).padStart(6, "0")}`,
        first_name, last_name, gender, age_years, phone, allergies, address: "", current_medications: "", medical_history: "",
        dental_history: "", ...extra, consent_given: 1, created_by: admin,
      });
      await db.execute("UPDATE patients SET consent_at = UTC_TIMESTAMP() WHERE id = ?", [id]);
    }
    patients.push(id);
  }

  const today = todayIST();
  const appointment = async (patient_id, doctor, date, time, extra = {}) => {
    const { t } = await one("SELECT COALESCE(MAX(token),0)+1 AS t FROM appointments WHERE doctor_id = ? AND date = ?", [doctor.id, date]);
    return insert("appointments", { patient_id, doctor_id: doctor.id, date, time, token: t, created_by: admin, ...extra });
  };

  // A past visit with a chart, a treatment plan and a part-paid bill, so every screen has something in it.
  const [ravi] = patients;
  if (!(await one("SELECT 1 AS x FROM consultations c JOIN appointments a ON a.id = c.appointment_id WHERE a.patient_id = ?", [ravi]))) {
    const past = addDays(today, -14);
    const old = await appointment(ravi, doctors[0], past, "10:00", { reason: "Toothache", status: "completed" });
    await insert("consultations", {
      appointment_id: old, bp_systolic: 138, bp_diastolic: 88, pulse: 78, blood_sugar: 162,
      complaints: "Pain in lower left back tooth for 4 days, worse at night and with cold water.",
      extraoral_findings: "No facial swelling. Mouth opening normal.",
      intraoral_findings: "Deep caries 36. Generalised calculus. Gums bleed on probing.",
      oral_hygiene: "fair", investigations: "IOPA 36: deep caries involving pulp, no periapical lesion.",
      dental_chart: JSON.stringify({ 18: ["impacted"], 24: ["caries"], 28: ["missing"], 36: ["caries"], 46: ["filled"] }),
      diagnosis: "36 irreversible pulpitis. 24 dentine caries. Chronic generalised gingivitis.",
      prescription: "Amoxicillin 500mg — 1-1-1 — 5 days\nIbuprofen 400mg + Paracetamol 325mg — SOS for pain",
      advice: "Warm saline rinses. Avoid chewing on the left side until the RCT is complete.",
      follow_up_date: today,
    });
    const done = [];
    for (const [name, teeth, price, isDone, notes = ""] of [
      ["IOPA X-ray (per film)", "36", 200, true],
      ["Root canal treatment — molar", "36", 5500, true, "1st sitting: access opening, working length"],
      ["Composite filling (per tooth)", "24", 1200, false],
      ["Scaling & polishing", "", 1200, false],
      ["Porcelain-fused-to-metal (PFM) crown", "36", 4000, false],
    ]) {
      const procedure = await one("SELECT id FROM procedures_list WHERE name = ?", [name]);
      if (!procedure) continue; // renamed on the price list
      const id = await insert("treatment_items", {
        patient_id: ravi, procedure_id: procedure.id, teeth, notes, price, planned_at: old, created_by: admin,
        ...(isDone && { status: "completed", done_at: old, doctor_id: doctors[0].id, completed_on: past }),
      });
      if (isDone) done.push([id, teeth ? `${name} — tooth ${teeth}` : name, price]);
    }
    const fy = financialYear(past);
    const { s } = await one("SELECT COALESCE(MAX(seq),0)+1 AS s FROM invoices WHERE fy = ?", [fy]);
    const total = doctors[0].fee + done.reduce((sum, [, , price]) => sum + price, 0);
    const bill = await insert("invoices", {
      fy, seq: s, patient_id: ravi, appointment_id: old, date: past, subtotal: total, total, notes: "RCT 36 — balance at next sitting", created_by: admin,
    });
    await insert("invoice_items", { invoice_id: bill, description: `Consultation — ${doctors[0].name}`, quantity: 1, unit_price: doctors[0].fee });
    for (const [treatment_id, description, unit_price] of done) await insert("invoice_items", { invoice_id: bill, description, quantity: 1, unit_price, treatment_id });
    await db.execute(
      "INSERT INTO payments (invoice_id, amount, mode, reference, received_by, received_at) VALUES (?,3000,'upi','UPI 4122 8890 1734',?, UTC_TIMESTAMP() - INTERVAL 14 DAY)",
      [bill, admin]);
    console.log(`Sample visit and bill ${billNumber({ fy, seq: s })} added.`);
  }

  // Today's schedule for whichever doctors work today.
  const weekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  for (const [i, doctor] of doctors.entries()) {
    if (await one("SELECT 1 AS x FROM doctor_leave WHERE doctor_id = ? AND date = ?", [doctor.id, today])) continue;
    const [booked] = await db.execute("SELECT TIME_FORMAT(time,'%H:%i') AS t FROM appointments WHERE doctor_id = ? AND date = ? AND status <> 'cancelled'", [doctor.id, today]);
    const taken = booked.map((r) => r.t);
    const free = [];
    for (const [day, start, end] of doctor.blocks) {
      if (day !== weekday) continue;
      for (let m = minutes(start); m + doctor.slot <= minutes(end); m += doctor.slot)
        if (clock(m) > nowTimeIST().slice(0, 5) && !taken.includes(clock(m))) free.push(clock(m));
    }
    const people = i === 0 ? patients.slice(0, 3) : patients.slice(3, 5);
    for (const [j, patient] of people.entries()) {
      if (!free[j] || (await one("SELECT 1 AS x FROM appointments WHERE patient_id = ? AND date = ?", [patient, today]))) continue;
      const reason = patient === ravi ? "Root canal sitting" : i === 1 ? "Braces review" : "Check-up";
      await appointment(patient, doctor, today, free[j], { reason });
    }
  }
  console.log(`Demo logins: admin, reception, nurse, dr.kumar, dr.meena, dr.sameer (password ${PASSWORD})`);
}
