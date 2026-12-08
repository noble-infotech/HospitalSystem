import { route } from "@/lib/api";
import { freeSlots } from "@/lib/appointments";
import { isDay } from "@/lib/format";

export const GET = route(async ({ request }) => {
  const doctor = Number(request.nextUrl.searchParams.get("doctor")) || 0;
  const day = request.nextUrl.searchParams.get("date");
  if (!doctor || !isDay(day)) return { slots: [], message: "Pick a doctor and a date." };
  return freeSlots(doctor, day);
});
