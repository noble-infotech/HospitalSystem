import { createHash, randomBytes } from "node:crypto";
import { query } from "./db";

export const COOKIE = "clinic_session";
const SESSION_HOURS = 8;
const sha = (v) => createHash("sha256").update(v).digest("hex");

export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const isAdmin = (user) => user.role === "admin";

export function clientIp(request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded ? forwarded.split(",")[0].trim().slice(0, 45) : null;
}

export async function audit(request, user, action, description, patientId = null) {
  await query(
    "INSERT INTO audit_log (user_id, action, patient_id, description, ip_address) VALUES (?,?,?,?,?)",
    [user?.id ?? null, action, patientId, description.slice(0, 255), clientIp(request)],
  );
}

function sessionToken(request) {
  return request.cookies.get(COOKIE)?.value;
}

async function currentUser(request) {
  const token = sessionToken(request);
  if (!token) return null;
  const rows = await query(
    `SELECT u.id, u.username, u.first_name, u.last_name, u.role, d.id AS doctor_id
       FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN doctors d ON d.user_id = u.id
      WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() AND u.is_active = 1`,
    [sha(token)],
  );
  return rows[0] || null;
}

export async function startSession(response, userId) {
  const token = randomBytes(32).toString("hex");
  await query("DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP()");
  await query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ${SESSION_HOURS} HOUR)`,
    [sha(token), userId],
  );
  // No maxAge: the cookie goes away when the browser closes.
  response.cookies.set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/",
  });
}

export async function endSession(request) {
  const token = sessionToken(request);
  if (token) await query("DELETE FROM sessions WHERE token_hash = ?", [sha(token)]);
}

export async function endOtherSessions(request, userId) {
  await query("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?", [userId, sha(sessionToken(request) || "")]);
}

// Rejects changes sent from another website (CSRF).
function checkOrigin(request) {
  if (["GET", "HEAD"].includes(request.method)) return;
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (origin && new URL(origin).host !== host) throw new ApiError(403, "Request blocked.");
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new ApiError(415, "Send JSON.");
}

/** Wraps an API route: origin check, login, role check and JSON errors. */
export function route(handler, { auth = true, admin = false, allow } = {}) {
  return async (request, context) => {
    try {
      checkOrigin(request);
      let user = null;
      if (auth) {
        user = await currentUser(request);
        if (!user) throw new ApiError(401, "Please log in.");
        if ((admin && !isAdmin(user)) || (allow && !allow(user))) throw new ApiError(403, "You don't have access to this page.");
      }
      const params = context?.params ? await context.params : {};
      const result = await handler({ request, user, params });
      return result instanceof Response ? result : Response.json(result);
    } catch (e) {
      if (e instanceof ApiError) return Response.json({ error: e.message, fields: e.fields }, { status: e.status });
      console.error(e);
      return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}

export async function readJson(request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "Invalid request.");
  return body;
}

export function intId(value, what = "Record") {
  if (!/^\d{1,15}$/.test(String(value ?? ""))) throw new ApiError(404, `${what} not found.`);
  return Number(value);
}
export const text = (v, max) => String(v ?? "").trim().slice(0, max);
export const clinic = () => ({
  name: process.env.CLINIC_NAME || "RAJA Dental Care",
  address: process.env.CLINIC_ADDRESS || "No 256 A-1, Tiruchendur Main Road, Murugankurichi, Palayamkottai, Tirunelveli - 627007",
  phone: process.env.CLINIC_PHONE || "96002 88737",
  tagline: process.env.CLINIC_TAGLINE || "Every Smile Begins with Care",
  // One line each, separated by "|".
  hours: (process.env.CLINIC_HOURS || "Mon - Sat : 9 AM - 9 PM|Sun : On Appointments").split("|"),
});
