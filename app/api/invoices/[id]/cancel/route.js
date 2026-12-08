import { ApiError, audit, intId, readJson, route, text } from "@/lib/api";
import { tx } from "@/lib/db";
import { billNumber } from "@/lib/rules";

export const POST = route(async ({ request, user, params }) => {
  const id = intId(params.id, "Bill");
  const reason = text((await readJson(request)).reason, 255);
  if (!reason) throw new ApiError(400, "Give a reason for cancelling the bill.");
  const bill = await tx(async (q) => {
    const [bill] = await q("SELECT fy, seq, patient_id, is_cancelled FROM invoices WHERE id = ? FOR UPDATE", [id]);
    if (!bill) throw new ApiError(404, "Bill not found.");
    if (bill.is_cancelled) throw new ApiError(400, "This bill is already cancelled.");
    if ((await q("SELECT 1 FROM payments WHERE invoice_id = ? AND is_void = 0 LIMIT 1", [id])).length)
      throw new ApiError(400, "Void the payments on this bill before cancelling it.");
    await q("UPDATE invoices SET is_cancelled=1, cancel_reason=?, cancelled_at=UTC_TIMESTAMP(), cancelled_by=? WHERE id=?", [reason, user.id, id]);
    return bill;
  });
  await audit(request, user, "update", `Cancelled bill ${billNumber(bill)}: ${reason}`, bill.patient_id);
  return { ok: true };
}, { admin: true });
