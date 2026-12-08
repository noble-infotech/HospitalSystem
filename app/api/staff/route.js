import { audit, readJson, route } from "@/lib/api";
import { query } from "@/lib/db";
import { saveStaff } from "@/lib/staff";

export const GET = route(async () => ({
  staff: await query(
    `SELECT u.id, u.username, u.first_name, u.last_name, u.role, u.phone, u.is_active, d.specialization, d.consultation_fee, d.slot_minutes
       FROM users u LEFT JOIN doctors d ON d.user_id = u.id ORDER BY u.is_active DESC, CAST(u.role AS CHAR), u.first_name`),
}), { admin: true });

export const POST = route(async ({ request, user }) => {
  const body = await readJson(request);
  const saved = await saveStaff(body, null, user);
  await audit(request, user, "create", `Added staff login ${body.username} (${body.role})`);
  return Response.json(saved, { status: 201 });
}, { admin: true });
