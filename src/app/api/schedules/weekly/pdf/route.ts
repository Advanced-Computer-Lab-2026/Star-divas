import { getScheduleViewer } from "@/lib/scheduleSession";
import { createSchedulePdfHandler } from "@/lib/schedulePdfHandler";
import { scheduleService } from "@/services/scheduleRuntime.service";

export const runtime = "nodejs";
export const GET = createSchedulePdfHandler(getScheduleViewer, scheduleService);
