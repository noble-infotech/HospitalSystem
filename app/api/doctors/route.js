import { route } from "@/lib/api";
import { activeDoctors } from "@/lib/appointments";

export const GET = route(async () => ({ doctors: await activeDoctors() }));
