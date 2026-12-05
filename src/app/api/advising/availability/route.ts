import { officeHoursHandlers } from "@/services/officeHoursRuntime.service";

export const runtime = "nodejs";
export const GET = officeHoursHandlers.availability;
export const POST = officeHoursHandlers.publish;
export const DELETE = officeHoursHandlers.withdraw;
