import { ApiError, audit, intId, readJson, route, text } from "@/lib/api";
import { tx } from "@/lib/db";
import { billNumber } from "@/lib/rules";

export const POST = route(async ({ request, user, params }) => {
  const id = intId(params.id, "Payment");
  const reason = text((await readJson(request)).reason, 255);
  if (!reason) throw new ApiError(400, "Give a reason for voiding the payment.");
  const payment = await tx(async (q) => {
    const [p] = await q(
      "SELECT y.amount, y.is_void, i.fy, i.seq, i.patient_id FROM payments y JOIN invoices i ON i.id = y.invoice_id WHERE y.id = ? FOR UPDATE", [id]);
    if (!p) throw new ApiError(404, "Payment not found.");
    if (p.is_void) throw new ApiError(400, "This payment is already void.");
    await q("UPDATE payments SET is_void=1, void_reason=?, voided_at=UTC_TIMESTAMP(), voided_by=? WHERE id=?", [reason, user.id, id]);
    return p;
  });
  await audit(request, user, "update", `Voided payment ₹${payment.amount} on bill ${billNumber(payment)}: ${reason}`, payment.patient_id);
  return { ok: true };
}, { admin: true });
