import { getScheduleViewer } from "@/lib/scheduleSession";
import { createMultiWaySwapHandlers } from "@/lib/multiWaySwapApi";
import { multiWaySwapService } from "@/services/scheduleRequestRuntime.service";
export const runtime = "nodejs";
const handlers = createMultiWaySwapHandlers(getScheduleViewer, multiWaySwapService);
export const POST = handlers.respond;
