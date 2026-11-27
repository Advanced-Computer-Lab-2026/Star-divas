import { z } from "zod";
import { EXTRA_HOURS_PAYMENT_CHOICES, FORMAT_PATTERNS, SETTLEMENT_OPTIONS, SETTLEMENT_STATUSES, TERM_SEASONS } from "@/constants";
import { normalizeWalletAmount } from "@/utils/wallet.utils";

const id = z.string().regex(/^[a-f0-9]{24}$/i);
const date = z.iso.datetime({ precision: 3 });
const money = z.number().positive().refine(value => normalizeWalletAmount(value) !== null);
const cursorPayload = z.object({ version: z.literal(1), userId: id,
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID), submittedAt: date, id }).strict();
const cursor = z.string().min(1).max(1024).regex(/^[A-Za-z0-9_-]+$/).transform((value, context) => {
  try { return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown; }
  catch { context.addIssue({ code: "custom", message: "Invalid request cursor." }); return z.NEVER; }
}).pipe(cursorPayload);
export const studentExtraHoursQuerySchema = z.object({
  limit: z.string().regex(/^\d{1,2}$/).default("10").transform(Number).refine(value => value >= 1 && value <= 50),
  cursor: cursor.optional(),
}).strict();

export const extraHoursChoiceParamsSchema = z.object({ id }).strict();
export const extraHoursChoiceSchema = z.object({
  choice: z.enum(EXTRA_HOURS_PAYMENT_CHOICES),
  expectedVersion: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER - 1),
}).strict();

/** Validate an allowlisted persistence projection before exposing financial data. */
export const approvedExtraHoursSchema = z.object({
  id, academicYear: z.string().regex(FORMAT_PATTERNS.ACADEMIC_YEAR), season: z.enum(TERM_SEASONS).nullable(),
  requestedHours: z.number().int().positive().max(34),
  courses: z.array(z.object({ code: z.string().trim().min(1).max(100), creditHours: z.number().int().positive().max(34),
    isRepeat: z.boolean(), pricePerHour: money, subtotal: money }).strict()).min(1).max(34),
  totalCost: money, coordinatorNote: z.string().nullable(), resolvedAt: date.nullable(), submittedAt: date,
  settlementOption: z.enum(SETTLEMENT_OPTIONS).nullable(), settlementStatus: z.enum(SETTLEMENT_STATUSES),
  paymentChoice: z.enum(EXTRA_HOURS_PAYMENT_CHOICES).nullable().default(null),
  paymentChoiceVersion: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER - 1).default(0),
  gatewayPending: z.boolean().optional(),
  gatewayAttemptId: id.nullable().optional(),
  paymentReconciliationRequired: z.boolean().optional(),
}).strict().superRefine((record, context) => {
  const codes = record.courses.map(course => course.code);
  const hours = record.courses.reduce((sum, course) => sum + course.creditHours, 0);
  const piastres = record.courses.reduce((sum, course) => sum + Math.round(course.subtotal * 100), 0);
  if (new Set(codes).size !== codes.length || hours !== record.requestedHours ||
    !Number.isSafeInteger(piastres) || piastres !== Math.round(record.totalCost * 100) ||
    record.courses.some(course => Math.round(course.pricePerHour * 100) * course.creditHours !== Math.round(course.subtotal * 100))) {
    context.addIssue({ code: "custom", message: "Inconsistent approved request pricing." });
  }
});
