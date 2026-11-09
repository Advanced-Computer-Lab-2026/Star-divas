import { createCalendarHandlers } from "@/lib/calendarApi";
import { calendarSyncService, getCalendarActor } from "@/services/calendarRuntime.service";

const handlers = createCalendarHandlers(getCalendarActor, calendarSyncService);

/** Requirement 116: Google OAuth redirect target. */
export const GET = handlers.callback;
