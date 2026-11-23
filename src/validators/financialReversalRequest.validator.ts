import { z } from "zod";
import { FINANCIAL_REVERSAL_REQUEST_STATUSES, FINANCIAL_REVERSAL_DECISIONS } from "@/constants/financialReversals";
import { FORMAT_PATTERNS } from "@/constants";

export const reversalIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const reason = z.string().trim().min(1, "A reason is required.").max(1000);
export const submitFinancialReversalSchema = z.object({ financialRecordId: reversalIdSchema, reason }).strict();
export const decideFinancialReversalSchema = z.object({ decision: z.enum(FINANCIAL_REVERSAL_DECISIONS), note: reason }).strict();
export const financialReversalQuerySchema = z.object({
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID).optional(),
  status: z.enum(FINANCIAL_REVERSAL_REQUEST_STATUSES).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  chargePage: z.coerce.number().int().min(1).max(100000).default(1),
}).strict();
export type FinancialReversalQuery = z.infer<typeof financialReversalQuerySchema>;
