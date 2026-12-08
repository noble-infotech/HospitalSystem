import { ApiError, intId, readJson, route, text } from "@/lib/api";
import { query } from "@/lib/db";
import { isDay } from "@/lib/format";

export const POST = route(async ({ request, params }) => {
  const [doctor] = await query("SELECT id FROM doctors WHERE user_id = ?", [intId(params.id, "Doctor")]);
  if (!doctor) throw new ApiError(404, "Doctor not found.");
  const body = await readJson(request);
  if (!isDay(body.date)) throw new ApiError(400, "Pick the leave date.");
  try {
    await query("INSERT INTO doctor_leave (doctor_id, date, reason) VALUES (?,?,?)", [doctor.id, body.date, text(body.reason, 200)]);
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") throw new ApiError(400, "Leave is already marked for that day.");
    throw e;
  }
  const [{ n }] = await query(
    "SELECT COUNT(*) AS n FROM appointments WHERE doctor_id = ? AND date = ? AND status NOT IN ('cancelled','completed')", [doctor.id, body.date]);
  return { clashing: n };
}, { admin: true });
