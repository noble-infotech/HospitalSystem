// For a scheduled (cron) job on hosting that stops the app when it is idle.
// The request wakes the app and makes any reminder calls that are due.
import { createHash, timingSafeEqual } from "node:crypto";
import { ApiError, route } from "@/lib/api";
import { runReminders } from "@/lib/reminders";

const sha = (v) => createHash("sha256").update(v).digest();

export const GET = route(async ({ request }) => {
  const secret = process.env.CRON_SECRET || "";
  const given = request.headers.get("x-cron-secret") || "";
  if (secret.length < 16 || !timingSafeEqual(sha(given), sha(secret))) throw new ApiError(403, "Not allowed.");
  await runReminders();
  return { ok: true };
}, { auth: false });
