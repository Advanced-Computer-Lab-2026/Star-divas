import type { FINANCIAL_REVERSAL_REQUEST_STATUSES } from "@/constants/financialReversals";

export type FinancialReversalRequestStatus = (typeof FINANCIAL_REVERSAL_REQUEST_STATUSES)[number];

export interface ReversalCharge {
  id: string;
  studentId: string;
  extraHoursRequestId: string;
  action: "refund" | "cancel";
  amount: number;
  referenceNumber: string;
  settlementOption: string;
  pendingRequestId?: string;
}

export interface FinancialReversalRequestItem extends ReversalCharge {
  financialRecordId: string;
  status: FinancialReversalRequestStatus;
  reason: string;
  requestedByName: string;
  requestedByRole: string;
  submittedAt: string;
  responseNote: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
}

export interface FinancialReversalWorkspace {
  requests: FinancialReversalRequestItem[];
  charges: ReversalCharge[];
  page: number;
  totalPages: number;
  chargePage: number;
  chargeTotalPages: number;
  canSubmit: boolean;
  canReview: boolean;
  canFilterStudents: boolean;
}
