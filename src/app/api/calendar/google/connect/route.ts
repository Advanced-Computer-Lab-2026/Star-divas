import { createCalendarHandlers } from "@/lib/calendarApi";
import { calendarSyncService, getCalendarActor } from "@/services/calendarRuntime.service";

const handlers = createCalendarHandlers(getCalendarActor, calendarSyncService);

/** Requirement 116: start Google OAuth consent. */
export const GET = handlers.connect;
