import { clinic, route } from "@/lib/api";

// Only the clinic's name, for the login screen.
export const GET = route(async () => ({ name: clinic().name }), { auth: false });
