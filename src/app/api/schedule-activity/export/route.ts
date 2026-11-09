import { createScheduleActivityHandlers } from "@/lib/scheduleActivityApi";
import { getScheduleActivityActor, scheduleActivityService } from "@/services/scheduleActivityRuntime.service";

const handlers = createScheduleActivityHandlers(getScheduleActivityActor, scheduleActivityService);

/** Requirement 126: export the displayed schedule activity history as CSV or PDF. */
export const GET = handlers.export;
