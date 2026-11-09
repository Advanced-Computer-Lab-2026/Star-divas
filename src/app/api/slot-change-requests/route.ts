import { getScheduleViewer } from "@/lib/scheduleSession";
import { createSlotChangeHandlers } from "@/lib/slotChangeApi";
import { slotChangeService } from "@/services/scheduleRequestRuntime.service";
export const runtime = "nodejs";
export const { GET, POST } = createSlotChangeHandlers(getScheduleViewer, slotChangeService);
