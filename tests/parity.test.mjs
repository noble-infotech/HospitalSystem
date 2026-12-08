// The 41 tests of the Django app (clinic/tests.py), one for one, under the same names, then tests of later changes.
// Needs the app running against an EMPTY-ABLE database whose name ends in "_test": these tests wipe it.
import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import mysql from "mysql2/promise";
import { addDays, todayIST } from "../lib/format.js";
import { ALERTS, TOBACCO } from "../lib/patientFields.js";
import { hashPassword } from "../lib/password.js";
import { amountInWords, financialYear, inr } from "../lib/rules.js";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const PW = "Test@pass123";
if (!process.env.DB_NAME?.endsWith("_test")) throw new Error("These tests delete data. Set DB_NAME to a database ending in _test.");

let db, hash, ids, day;
const sql = async (text, params = []) => (await db.query(text, params))[0];
const row = async (text, params) => (await sql(text, params))[0];

before(async () => {
  db = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER,
    password: process.env.DB_PASSWORD, database: process.env.DB_NAME, timezone: "Z", dateStrings: ["DATE"],
  });
  hash = await hashPassword(PW);
  day = addDays(todayIST(), 1);
  while (weekday(day) !== 0) day = addDays(day, 1); // next Monday
});
after(() => db.end());

const weekday = (d) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;

beforeEach(async () => {
  await sql("SET FOREIGN_KEY_CHECKS = 0");
  for (const t of ["reminder_calls", "audit_log", "payments", "invoice_items", "invoices", "treatment_items", "consultations", "appointments",
    "doctor_leave", "doctor_availability", "doctors", "patients", "sessions", "users"]) await sql(`TRUNCATE ${t}`);
  await sql("SET FOREIGN_KEY_CHECKS = 1");
  ids = {};
  for (const [key, username, role, first] of [["admin", "admin", "admin", "Owner"], ["recep", "recep", "receptionist", "Priya"],
    ["drkUser", "drk", "doctor", "Arjun"], ["drmUser", "drm", "doctor", "Meena"]]) {
    ids[key] = await addUser(username, role, first);
  }
  for (const [key, userId, slot] of [["drk", ids.drkUser, 15], ["drm", ids.drmUser, 20]]) {
    ids[key] = (await sql("INSERT INTO doctors (user_id, slot_minutes) VALUES (?,?)", [userId, slot])).insertId;
    for (let wd = 0; wd < 7; wd++) await addHours(ids[key], wd, "09:00", "10:00");
  }
  ids.patient = await addPatient({ patient_code: "P000001", first_name: "Ravi", age_years: 40, phone: "9840011111" });
});

const addUser = async (username, role, first = "") =>
  (await sql("INSERT INTO users (username, password_hash, role, first_name) VALUES (?,?,?,?)", [username, hash, role, first])).insertId;
const addHours = (doctor, wd, from, to) =>
  sql("INSERT INTO doctor_availability (doctor_id, weekday, start_time, end_time) VALUES (?,?,?,?)", [doctor, wd, from, to]);
const addPatient = async (extra) => {
  const data = { gender: "M", address: "", allergies: "", current_medications: "", medical_history: "", dental_history: "", consent_given: 1, ...extra };
  return (await sql("INSERT INTO patients SET ?, consent_at = UTC_TIMESTAMP()", [data])).insertId;
};
const addAppointment = async (extra) => {
  const data = { patient_id: ids.patient, doctor_id: ids.drk, date: todayIST(), kind: "walk_in", status: "checked_in", ...extra };
  const { t } = await row("SELECT COALESCE(MAX(token),0)+1 AS t FROM appointments WHERE doctor_id = ? AND date = ?", [data.doctor_id, data.date]);
  return (await sql("INSERT INTO appointments SET ?", [{ ...data, token: t }])).insertId;
};
const procedure = (name) => row("SELECT id, default_price FROM procedures_list WHERE name = ?", [name]);

async function login(username, password = PW) {
  const res = await fetch(`${BASE}/api/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
  const cookie = res.headers.get("set-cookie")?.split(";")[0];
  const call = async (path, method = "GET", body) => {
    const r = await fetch(`${BASE}/api/${path}`, {
      method, headers: { Cookie: cookie, ...(method !== "GET" && { "Content-Type": "application/json" }) },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    });
    const json = r.headers.get("content-type")?.includes("json");
    return { status: r.status, data: json ? await r.json() : await r.text() };
  };
  call.status = res.status;
  call.cookie = cookie;
  return call;
}
const as = async (username) => {
  const call = await login(username);
  assert.equal(call.status, 200, `login ${username}`);
  return call;
};

const FORM = { first_name: "Divya", gender: "F", age_years: "24", phone: "9840066666", blood_group: "", tobacco_use: "", consent_given: true };
const slots = async (call, doctor, date) => (await call(`slots?doctor=${doctor}&date=${date}`)).data.slots;
const book = (call, time, extra = {}) => call("appointments", "POST", { patient_id: ids.patient, doctor_id: ids.drk, date: day, time, ...extra });
const move = (call, id, status) => call(`appointments/${id}/status`, "POST", { status });
const count = async (table, where = "1=1", params = []) => (await row(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`, params)).n;

// ---------------------------------------------------------------- patients, slots, booking
test("patient codes are sequential", async () => {
  const desk = await as("recep");
  assert.equal((await desk("patients", "POST", FORM)).data.patient_code, "P000002");
  assert.equal((await desk("patients", "POST", FORM)).data.patient_code, "P000003");
});

test("consent is required", async () => {
  const r = await (await as("recep"))("patients", "POST", { ...FORM, consent_given: false });
  assert.equal(r.status, 400);
  assert.ok(r.data.fields.consent_given);
});

test("consent time recorded", async () => {
  const { data } = await (await as("recep"))("patients", "POST", FORM);
  assert.ok((await row("SELECT consent_at FROM patients WHERE id = ?", [data.id])).consent_at);
});

test("slots follow schedule", async () => {
  const desk = await as("recep");
  assert.deepEqual(await slots(desk, ids.drk, day), ["09:00", "09:15", "09:30", "09:45"]);
  assert.deepEqual(await slots(desk, ids.drm, day), ["09:00", "09:20", "09:40"]);
});

test("booked slot disappears and cancel frees it", async () => {
  const desk = await as("recep");
  const { data } = await book(desk, "09:15");
  assert.ok(!(await slots(desk, ids.drk, day)).includes("09:15"));
  await move(desk, data.id, "cancelled");
  assert.ok((await slots(desk, ids.drk, day)).includes("09:15"));
});

test("no slots on leave or in past", async () => {
  const desk = await as("recep");
  await sql("INSERT INTO doctor_leave (doctor_id, date) VALUES (?,?)", [ids.drk, day]);
  assert.deepEqual(await slots(desk, ids.drk, day), []);
  assert.deepEqual(await slots(desk, ids.drk, addDays(todayIST(), -1)), []);
});

test("split shift", async () => {
  await addHours(ids.drk, weekday(day), "17:00", "17:30");
  assert.deepEqual((await slots(await as("recep"), ids.drk, day)).slice(-2), ["17:00", "17:15"]);
});

test("double booking is rejected", async () => {
  const desk = await as("recep");
  await book(desk, "09:00");
  const other = await addPatient({ patient_code: "P000002", first_name: "Other", phone: "9840044444" });
  const r = await book(desk, "09:00", { patient_id: other });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /not available/);
});

test("database blocks double booking even without validation", async () => {
  await addAppointment({ date: day, time: "09:00", kind: "booked", status: "scheduled" });
  await assert.rejects(addAppointment({ date: day, time: "09:00", kind: "booked", status: "scheduled" }), { code: "ER_DUP_ENTRY" });
});

test("same time with different doctor is fine", async () => {
  const desk = await as("recep");
  assert.equal((await book(desk, "09:00")).status, 201);
  assert.equal((await book(desk, "09:00", { doctor_id: ids.drm })).status, 201);
});

test("outside hours rejected", async () => {
  const desk = await as("recep");
  assert.equal((await book(desk, "11:00")).status, 400);
  assert.equal((await book(desk, "09:05")).status, 400);
});

test("tokens per doctor per day", async () => {
  const desk = await as("recep");
  const tokens = [(await book(desk, "09:00")).data.token, (await book(desk, "09:15")).data.token,
    (await book(desk, "09:00", { doctor_id: ids.drm })).data.token];
  assert.deepEqual(tokens, [1, 2, 1]);
});

test("status transitions", async () => {
  const admin = await as("admin");
  const { data } = await book(admin, "09:00");
  assert.equal((await move(admin, data.id, "completed")).status, 400);
  assert.equal((await move(admin, data.id, "checked_in")).status, 200);
  assert.ok((await row("SELECT checked_in_at FROM appointments WHERE id = ?", [data.id])).checked_in_at);
  assert.equal((await move(admin, data.id, "in_consultation")).status, 200);
  assert.equal((await move(admin, data.id, "completed")).status, 200);
  assert.equal((await move(admin, data.id, "cancelled")).status, 400);
});

// ---------------------------------------------------------------- screens and roles
test("login required", async () => {
  assert.equal((await fetch(`${BASE}/api/dashboard`)).status, 401);
});

test("every page renders for admin", async () => {
  const admin = await as("admin");
  const a = (await book(admin, "09:00")).data.id;
  const pages = ["", "patients", "patients/new", `patients/${ids.patient}`, `patients/${ids.patient}/edit`, "appointments",
    "appointments/new", "appointments/new?mode=walkin", "staff", "staff/new", `staff/${ids.drkUser}`, "audit", `visits/${a}`,
    "billing", "collections", "prices", `billing/new?patient=${ids.patient}&appointment=${a}`];
  for (const page of pages) assert.equal((await fetch(`${BASE}/${page}`, { headers: { Cookie: admin.cookie } })).status, 200, page);
  const data = ["dashboard", "patients", `patients/${ids.patient}`, "appointments", "doctors", "staff", `staff/${ids.drkUser}`,
    "audit", `visits/${a}`, "invoices", "collections", "procedures", `invoices/new?patient=${ids.patient}&appointment=${a}`];
  for (const path of data) assert.equal((await admin(path)).status, 200, path);
});

test("receptionist cannot manage staff or see notes", async () => {
  const desk = await as("recep");
  assert.equal((await desk("staff")).status, 403);
  assert.equal((await desk("audit")).status, 403);
  const a = (await book(desk, "09:00")).data.id;
  assert.equal((await desk(`visits/${a}`)).status, 403);
  const { data } = await desk(`patients/${ids.patient}`);
  assert.equal(data.clinical, null); // no visit history, dental chart or treatment plan
  assert.ok(Array.isArray(data.invoices)); // the front desk still sees the bills
});

test("receptionist cannot start consultation", async () => {
  const desk = await as("recep");
  const a = (await book(desk, "09:00")).data.id;
  await move(desk, a, "checked_in");
  assert.equal((await move(desk, a, "in_consultation")).status, 403);
});

test("doctor cannot open other doctor's patient", async () => {
  const a = (await book(await as("recep"), "09:00", { doctor_id: ids.drm })).data.id;
  assert.equal((await (await as("drk"))(`visits/${a}`)).status, 403);
});

test("register patient then book flow", async () => {
  const desk = await as("recep");
  const { data: p } = await desk("patients", "POST", FORM);
  assert.deepEqual(await slots(desk, ids.drk, day), ["09:00", "09:15", "09:30", "09:45"]);
  assert.equal((await book(desk, "09:30", { patient_id: p.id, reason: "Fever" })).status, 201);
  const a = await row("SELECT TIME_FORMAT(time,'%H:%i') AS time, kind, token FROM appointments WHERE patient_id = ?", [p.id]);
  assert.deepEqual({ ...a }, { time: "09:30", kind: "booked", token: 1 });
  const again = await book(desk, "09:30");
  assert.match(again.data.error, /not available/);
  assert.ok(await count("audit_log", "action = 'create' AND patient_id = ?", [p.id]));
});

test("patient without consent cannot register", async () => {
  await (await as("recep"))("patients", "POST", { ...FORM, phone: "9840077777", consent_given: false });
  assert.equal(await count("patients", "phone = '9840077777'"), 0);
});

test("walk-in goes to queue today", async () => {
  await (await as("recep"))("appointments", "POST", { patient_id: ids.patient, doctor_id: ids.drk, kind: "walk_in", reason: "Cough" });
  const a = await row("SELECT date, status, time FROM appointments WHERE kind = 'walk_in'");
  assert.deepEqual({ ...a }, { date: todayIST(), status: "checked_in", time: null });
});

test("full consultation by doctor", async () => {
  const a = await addAppointment({});
  const doctor = await as("drk");
  assert.equal((await move(doctor, a, "in_consultation")).status, 200);
  const r = await doctor(`visits/${a}`, "PUT", {
    record: { complaints: "Fever 2 days", diagnosis: "Viral fever", prescription: "Paracetamol 650 — 1-0-1 — 3 days" }, finish: true,
  });
  assert.equal(r.status, 200);
  assert.equal((await row("SELECT status FROM appointments WHERE id = ?", [a])).status, "completed");
  assert.equal((await row("SELECT diagnosis FROM consultations WHERE appointment_id = ?", [a])).diagnosis, "Viral fever");
  assert.match((await doctor(`visits/${a}/prescription`)).data.record.prescription, /Paracetamol 650/);
});

const NEW_DOCTOR = {
  first_name: "Sameer", last_name: "Iyer", username: "dr.sameer", email: "", phone: "", role: "doctor", is_active: true,
  password: "Strong#Pass2026",
  doctor: { specialization: "Dermatologist", registration_number: "TN-1234", consultation_fee: "600", slot_minutes: "30" },
  availability: [{ weekday: 0, start_time: "16:00", end_time: "18:00" }],
};

test("admin adds doctor with schedule", async () => {
  const admin = await as("admin");
  const r = await admin("staff", "POST", NEW_DOCTOR);
  assert.ok(r.status < 300, JSON.stringify(r.data));
  const { id } = await row("SELECT d.id FROM doctors d JOIN users u ON u.id = d.user_id WHERE u.username = 'dr.sameer'");
  assert.deepEqual(await slots(admin, id, day), ["16:00", "16:30", "17:00", "17:30"]);
  assert.equal((await login("dr.sameer", "Strong#Pass2026")).status, 200);
});

test("admin cannot disable self", async () => {
  const r = await (await as("admin"))(`staff/${ids.admin}`, "PUT", { first_name: "Owner", username: "admin", role: "admin", is_active: false });
  assert.equal(r.status, 400);
  assert.equal((await row("SELECT is_active FROM users WHERE id = ?", [ids.admin])).is_active, 1);
});

test("viewing patient is audited", async () => {
  await (await as("recep"))(`patients/${ids.patient}`);
  assert.ok(await count("audit_log", "action = 'view' AND patient_id = ? AND user_id = ?", [ids.patient, ids.recep]));
  assert.ok(await count("audit_log", "action = 'login' AND user_id = ?", [ids.recep]));
});

// ---------------------------------------------------------------- dental records
const alerts = (p) => ALERTS.filter(([k]) => p[k]).map(([, label]) => label);

test("medical alerts list ticked conditions", async () => {
  await sql("UPDATE patients SET has_diabetes = 1, on_blood_thinners = 1 WHERE id = ?", [ids.patient]);
  const { data } = await (await as("recep"))(`patients/${ids.patient}`);
  assert.deepEqual(alerts(data.patient), ["Diabetes", "Takes blood thinners (aspirin, clopidogrel, warfarin)"]);
});

test("dental chart validation", async () => {
  const a = await addAppointment({ status: "in_consultation" });
  const doctor = await as("drk");
  const save = (dental_chart) => doctor(`visits/${a}`, "PUT", { record: { dental_chart } });
  assert.equal((await save({ 36: ["rct", "caries", "caries"], 11: [] })).status, 200);
  assert.deepEqual((await doctor(`visits/${a}`)).data.chart, { 36: ["caries", "rct"] });
  assert.equal((await save({ 19: ["caries"] })).status, 400); // no tooth 19 in FDI numbering
  assert.equal((await save({ 36: ["painful"] })).status, 400);
});

test("patient codes have no gaps after failed insert", async () => {
  await sql("UPDATE patients SET patient_code = 'P000041' WHERE id = ?", [ids.patient]);
  assert.equal((await (await as("recep"))("patients", "POST", FORM)).data.patient_code, "P000042");
});

test("register dental patient form", async () => {
  const desk = await as("recep");
  const { data } = await desk("patients", "POST", {
    ...FORM, first_name: "Meera", age_years: "52", phone: "9840012345", has_hypertension: true, on_blood_thinners: true,
    tobacco_use: "chewing", dental_history: "RCT on 16 in 2020", current_medications: "Aspirin 75mg",
  });
  const { patient } = (await desk(`patients/${data.id}`)).data;
  assert.deepEqual(alerts(patient), ["High blood pressure", "Takes blood thinners (aspirin, clopidogrel, warfarin)"]);
  assert.equal(TOBACCO.find(([v]) => v === patient.tobacco_use)[1], "Chews tobacco / gutka / paan");
});

// ---------------------------------------------------------------- treatment plan
async function treatmentSetup() {
  return {
    appt: await addAppointment({ status: "in_consultation" }),
    rct: await procedure("Root canal treatment — molar"),
    filling: await procedure("Composite filling (per tooth)"),
  };
}

test("doctor charts teeth and adds procedures", async () => {
  const { appt, rct, filling } = await treatmentSetup();
  const doctor = await as("drk");
  const r = await doctor(`visits/${appt}`, "PUT", {
    record: { complaints: "Pain lower left", dental_chart: { 36: ["caries"], 24: ["caries"] } },
    add: { procedure_id: rct.id, teeth: "36", price: "", done_today: true },
  });
  assert.equal(r.status, 200);
  const chart = (await row("SELECT dental_chart FROM consultations WHERE appointment_id = ?", [appt])).dental_chart;
  assert.deepEqual(typeof chart === "string" ? JSON.parse(chart) : chart, { 24: ["caries"], 36: ["caries"] });
  const item = await row("SELECT status, price, teeth, done_at, doctor_id FROM treatment_items WHERE procedure_id = ?", [rct.id]);
  assert.deepEqual({ ...item }, { status: "completed", price: rct.default_price, teeth: "36", done_at: appt, doctor_id: ids.drk });
  await doctor(`visits/${appt}`, "PUT", { record: {}, add: { procedure_id: filling.id, teeth: "24 ", price: "1500" } });
  const planned = await row("SELECT id, status, price FROM treatment_items WHERE procedure_id = ?", [filling.id]);
  assert.deepEqual([planned.status, Number(planned.price)], ["planned", 1500]);
  await doctor(`visits/${appt}`, "PUT", { record: { complaints: "Pain lower left" }, done_id: planned.id });
  assert.equal((await row("SELECT status FROM treatment_items WHERE id = ?", [planned.id])).status, "completed");
});

test("invalid tooth number is rejected", async () => {
  const { appt, rct } = await treatmentSetup();
  const r = await (await as("drk"))(`visits/${appt}`, "PUT", { record: {}, add: { procedure_id: rct.id, teeth: "39" } });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /Not a valid tooth number/);
  assert.equal(await count("treatment_items"), 0);
});

test("nurse can plan but not mark done", async () => {
  const { appt, rct } = await treatmentSetup();
  await addUser("nurse", "nurse");
  const item = (await sql("INSERT INTO treatment_items (patient_id, procedure_id, price) VALUES (?,?,5500)", [ids.patient, rct.id])).insertId;
  const nurse = await as("nurse");
  await nurse(`visits/${appt}`, "PUT", { record: {}, done_id: item });
  assert.equal((await row("SELECT status FROM treatment_items WHERE id = ?", [item])).status, "planned");
  const r = await nurse(`visits/${appt}`, "PUT", { record: {}, add: { procedure_id: rct.id, teeth: "36", done_today: true } });
  assert.equal(r.status, 200);
  assert.equal(await count("treatment_items", "status = 'planned'"), 2);
});

test("new visit starts from previous chart", async () => {
  const { appt } = await treatmentSetup();
  await sql("INSERT INTO consultations SET ?", [{ appointment_id: appt, complaints: "", extraoral_findings: "", intraoral_findings: "",
    investigations: "", diagnosis: "", prescription: "", advice: "", dental_chart: JSON.stringify({ 46: ["filled"] }) }]);
  const later = await addAppointment({ date: day, time: "09:00", kind: "booked", status: "scheduled" });
  assert.deepEqual((await (await as("drk"))(`visits/${later}`)).data.chart, { 46: ["filled"] });
});

// ---------------------------------------------------------------- billing
async function billing() {
  await sql("UPDATE doctors SET consultation_fee = 300 WHERE id = ?", [ids.drk]);
  const appt = await addAppointment({ status: "completed" });
  await sql("UPDATE appointments SET completed_at = UTC_TIMESTAMP() WHERE id = ?", [appt]);
  const rct = (await sql(
    "INSERT INTO treatment_items (patient_id, procedure_id, teeth, price, status, done_at, completed_on) VALUES (?,?,'36',5500,'completed',?,?)",
    [ids.patient, (await procedure("Root canal treatment — molar")).id, appt, todayIST()])).insertId;
  const xray = (await procedure("IOPA X-ray (per film)")).id;
  const desk = await as("recep");
  const bill = (extra = {}) => desk("invoices", "POST", {
    patient_id: ids.patient, appointment_id: appt, treatments: [rct], consult_fee: true,
    lines: [{ procedure_id: xray, quantity: "2" }], discount: "500", payment: { amount: "2000", mode: "upi", reference: "UPI123" }, ...extra,
  });
  return { appt, rct, desk, bill };
}

test("create bill with procedures, consultation, extra lines and payment", async () => {
  const { desk, bill } = await billing();
  const r = await bill();
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const url = `invoices/${r.data.id}`;
  let { invoice, items } = (await desk(url)).data;
  // 300 consultation + 5500 RCT + 2 × 200 X-ray − 500 discount
  assert.deepEqual([invoice.subtotal, invoice.total, invoice.paid, invoice.balance].map(Number), [6200, 5700, 2000, 3700]);
  assert.equal(invoice.status, "partial");
  assert.equal(r.data.number, `${financialYear(todayIST())}/0001`);
  assert.deepEqual(items.map((i) => i.description), ["Consultation — Dr. Arjun", "Root canal treatment — molar — tooth 36", "IOPA X-ray (per film)"]);
  assert.equal((await desk(`invoices/new?patient=${ids.patient}`)).data.unbilled.length, 0);
  assert.ok(await count("audit_log", "patient_id = ? AND description LIKE 'Bill %'", [ids.patient]));
  assert.ok(await count("audit_log", "patient_id = ? AND description LIKE 'Payment %'", [ids.patient]));

  const over = await desk(`${url}/payments`, "POST", { amount: "5000", mode: "cash" });
  assert.match(over.data.error, /more than/);
  await desk(`${url}/payments`, "POST", { amount: "3700", mode: "cash" });
  ({ invoice } = (await desk(`${url}?print`)).data);
  assert.equal(invoice.status, "paid");
  assert.equal(amountInWords(invoice.total), "Rupees Five Thousand Seven Hundred Only");
});

test("bill validation", async () => {
  const { bill } = await billing();
  assert.match((await bill({ treatments: [], consult_fee: false, lines: [] })).data.error, /Add at least one item/);
  assert.match((await bill({ discount: "99999" })).data.error, /discount can/);
  assert.match((await bill({ payment: { amount: "99999", mode: "cash" } })).data.error, /more than the bill total/);
  assert.match((await bill({ lines: [{ description: "Medicine", unit_price: "" }] })).data.error, /Enter the fee/);
  assert.equal(await count("invoices"), 0);
});

test("procedure cannot be billed twice", async () => {
  const { desk, bill } = await billing();
  await bill();
  const again = await bill({ discount: "0", payment: { amount: "" } }); // e.g. a stale browser tab
  assert.match(again.data.error, /already been billed/);
  assert.equal(await count("invoices"), 1);
  assert.deepEqual((await desk(`invoices/new?patient=${ids.patient}`)).data.unbilled, []);
  assert.equal((await bill({ treatments: [], discount: "0", payment: { amount: "" } })).status, 201);
  assert.deepEqual((await sql("SELECT seq FROM invoices ORDER BY seq")).map((i) => i.seq), [1, 2]);
});

test("only admin voids payments and cancels bills", async () => {
  const { rct, desk, bill } = await billing();
  const { id } = (await bill()).data;
  const { id: payment } = await row("SELECT id FROM payments");
  assert.equal((await desk(`payments/${payment}/void`, "POST", { reason: "x" })).status, 403);
  assert.equal((await desk(`invoices/${id}/cancel`, "POST", { reason: "x" })).status, 403);
  const admin = await as("admin");
  assert.equal((await admin(`invoices/${id}/cancel`, "POST", { reason: "Wrong patient" })).status, 400); // still has a payment
  await admin(`payments/${payment}/void`, "POST", { reason: "Entered twice" });
  await admin(`invoices/${id}/cancel`, "POST", { reason: "Wrong patient" });
  const { invoice } = (await admin(`invoices/${id}`)).data;
  assert.ok(invoice.is_cancelled);
  assert.equal(Number(invoice.balance), 0);
  assert.deepEqual((await admin(`invoices/new?patient=${ids.patient}`)).data.unbilled.map((t) => t.id), [rct]);
});

test("collection report", async () => {
  const { desk, bill } = await billing();
  const { id } = (await bill()).data;
  await sql("INSERT INTO payments (invoice_id, amount, mode, received_by) VALUES (?,1000,'cash',?)", [id, ids.recep]);
  await sql("INSERT INTO payments (invoice_id, amount, mode, is_void) VALUES (?,700,'cash',1)", [id]);
  const { data } = await desk("collections");
  assert.equal(Number(data.collected), 3000);
  const modes = Object.fromEntries(data.modes.map((m) => [m.label, Number(m.total)]));
  assert.deepEqual([modes.GPay, modes.Cash], [2000, 1000]);
  assert.equal(Number(data.duesTotal), 2700);
  const csv = (await desk("collections?format=csv")).data;
  assert.match(csv, /UPI123/);
  assert.equal(csv.trim().split("\n").length, 3); // header + 2 valid payments
  const doctor = await as("drk");
  assert.equal((await doctor("collections")).status, 403);
  assert.equal((await doctor("procedures", "PUT", {})).status, 403); // only the admin edits the price list
});

test("dashboard lists visits ready to bill", async () => {
  const { appt, desk, bill } = await billing();
  assert.deepEqual((await desk("dashboard")).data.toBill.map((a) => a.id), [appt]);
  await bill();
  const { data } = await desk("dashboard");
  assert.deepEqual(data.toBill, []);
  assert.equal(Number(data.collected), 2000);
});

// ---------------------------------------------------------------- money
test("Indian number format and words", () => {
  assert.equal(inr(1234567.5), "₹12,34,567.50");
  assert.equal(inr(500), "₹500");
  assert.equal(amountInWords(101250), "Rupees One Lakh One Thousand Two Hundred Fifty Only");
});

test("financial year", () => {
  assert.equal(financialYear("2026-03-31"), "2025-26");
  assert.equal(financialYear("2026-04-01"), "2026-27");
  assert.equal(financialYear("2099-12-01"), "2099-00");
});

// ---------------------------------------------------------------- changes asked for after the port
test("age is required and date of birth is not asked", async () => {
  const desk = await as("recep");
  const r = await desk("patients", "POST", { ...FORM, age_years: "", date_of_birth: "2000-01-01" });
  assert.equal(r.status, 400);
  assert.ok(r.data.fields.age_years);
});

test("only cash, GPay or card can be received", async () => {
  const { bill } = await billing();
  for (const mode of ["bank", "other"]) assert.equal((await bill({ payment: { amount: "100", mode } })).status, 400, mode);
  assert.equal((await bill({ payment: { amount: "100", mode: "card" } })).status, 201);
});

test("reminders list appointments starting within 15 minutes", async () => {
  const at = (minutes) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(new Date(Date.now() + minutes * 60000));
  const soon = at(10);
  const far = at(40);
  if (far < at(0)) return; // not meaningful right around midnight
  const due = await addAppointment({ time: soon, kind: "booked", status: "scheduled" });
  await addAppointment({ time: far, kind: "booked", status: "scheduled" });
  const { data } = await (await as("recep"))("reminders");
  assert.deepEqual(data.items.map((a) => a.id), [due]);
  assert.equal((await (await as("drm"))("reminders")).data.items.length, 0); // doctors see their own only
});
