import { route } from "@/lib/api";
import { callingOn, upcoming } from "@/lib/reminders";

export const GET = route(async ({ user }) => {
  const items = await upcoming();
  return { auto: callingOn(), items: user.role === "doctor" ? items.filter((a) => a.doctor_id === user.doctor_id) : items };
});
