import "server-only";
import { financialReversalRequestRepository } from "@/repositories/financialReversalRequest.repository";
import { FinancialReversalRequestService } from "./financialReversalRequest.service";
export const financialReversalRequestService = new FinancialReversalRequestService(financialReversalRequestRepository);
