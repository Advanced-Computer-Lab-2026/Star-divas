import { getScheduleViewer } from "@/lib/scheduleSession";
import { createSlotChangeHandlers } from "@/lib/slotChangeApi";
import { slotChangeService } from "@/services/scheduleRequestRuntime.service";
export const runtime = "nodejs";
const handlers = createSlotChangeHandlers(getScheduleViewer, slotChangeService);
export const GET = handlers.DETAIL;
export const PATCH = handlers.PATCH;
