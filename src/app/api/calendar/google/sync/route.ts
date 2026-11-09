import { createCalendarHandlers } from "@/lib/calendarApi";
import { calendarSyncService, getCalendarActor } from "@/services/calendarRuntime.service";

const handlers = createCalendarHandlers(getCalendarActor, calendarSyncService);

/** Requirement 116: sync the processed schedule as recurring events. */
export const POST = handlers.sync;
