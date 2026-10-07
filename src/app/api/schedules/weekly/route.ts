/**
 * File overview: Wires the weekly Student Schedule API route to authentication,
 * the schedule repository, and the schedule service.
 */
import { getScheduleViewer } from "@/lib/schedule-session";
import { createWeeklyScheduleHandler } from "@/lib/weekly-schedule-handler";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { ScheduleService } from "@/services/schedule.service";

export const runtime = "nodejs";
export const GET = createWeeklyScheduleHandler(getScheduleViewer, new ScheduleService(scheduleRepository));
