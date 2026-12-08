// Needs a running app on BASE_URL with demo logins (npm run db:setup -- --demo). Use a test database.
import assert from "node:assert/strict";
import { test } from "node:test";

const BASE = process.env.BASE_URL || "http://localhost:3000";

async function call(path, { method = "GET", body, cookie, headers = {} } = {}) {
  const res = await fetch(`${BASE}/api/${path}`, {
    method,
    headers: { ...(method !== "GET" && { "Content-Type": "application/json" }), ...(cookie && { Cookie: cookie }), ...headers },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  return { status: res.status, data: await res.json(), cookie: res.headers.get("set-cookie")?.split(";")[0] };
}
const login = async (username) =>
  (await call("login", { method: "POST", body: { username, password: "Clinic@2026" } })).cookie;

const patient = {
  first_name: "Test", last_name: "Person", gender: "F", phone: "9876543210", age_years: "30",
  blood_group: "", tobacco_use: "", has_diabetes: true, consent_given: true,
};

test("login is required and wrong passwords are refused", async () => {
  assert.equal((await call("patients")).status, 401);
  assert.equal((await call("login", { method: "POST", body: { username: "admin", password: "nope" } })).status, 401);
});

test("consent, phone and age are enforced", async () => {
  const cookie = await login("reception");
  const r = await call("patients", { method: "POST", cookie, body: { ...patient, consent_given: false, phone: "12", age_years: "" } });
  assert.equal(r.status, 400);
  assert.deepEqual(Object.keys(r.data.fields).sort(), ["age_years", "consent_given", "phone"]);
});

test("register, search, view and edit; IDs stay unique when saved together", async () => {
  const cookie = await login("reception");
  const made = await Promise.all([1, 2, 3, 4, 5].map(() => call("patients", { method: "POST", cookie, body: patient })));
  assert.deepEqual(made.map((m) => m.status), [201, 201, 201, 201, 201]);
  assert.equal(new Set(made.map((m) => m.data.patient_code)).size, 5);
  const { id, patient_code } = made[0].data;
  assert.match(patient_code, /^P\d{6}$/);
  assert.equal((await call(`patients?q=${patient_code}`, { cookie })).data.patients.length, 1);
  assert.equal((await call(`patients/${id}`, { cookie })).data.patient.has_diabetes, 1);
  assert.equal((await call(`patients/${id}`, { method: "PUT", cookie, body: { ...patient, phone: "9000000000" } })).status, 200);
  const log = (await call("audit", { cookie: await login("admin") })).data.rows.map((r) => r.description);
  for (const entry of [`Registered patient ${patient_code}`, `Viewed ${patient_code}`, `Edited ${patient_code}: phone`]) {
    assert.ok(log.includes(entry), entry);
  }
});

test("only the admin sees the access log", async () => {
  assert.equal((await call("audit", { cookie: await login("nurse") })).status, 403);
});

test("changes from another website are blocked", async () => {
  const cookie = await login("reception");
  const r = await call("patients", { method: "POST", cookie, body: patient, headers: { Origin: "https://evil.example" } });
  assert.equal(r.status, 403);
});

test("logout ends the session", async () => {
  const cookie = await login("reception");
  await call("logout", { method: "POST", cookie });
  assert.equal((await call("me", { cookie })).status, 401);
});
