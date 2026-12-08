import { ApiError, intId, text } from "./api";
import { DOCTOR_NAME, personName } from "./appointments";
import { query } from "./db";
import { billStatus, PAY_MODES, paise, rupees } from "./rules";

export const PAID = "(SELECT COALESCE(SUM(y.amount),0) FROM payments y WHERE y.invoice_id = i.id AND y.is_void = 0)";

export async function invoiceRows(where, params, tail = "ORDER BY i.date DESC, i.id DESC", q = query) {
  const rows = await q(
    `SELECT i.id, i.fy, i.seq, i.date, i.total, i.is_cancelled, i.patient_id, ${PAID} AS paid,
            TRIM(CONCAT(p.first_name,' ',p.last_name)) AS patient_name, p.patient_code, p.phone
       FROM invoices i JOIN patients p ON p.id = i.patient_id WHERE ${where} ${tail}`, params);
  return rows.map((r) => ({
    ...r,
    balance: r.is_cancelled ? "0.00" : rupees(paise(r.total) - paise(r.paid)),
    status: billStatus(r.total, r.paid, r.is_cancelled),
  }));
}

export async function fullInvoice(idParam) {
  const id = intId(idParam, "Bill");
  const [summary] = await invoiceRows("i.id = ?", [id]);
  if (!summary) throw new ApiError(404, "Bill not found.");
  const [invoice] = await query(
    `SELECT i.subtotal, i.discount, i.notes, i.cancel_reason, i.cancelled_at, i.created_at, p.phone,
            ${personName("cb")} AS created_by_name, ${personName("xb")} AS cancelled_by_name,
            (SELECT ${DOCTOR_NAME} FROM appointments a JOIN doctors d ON d.id = a.doctor_id JOIN users u ON u.id = d.user_id
              WHERE a.id = i.appointment_id) AS doctor_name
       FROM invoices i JOIN patients p ON p.id = i.patient_id
       LEFT JOIN users cb ON cb.id = i.created_by LEFT JOIN users xb ON xb.id = i.cancelled_by WHERE i.id = ?`, [id]);
  const items = await query("SELECT id, description, quantity, unit_price FROM invoice_items WHERE invoice_id = ? ORDER BY id", [id]);
  const payments = await query(
    `SELECT y.id, y.amount, y.mode, y.reference, y.received_at, y.is_void, y.void_reason, ${personName("r")} AS received_by_name, ${personName("v")} AS voided_by_name
       FROM payments y LEFT JOIN users r ON r.id = y.received_by LEFT JOIN users v ON v.id = y.voided_by WHERE y.invoice_id = ? ORDER BY y.id`, [id]);
  return { invoice: { ...summary, ...invoice }, items, payments };
}

export const unbilled = (patientId, q = query) =>
  q(`SELECT t.id, t.teeth, t.notes, t.price, t.completed_on, p.name FROM treatment_items t JOIN procedures_list p ON p.id = t.procedure_id
      WHERE t.patient_id = ? AND t.status = 'completed'
        AND NOT EXISTS(SELECT 1 FROM invoice_items ii JOIN invoices i ON i.id = ii.invoice_id WHERE ii.treatment_id = t.id AND i.is_cancelled = 0)
      ORDER BY t.completed_on, t.id`, [patientId]);

/** Checks a payment from the browser; returns null when no amount was entered. */
export function cleanPayment(body, duePaise, tooMuch = `That's more than the ₹${rupees(duePaise)} due.`) {
  const raw = String(body?.amount ?? "").trim();
  if (!raw) return null;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(raw) || paise(raw) <= 0) throw new ApiError(400, "Enter an amount above zero.");
  if (paise(raw) > duePaise) throw new ApiError(400, tooMuch);
  if (!PAY_MODES.some(([m]) => m === body.mode)) throw new ApiError(400, "Choose how it was paid.");
  return { amount: rupees(paise(raw)), mode: body.mode, reference: text(body.reference, 100) };
}
