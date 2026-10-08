/**
 * File overview: Wires the weekly Student Schedule API route to authentication,
 * the schedule repository, and the schedule service.
 */
import { getScheduleViewer } from "@/lib/scheduleSession";
import { createWeeklyScheduleHandler } from "@/lib/weeklyScheduleHandler";
import { scheduleService } from "@/services/scheduleRuntime.service";

export const runtime = "nodejs";
export const GET = createWeeklyScheduleHandler(getScheduleViewer, scheduleService);
