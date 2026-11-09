import { createScheduleActivityHandlers } from "@/lib/scheduleActivityApi";
import { getScheduleActivityActor, scheduleActivityService } from "@/services/scheduleActivityRuntime.service";

const handlers = createScheduleActivityHandlers(getScheduleActivityActor, scheduleActivityService);

/** Requirements 123–125: list, filter and search the schedule activity history. */
export const GET = handlers.list;
