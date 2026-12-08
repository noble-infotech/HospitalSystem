import { route } from "@/lib/api";
import { query } from "@/lib/db";
import { personName } from "@/lib/appointments";

const PER_PAGE = 50;

export const GET = route(async ({ request }) => {
  const page = Math.min(100000, Math.max(1, parseInt(request.nextUrl.searchParams.get("page"), 10) || 1));
  const code = (request.nextUrl.searchParams.get("patient") || "").trim().slice(0, 12);
  const rows = await query(
    `SELECT a.id, a.timestamp, a.action, a.description, a.ip_address, ${personName("u")} AS username, a.patient_id, p.patient_code
       FROM audit_log a LEFT JOIN users u ON u.id = a.user_id LEFT JOIN patients p ON p.id = a.patient_id
      ${code ? "WHERE a.patient_id = (SELECT id FROM patients WHERE patient_code = ?)" : ""}
      ORDER BY a.id DESC LIMIT ${PER_PAGE + 1} OFFSET ${(page - 1) * PER_PAGE}`,
    code ? [code] : [],
  );
  const [{ total }] = await query(
    `SELECT COUNT(*) AS total FROM audit_log ${code ? "WHERE patient_id = (SELECT id FROM patients WHERE patient_code = ?)" : ""}`, code ? [code] : []);
  return { rows: rows.slice(0, PER_PAGE), page, more: rows.length > PER_PAGE, pages: Math.max(1, Math.ceil(total / PER_PAGE)) };
}, { admin: true });
