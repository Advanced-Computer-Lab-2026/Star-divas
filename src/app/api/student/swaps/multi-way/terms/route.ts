import { getScheduleViewer } from "@/lib/scheduleSession";
import { createMultiWaySwapHandlers } from "@/lib/multiWaySwapApi";
import { multiWaySwapService } from "@/services/scheduleRequestRuntime.service";
export const runtime = "nodejs";
export const GET = createMultiWaySwapHandlers(getScheduleViewer, multiWaySwapService).terms;
