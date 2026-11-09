import { createCalendarHandlers } from "@/lib/calendarApi";
import { calendarSyncService, getCalendarActor } from "@/services/calendarRuntime.service";

const handlers = createCalendarHandlers(getCalendarActor, calendarSyncService);

/** Requirement 116: calendar connection status and disconnect. */
export const GET = handlers.status;
export const DELETE = handlers.disconnect;
