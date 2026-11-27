import { z } from "zod";
import { FINANCIAL_RECORD_STATUSES, FORMAT_PATTERNS, SETTLEMENT_OPTIONS } from "@/constants";
import { extraHoursHistoryRecordSchema } from "./extraHoursHistory.validator";
const id = z.string().regex(/^[a-f0-9]{24}$/i);
const cursorPayload = z.object({ version: z.literal(1), userId: id, studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID),
  method: z.enum(SETTLEMENT_OPTIONS).nullable(), status: z.enum(FINANCIAL_RECORD_STATUSES).nullable(), createdAt: z.iso.datetime(), id }).strict();
const cursor = z.string().min(1).max(1024).regex(/^[A-Za-z0-9_-]+$/).transform((value, context) => {
  try { return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown; }
  catch { context.addIssue({ code: "custom", message: "Invalid payment-history cursor." }); return z.NEVER; }
}).pipe(cursorPayload);
export const studentPaymentsQuerySchema = z.object({
  limit: z.string().regex(/^\d{1,2}$/).default("10").transform(Number).refine(value => value >= 1 && value <= 50),
  method: z.enum(SETTLEMENT_OPTIONS).optional(), status: z.enum(FINANCIAL_RECORD_STATUSES).optional(), cursor: cursor.optional(),
}).strict();
/** Internal ownership evidence is validated then removed from the public DTO. */
export const studentPaymentStoredRecordSchema = extraHoursHistoryRecordSchema.extend({ linkedStudentId: z.string().nullable() });
