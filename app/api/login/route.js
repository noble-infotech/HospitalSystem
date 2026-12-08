import { NextResponse } from "next/server";
import { ApiError, audit, readJson, route, startSession } from "@/lib/api";
import { query } from "@/lib/db";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/password";

// Creates the owner's login from the environment variables while there are no users.
async function ensureOwner() {
  const { ADMIN_USERNAME: name, ADMIN_PASSWORD: password } = process.env;
  if (!name || passwordProblem(password)) return;
  const [{ n }] = await query("SELECT COUNT(*) AS n FROM users");
  if (n) return;
  await query("INSERT IGNORE INTO users (username, password_hash, role) VALUES (?,?,'admin')", [name, await hashPassword(password)]);
}

export const POST = route(async ({ request }) => {
  const body = await readJson(request);
  const username = String(body.username ?? "").trim().slice(0, 150);
  const password = String(body.password ?? "").slice(0, 200);
  await ensureOwner();
  const [user] = await query("SELECT id, username, password_hash FROM users WHERE username = ? AND is_active = 1", [username]);
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    await audit(request, null, "login_failed", `Failed login for '${username}'`);
    throw new ApiError(401, "Wrong username or password.");
  }
  const response = NextResponse.json({ ok: true });
  await startSession(response, user.id);
  await audit(request, user, "login", `${user.username} logged in`);
  return response;
}, { auth: false });
