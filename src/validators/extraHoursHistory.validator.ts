import { z } from "zod";
import { CURRENCIES, FINANCIAL_RECORD_STATUSES, FINANCIAL_RECORD_TYPES, FORMAT_PATTERNS, SETTLEMENT_OPTIONS, SETTLEMENT_STATUSES, TERM_SEASONS } from "@/constants";
import { EXTRA_HOURS_DECISIONS } from "@/constants/extraHoursHistory";
import { normalizeWalletAmount } from "@/utils/wallet.utils";
const id = z.string().regex(/^[a-f0-9]{24}$/i);
const studentId = z.string().regex(FORMAT_PATTERNS.STUDENT_ID);
const date = z.iso.datetime();
const limit = z.string().regex(/^\d{1,2}$/).default("10").transform(Number).refine(value => value >= 1 && value <= 50);
const cursorPayload = z.object({ userId: id, studentId, requestId: id.nullable(), decision: z.enum(EXTRA_HOURS_DECISIONS).nullable(),
  at: date, id }).strict();
const cursor = z.string().min(1).max(1024).regex(/^[A-Za-z0-9_-]+$/).transform((value, context) => {
  try { return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown; }
  catch { context.addIssue({ code: "custom", message: "Invalid history cursor." }); return z.NEVER; }
}).pipe(cursorPayload);
export const extraHoursHistoryQuerySchema = z.object({ studentId: studentId.optional(), decision: z.enum(EXTRA_HOURS_DECISIONS).optional(),
  limit, cursor: cursor.optional() }).strict();
export const extraHoursHistoryRecordsQuerySchema = z.object({ limit, cursor: cursor.optional(), timelinePage: z.string().regex(/^\d{1,6}$/).transform(Number).refine(value => value >= 1 && value <= 100000).optional() }).strict();
export const extraHoursHistoryParamsSchema = z.object({ id }).strict();
export const extraHoursHistoryRequestSchema = z.object({ id, studentId, academicYear: z.string().regex(FORMAT_PATTERNS.ACADEMIC_YEAR),
  season: z.enum(TERM_SEASONS).nullable(), requestedHours: z.number().int().positive().max(34),
  courses: z.array(z.object({ code: z.string().min(1).max(100), creditHours: z.number().int().positive().max(34) }).strict()).min(1).max(34),
  coordinatorDecision: z.enum(EXTRA_HOURS_DECISIONS), coordinatorNote: z.string().nullable(), submittedAt: date,
  resolvedAt: date.nullable(), settlementStatus: z.enum(SETTLEMENT_STATUSES).nullable(), settlementOption: z.enum(SETTLEMENT_OPTIONS).nullable(),
  reversedAt: date.nullable(), reversalReason: z.string().nullable(), paymentReconciliationRequired: z.boolean(),
}).strict();
export const extraHoursHistoryRecordSchema = z.object({ id, requestId: id, studentId, createdAt: date,
  recordType: z.enum(FINANCIAL_RECORD_TYPES), status: z.enum(FINANCIAL_RECORD_STATUSES), method: z.enum(SETTLEMENT_OPTIONS),
  amount: z.number().positive().refine(value => normalizeWalletAmount(value) !== null), currency: z.enum(CURRENCIES),
  reference: z.string().min(1).max(200), installment: z.string().nullable(), confirmedAt: date.nullable(),
  reversedAt: date.nullable(), reversalReason: z.string().nullable(),
}).strict();

export const historyEventSchema = z.object({ key: z.string(), at: date, title: z.string(), detail: z.string().nullable() }).strict();
