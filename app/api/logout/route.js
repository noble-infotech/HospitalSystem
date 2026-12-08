import { NextResponse } from "next/server";
import { audit, COOKIE, endSession, route } from "@/lib/api";

export const POST = route(async ({ request, user }) => {
  await endSession(request);
  await audit(request, user, "logout", `${user.username} logged out`);
  const response = NextResponse.json({ ok: true });
  response.cookies.delete(COOKIE);
  return response;
});
