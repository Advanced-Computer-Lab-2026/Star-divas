import "server-only";
import { ScheduleRequestRepository } from "@/repositories/scheduleRequest.repository";
import { ScheduleSwapService } from "./scheduleSwap.service";
import { SlotChangeService } from "./slotChange.service";
import { MultiWaySwapRepository } from "@/repositories/multiWaySwap.repository";
import { MultiWaySwapService } from "./multiWaySwap.service";
import type { MultiWaySwapStore } from "@/types/multiWaySwap.types";
export const scheduleRequestRepository = new ScheduleRequestRepository();
const multiWaySwapRepository = new MultiWaySwapRepository();
export const multiWaySwapService = new MultiWaySwapService(multiWaySwapRepository);
export const scheduleSwapService = new ScheduleSwapService(multiWaySwapRepository, undefined,
  (store, term) => multiWaySwapService.reconcile(store as MultiWaySwapStore, term));
export const slotChangeService = new SlotChangeService(scheduleRequestRepository);
