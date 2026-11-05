import { getScheduleViewer } from "@/lib/scheduleSession";
import { createScheduleSwapHandlers } from "@/lib/scheduleSwapApi";
import { scheduleSwapService } from "@/services/scheduleRequestRuntime.service";
export const runtime = "nodejs";
export const { GET, POST } = createScheduleSwapHandlers(getScheduleViewer, scheduleSwapService);
