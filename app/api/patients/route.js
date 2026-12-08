import { audit, readJson, route } from "@/lib/api";
import { query } from "@/lib/db";
import { cleanPatient, insertPatient } from "@/lib/patients";

const PER_PAGE = 25;

export const GET = route(async ({ request }) => {
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") || "").trim().slice(0, 60);
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const where = q ? "WHERE first_name LIKE ? OR last_name LIKE ? OR phone LIKE ? OR patient_code = ?" : "";
  const args = q ? [like, like, like, q] : [];
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM patients ${where}`, args);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(pages, Math.max(1, parseInt(params.get("page"), 10) || 1));
  const patients = await query(
    `SELECT id, patient_code, first_name, last_name, gender, age_years, phone, created_at
       FROM patients ${where} ORDER BY id DESC LIMIT ${PER_PAGE} OFFSET ${(page - 1) * PER_PAGE}`,
    args,
  );
  return { patients, page, pages };
});

export const POST = route(async ({ request, user }) => {
  const data = cleanPatient(await readJson(request));
  const created = await insertPatient(data, user.id);
  await audit(request, user, "create", `Registered patient ${created.patient_code}`, created.id);
  return Response.json(created, { status: 201 });
});
