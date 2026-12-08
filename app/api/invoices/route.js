import { ApiError, audit, readJson, route, text } from "@/lib/api";
import { DOCTOR_NAME } from "@/lib/appointments";
import { cleanPayment, invoiceRows, PAID, unbilled } from "@/lib/billing";
import { query, tx } from "@/lib/db";
import { todayIST } from "@/lib/format";
import { billNumber, financialYear, paise, rupees } from "@/lib/rules";

const PER_PAGE = 30;

export const GET = route(async ({ request }) => {
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") || "").trim().slice(0, 60);
  const where = ["1=1"];
  const args = [];
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
    const number = q.match(/^(\d{4}-\d{2})\/(\d{1,9})$/);
    where.push(`(p.first_name LIKE ? OR p.last_name LIKE ? OR p.phone LIKE ? OR p.patient_code = ?${number ? " OR (i.fy = ? AND i.seq = ?)" : ""})`);
    args.push(like, like, like, q, ...(number ? [number[1], Number(number[2])] : []));
  }
  if (params.get("show") === "due") where.push(`i.is_cancelled = 0 AND i.total > ${PAID}`);
  const page = Math.min(100000, Math.max(1, parseInt(params.get("page"), 10) || 1));
  const rows = await invoiceRows(where.join(" AND "), args,
    `ORDER BY i.date DESC, i.id DESC LIMIT ${PER_PAGE + 1} OFFSET ${(page - 1) * PER_PAGE}`);
  const [{ total }] = await query(`SELECT COUNT(*) AS total FROM invoices i JOIN patients p ON p.id = i.patient_id WHERE ${where.join(" AND ")}`, args);
  return { invoices: rows.slice(0, PER_PAGE), page, more: rows.length > PER_PAGE, pages: Math.max(1, Math.ceil(total / PER_PAGE)) };
});

async function createBill(user, body) {
  const patientId = Number(body.patient_id) || 0;
  const treatmentIds = [...new Set((Array.isArray(body.treatments) ? body.treatments : []).map(Number))];
  return tx(async (q) => {
    // Locking the patient stops two people billing the same procedure at once.
    const [patient] = await q("SELECT id FROM patients WHERE id = ? FOR UPDATE", [patientId]);
    if (!patient) throw new ApiError(404, "Patient not found.");
    let appointment = null;
    if (body.appointment_id) {
      [appointment] = await q(
        `SELECT a.id, d.consultation_fee, ${DOCTOR_NAME} AS doctor_name FROM appointments a JOIN doctors d ON d.id = a.doctor_id
           JOIN users u ON u.id = d.user_id WHERE a.id = ? AND a.patient_id = ?`, [Number(body.appointment_id), patientId]);
    }
    const open = await unbilled(patientId, q);
    const chosen = open.filter((t) => treatmentIds.includes(t.id));
    if (chosen.length !== treatmentIds.length)
      throw new ApiError(400, "Some of those procedures have already been billed. Reload the page and try again.");

    const lines = [];
    if (body.consult_fee && appointment && paise(appointment.consultation_fee) > 0)
      lines.push([`Consultation — ${appointment.doctor_name}`, 1, appointment.consultation_fee, null]);
    for (const t of chosen) lines.push([(t.teeth ? `${t.name} — tooth ${t.teeth}` : t.name).slice(0, 200), 1, t.price, t.id]);
    for (const x of Array.isArray(body.lines) ? body.lines.slice(0, 30) : []) {
      let description = text(x.description, 200);
      let fee = String(x.unit_price ?? "").trim();
      if (x.procedure_id) {
        const [procedure] = await q("SELECT name, default_price FROM procedures_list WHERE id = ? AND is_active = 1", [Number(x.procedure_id)]);
        if (!procedure) throw new ApiError(400, "Choose a procedure from the price list.");
        description ||= procedure.name;
        fee ||= procedure.default_price;
      }
      if (!description) continue;
      const quantity = Number(x.quantity || 1);
      if (!(Number.isInteger(quantity) && quantity >= 1 && quantity <= 99)) throw new ApiError(400, `Quantity for ${description} must be 1 to 99.`);
      if (!/^\d{1,8}(\.\d{1,2})?$/.test(fee)) throw new ApiError(400, `Enter the fee for ${description}.`);
      lines.push([description, quantity, fee, null]);
    }
    if (!lines.length) throw new ApiError(400, "Add at least one item to the bill.");

    const subtotal = lines.reduce((sum, [, quantity, fee]) => sum + paise(fee) * quantity, 0);
    const discountRaw = String(body.discount ?? "").trim() || "0";
    if (!/^\d{1,9}(\.\d{1,2})?$/.test(discountRaw)) throw new ApiError(400, "Enter a valid discount.");
    const discount = paise(discountRaw);
    if (discount > subtotal) throw new ApiError(400, "The discount can't be more than the bill.");
    const total = subtotal - discount;
    const payment = cleanPayment(body.payment, total, `That's more than the bill total of ₹${rupees(total)}.`);

    const date = todayIST();
    const fy = financialYear(date);
    const [{ m }] = await q("SELECT MAX(seq) AS m FROM invoices WHERE fy = ?", [fy]);
    const seq = (m || 0) + 1;
    const id = (await q(
      "INSERT INTO invoices (fy, seq, patient_id, appointment_id, date, subtotal, discount, total, notes, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)",
      [fy, seq, patientId, appointment?.id ?? null, date, rupees(subtotal), rupees(discount), rupees(total), text(body.notes, 255), user.id])).insertId;
    for (const line of lines)
      await q("INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, treatment_id) VALUES (?,?,?,?,?)", [id, ...line]);
    if (payment)
      await q("INSERT INTO payments (invoice_id, amount, mode, reference, received_by) VALUES (?,?,?,?,?)",
        [id, payment.amount, payment.mode, payment.reference, user.id]);
    return { id, patientId, number: billNumber({ fy, seq }), total: rupees(total), payment };
  });
}

export const POST = route(async ({ request, user }) => {
  const body = await readJson(request);
  let bill;
  for (let attempt = 1; !bill; attempt++) {
    try {
      bill = await createBill(user, body);
    } catch (e) {
      // Two bills saved at the same moment can pick the same number: try again.
      if (!["ER_DUP_ENTRY", "ER_LOCK_DEADLOCK"].includes(e.code) || attempt >= 10) throw e;
    }
  }
  await audit(request, user, "create", `Bill ${bill.number} for ₹${bill.total}`, bill.patientId);
  if (bill.payment) await audit(request, user, "create", `Payment ₹${bill.payment.amount} against bill ${bill.number}`, bill.patientId);
  return Response.json({ id: bill.id, number: bill.number }, { status: 201 });
});
