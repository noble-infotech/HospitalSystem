// Full clinic day. Needs the app running on BASE_URL with demo logins, on a TEST database.
import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, todayIST, utcRange } from "../lib/format.js";
import { amountInWords, financialYear, inr } from "../lib/rules.js";

const BASE = process.env.BASE_URL || "http://localhost:3000";

async function client(username) {
  const login = await fetch(`${BASE}/api/login`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password: "Clinic@2026" }),
  });
  assert.equal(login.status, 200, `login ${username}`);
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const call = async (path, method = "GET", body) => {
    const res = await fetch(`${BASE}/api/${path}`, {
      method, headers: { Cookie: cookie, ...(method !== "GET" && { "Content-Type": "application/json" }) },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    });
    const type = res.headers.get("content-type") || "";
    return { status: res.status, data: type.includes("json") ? await res.json() : await res.text() };
  };
  return call;
}

const newPatient = async (call) =>
  (await call("patients", "POST", { first_name: "Flow", gender: "M", phone: "9876543210", age_years: "40", blood_group: "", tobacco_use: "", consent_given: true })).data.id;

// A Monday far enough ahead to be free of earlier test bookings.
function freeMonday() {
  let day = addDays(todayIST(), 30 + Math.floor(Math.random() * 3000));
  while (new Date(`${day}T00:00:00Z`).getUTCDay() !== 1) day = addDays(day, 1);
  return day;
}

test("money, words, financial year and clinic day", () => {
  assert.equal(inr("123456.00"), "₹1,23,456");
  assert.equal(amountInWords("5250.50"), "Rupees Five Thousand Two Hundred Fifty and Fifty Paise Only");
  assert.equal(financialYear("2026-03-31"), "2025-26");
  assert.equal(financialYear("2026-04-01"), "2026-27");
  assert.deepEqual(utcRange("2026-12-08"), ["2026-12-07 18:30:00", "2026-12-08 18:30:00"]);
});

test("slots, double booking, tokens, leave", async () => {
  const [desk, admin] = [await client("reception"), await client("admin")];
  const doctor = (await desk("doctors")).data.doctors.find((d) => d.name.includes("Meena"));
  const day = freeMonday();
  const patient = await newPatient(desk);
  const { slots } = (await desk(`slots?doctor=${doctor.id}&date=${day}`)).data;
  assert.equal(slots[0], "10:00");
  const book = (time) => desk("appointments", "POST", { patient_id: patient, doctor_id: doctor.id, date: day, time });
  const both = await Promise.all([book("10:00"), book("10:00")]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 400]);
  assert.equal((await book("10:20")).data.token, 2);
  assert.equal((await book("14:00")).status, 400);
  const first = both.find((r) => r.status === 201).data.id;
  assert.equal((await desk(`appointments/${first}/status`, "POST", { status: "completed" })).status, 403);
  assert.equal((await desk(`appointments/${first}/status`, "POST", { status: "cancelled" })).status, 200);
  assert.equal((await book("10:00")).status, 201, "a cancelled slot can be reused");
  assert.equal((await desk(`appointments/${first}/status`, "POST", { status: "checked_in" })).status, 400);

  const person = (await admin("staff")).data.staff.find((s) => s.username === "dr.meena");
  const later = addDays(day, 7);
  assert.equal((await admin(`staff/${person.id}/leave`, "POST", { date: later })).status, 200);
  assert.deepEqual((await desk(`slots?doctor=${doctor.id}&date=${later}`)).data.slots, []);
  assert.equal((await desk("staff")).status, 403);
});

test("visit, tooth chart, treatment plan, billing, payments, collections", async () => {
  const [desk, nurse, admin, doctor, other] =
    [await client("reception"), await client("nurse"), await client("admin"), await client("dr.kumar"), await client("dr.sameer")];
  const kumar = (await desk("doctors")).data.doctors.find((d) => d.name.includes("Kumar"));
  const patient = await newPatient(desk);
  const walk = await desk("appointments", "POST", { patient_id: patient, doctor_id: kumar.id, kind: "walk_in", reason: "Toothache" });
  assert.equal(walk.status, 201);
  const id = walk.data.id;
  assert.equal((await desk(`visits/${id}`)).status, 403, "reception can't see clinical notes");
  assert.equal((await other(`visits/${id}`)).status, 403, "another doctor can't open it");
  assert.equal((await other(`appointments/${id}/status`, "POST", { status: "in_consultation" })).status, 403);
  assert.equal((await doctor(`appointments/${id}/status`, "POST", { status: "in_consultation" })).status, 200);

  const scaling = (await doctor("procedures")).data.procedures.find((p) => p.name === "Scaling & polishing");
  const record = { diagnosis: "36 caries", prescription: "Medicine A\nMedicine B", pulse: "72", dental_chart: { 36: ["caries"] } };
  assert.equal((await doctor(`visits/${id}`, "PUT", { record: { ...record, dental_chart: { 99: ["caries"] } } })).status, 400);
  assert.equal((await doctor(`visits/${id}`, "PUT", { record, add: { procedure_id: scaling.id, teeth: "36 36", done_today: true } })).status, 200);
  assert.equal((await doctor(`visits/${id}`, "PUT", { record, finish: true })).status, 200);
  const visit = (await doctor(`visits/${id}`)).data;
  assert.deepEqual(visit.chart, { 36: ["caries"] });
  assert.equal(visit.treatments[0].teeth, "36");
  assert.equal((await doctor(`visits/${id}/prescription`)).status, 200);
  assert.equal((await desk(`patients/${patient}`)).data.clinical, null);
  assert.equal((await nurse(`patients/${patient}`)).data.clinical.visits.length, 1);

  const open = (await desk(`invoices/new?patient=${patient}&appointment=${id}`)).data;
  assert.equal(open.unbilled.length, 1);
  const order = { patient_id: patient, appointment_id: id, consult_fee: true, treatments: [open.unbilled[0].id], discount: "100" };
  assert.equal((await desk("invoices", "POST", { ...order, discount: "99999" })).status, 400);
  const both = await Promise.all([desk("invoices", "POST", order), desk("invoices", "POST", order)]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 400], "a procedure is billed once");
  const bill = both.find((r) => r.status === 201).data.id;
  assert.equal((await desk(`invoices/${bill}`)).data.invoice.total, "1400.00");

  const pay = (amount) => desk(`invoices/${bill}/payments`, "POST", { amount, mode: "upi" });
  assert.equal((await pay("1500")).status, 400);
  const twice = await Promise.all([pay("1000"), pay("1000")]);
  assert.deepEqual(twice.map((r) => r.status).sort(), [200, 400], "no overpayment when two people pay at once");
  let full = (await desk(`invoices/${bill}`)).data;
  assert.equal(full.invoice.status, "partial");
  assert.equal(full.invoice.balance, "400.00");

  assert.equal((await desk(`invoices/${bill}/cancel`, "POST", { reason: "x" })).status, 403);
  assert.equal((await admin(`invoices/${bill}/cancel`, "POST", { reason: "wrong" })).status, 400, "void payments first");
  assert.equal((await doctor("collections")).status, 403);
  const report = (await desk("collections")).data;
  assert.ok(report.payments.some((p) => p.invoice_id === bill));
  assert.match((await desk("collections?format=csv")).data, /Bill no\./);
  assert.equal((await admin(`payments/${full.payments[0].id}/void`, "POST", { reason: "mistake" })).status, 200);
  assert.equal((await admin(`invoices/${bill}/cancel`, "POST", { reason: "wrong" })).status, 200);
  assert.equal((await desk(`invoices/new?patient=${patient}`)).data.unbilled.length, 1, "cancelled bill frees the procedure");
  assert.equal((await desk("dashboard")).status, 200);
});

test("admin screens: staff and price list", async () => {
  const admin = await client("admin");
  const username = `t${Date.now()}`;
  const staff = { first_name: "Temp", username, password: "Str0ng-pass", role: "doctor", is_active: true, doctor: { slot_minutes: 20 }, availability: [{ weekday: 0, start_time: "10:00", end_time: "12:00" }] };
  const made = await admin("staff", "POST", staff);
  assert.equal(made.status, 201);
  assert.equal((await admin("staff", "POST", staff)).status, 400, "duplicate username");
  assert.equal((await admin(`staff/${made.data.id}`)).data.availability.length, 1);
  assert.equal((await admin(`staff/${made.data.id}`, "PUT", { ...staff, password: "", is_active: false })).status, 200);
  const items = (await admin("procedures")).data.procedures;
  assert.equal((await admin("procedures", "PUT", { items })).status, 200);
  assert.equal((await admin("audit?patient=P000001")).status, 200);
});
