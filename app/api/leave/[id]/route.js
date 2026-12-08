import { intId, route } from "@/lib/api";
import { query } from "@/lib/db";

export const DELETE = route(async ({ params }) => {
  await query("DELETE FROM doctor_leave WHERE id = ?", [intId(params.id, "Leave")]);
  return { ok: true };
}, { admin: true });
