import "server-only";
import { ExtraHoursHistoryService } from "./extraHoursHistory.service";
import { extraHoursHistoryRepository } from "@/repositories/extraHoursHistory.repository";
export const extraHoursHistoryService = new ExtraHoursHistoryService(extraHoursHistoryRepository);
