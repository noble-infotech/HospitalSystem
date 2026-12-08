import { ApiError, audit, intId, readJson, route } from "@/lib/api";
import { cleanPayment, invoiceRows } from "@/lib/billing";
import { tx } from "@/lib/db";
import { billNumber, MODES, paise } from "@/lib/rules";

export const POST = route(async ({ request, user, params }) => {
  const id = intId(params.id, "Bill");
  const body = await readJson(request);
  const { bill, payment } = await tx(async (q) => {
    await q("SELECT id FROM invoices WHERE id = ? FOR UPDATE", [id]); // one payment at a time per bill
    const [bill] = await invoiceRows("i.id = ?", [id], "", q);
    if (!bill) throw new ApiError(404, "Bill not found.");
    if (bill.is_cancelled || paise(bill.balance) <= 0) throw new ApiError(400, "Nothing is due on this bill.");
    const payment = cleanPayment(body, paise(bill.balance));
    if (!payment) throw new ApiError(400, "Enter an amount above zero.");
    await q("INSERT INTO payments (invoice_id, amount, mode, reference, received_by) VALUES (?,?,?,?,?)",
      [id, payment.amount, payment.mode, payment.reference, user.id]);
    return { bill, payment };
  });
  await audit(request, user, "create", `Payment ₹${payment.amount} (${MODES.find(([m]) => m === payment.mode)[1]}) against bill ${billNumber(bill)}`, bill.patient_id);
  return { ok: true };
});
