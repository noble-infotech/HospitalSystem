import { route } from "@/lib/api";

export const GET = route(async ({ user }) => ({ user, clinicName: process.env.CLINIC_NAME || "RAJA Dental Care" }));
