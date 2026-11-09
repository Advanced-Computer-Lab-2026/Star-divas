import "server-only";
import { ScheduleRequestRepository } from "@/repositories/scheduleRequest.repository";
import { ScheduleSwapService } from "./scheduleSwap.service";
import { SlotChangeService } from "./slotChange.service";
export const scheduleRequestRepository = new ScheduleRequestRepository();
export const scheduleSwapService = new ScheduleSwapService(scheduleRequestRepository);
export const slotChangeService = new SlotChangeService(scheduleRequestRepository);
