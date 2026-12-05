import { officeHoursHandlers } from "@/services/officeHoursRuntime.service";

export const runtime = "nodejs";
export const GET = officeHoursHandlers.appointments;
export const POST = officeHoursHandlers.book;
export const PATCH = officeHoursHandlers.update;
