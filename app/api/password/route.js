import { ApiError, endOtherSessions, readJson, route } from "@/lib/api";
import { query } from "@/lib/db";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/password";

export const POST = route(async ({ request, user }) => {
  const body = await readJson(request);
  const [row] = await query("SELECT password_hash, username, first_name, last_name, email FROM users WHERE id = ?", [user.id]);
  if (!(await verifyPassword(String(body.old_password ?? ""), row.password_hash)))
    throw new ApiError(400, "Your old password is wrong.");
  const problem = passwordProblem(body.new_password, row);
  if (problem) throw new ApiError(400, problem);
  await query("UPDATE users SET password_hash = ? WHERE id = ?", [await hashPassword(body.new_password), user.id]);
  await endOtherSessions(request, user.id);
  return { ok: true };
});
