import "server-only";
import { extraHoursFinancialRecordRepository } from "@/repositories/extraHoursFinancialRecord.repository";
import { ExtraHoursFinancialRecordService } from "@/services/extraHoursFinancialRecord.service";

export const extraHoursFinancialRecordService =
  new ExtraHoursFinancialRecordService(extraHoursFinancialRecordRepository);
