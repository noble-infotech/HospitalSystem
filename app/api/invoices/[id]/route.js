import { audit, clinic, route } from "@/lib/api";
import { fullInvoice } from "@/lib/billing";

export const GET = route(async ({ request, user, params }) => {
  const data = await fullInvoice(params.id);
  const verb = request.nextUrl.searchParams.has("print") ? "Printed" : "Viewed";
  await audit(request, user, "view", `${verb} bill ${data.invoice.fy}/${String(data.invoice.seq).padStart(4, "0")}`, data.invoice.patient_id);
  return { ...data, clinic: clinic() };
});
