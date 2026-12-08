import { audit, route } from "@/lib/api";
import { personName } from "@/lib/appointments";
import { invoiceRows, PAID } from "@/lib/billing";
import { query } from "@/lib/db";
import { isDay, todayIST, utcRange } from "@/lib/format";
import { billNumber, canSeeCollections, MODES, paise, rupees } from "@/lib/rules";

const ist = (v) => new Date(new Date(`${v.replace(" ", "T")}Z`).getTime() + 5.5 * 3600000).toISOString();
// Quoted, and never starting with a character a spreadsheet would run as a formula.
const cell = (v) => `"${String(v ?? "").replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

export const GET = route(async ({ request, user }) => {
  const params = request.nextUrl.searchParams;
  let from = isDay(params.get("from")) ? params.get("from") : todayIST();
  let to = isDay(params.get("to")) ? params.get("to") : from;
  if (to < from) [from, to] = [to, from];
  const payments = await query(
    `SELECT y.id, y.amount, y.mode, y.reference, y.received_at, i.id AS invoice_id, i.fy, i.seq, p.patient_code, i.patient_id,
            TRIM(CONCAT(p.first_name,' ',p.last_name)) AS patient_name, ${personName("u")} AS received_by_name
       FROM payments y JOIN invoices i ON i.id = y.invoice_id JOIN patients p ON p.id = i.patient_id LEFT JOIN users u ON u.id = y.received_by
      WHERE y.is_void = 0 AND y.received_at >= ? AND y.received_at < ? ORDER BY y.received_at, y.id`, utcRange(from, to));

  if (params.get("format") === "csv") {
    await audit(request, user, "view", `Downloaded collections ${from} to ${to}`);
    const rows = [["Date", "Time", "Bill no.", "Patient ID", "Patient", "Mode", "Reference", "Amount", "Received by"],
      ...payments.map((y) => [ist(y.received_at).slice(0, 10), ist(y.received_at).slice(11, 16), billNumber(y), y.patient_code,
        y.patient_name, MODES.find(([m]) => m === y.mode)[1], y.reference, y.amount, y.received_by_name])];
    return new Response("﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="collections-${from}-to-${to}.csv"` },
    });
  }
  const total = (list) => rupees(list.reduce((sum, y) => sum + paise(y.amount), 0));
  const dues = await invoiceRows(`i.is_cancelled = 0 AND i.total > ${PAID}`, [], "ORDER BY i.date, i.id");
  const [billed] = await query(
    "SELECT COUNT(*) AS n, COALESCE(SUM(total),0) AS total, COALESCE(SUM(discount),0) AS discount FROM invoices WHERE is_cancelled = 0 AND date BETWEEN ? AND ?",
    [from, to]);
  return {
    from, to, payments, billed, dues,
    byDay: [...new Set(payments.map((y) => ist(y.received_at).slice(0, 10)))].map((day) => {
      const list = payments.filter((y) => ist(y.received_at).slice(0, 10) === day);
      return { day, count: list.length, total: total(list) };
    }),
    collected: total(payments),
    duesTotal: rupees(dues.reduce((sum, d) => sum + paise(d.balance), 0)),
    modes: MODES.map(([mode, label]) => {
      const list = payments.filter((y) => y.mode === mode);
      return { label, count: list.length, total: total(list) };
    }),
  };
}, { allow: canSeeCollections });
