import "server-only";
import { extraHoursFinancialReversalRepository } from "@/repositories/extraHoursFinancialReversal.repository";
import { ExtraHoursFinancialReversalService } from "@/services/extraHoursFinancialReversal.service";

export const extraHoursFinancialReversalService =
  new ExtraHoursFinancialReversalService(extraHoursFinancialReversalRepository);
