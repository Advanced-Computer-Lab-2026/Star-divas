import { z } from "zod";
import { FINANCIAL_RECORD_STATUSES, SETTLEMENT_OPTIONS } from "@/constants";

const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const cursorPayloadSchema = z.object({
  version: z.literal(1),
  userId: objectId,
  search: z.string().max(100).nullable(),
  filters: z.object({
    fromDate: z.iso.date().nullable(),
    toDate: z.iso.date().nullable(),
    settlementOption: z.enum(SETTLEMENT_OPTIONS).nullable(),
    status: z.enum(FINANCIAL_RECORD_STATUSES).nullable(),
  }).strict(),
  createdAt: z.iso.datetime({ precision: 3 }),
  id: objectId,
}).strict();

const cursorSchema = z.string().min(1).max(1024).regex(/^[A-Za-z0-9_-]+$/)
  .transform((value, context) => {
    try {
      return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as unknown;
    } catch {
      context.addIssue({ code: "custom", message: "Invalid financial-record cursor." });
      return z.NEVER;
    }
  }).pipe(cursorPayloadSchema);

export const extraHoursFinancialRecordQuerySchema = z.object({
  limit: z.string().regex(/^\d{1,2}$/).default("20").transform(Number)
    .refine(value => value >= 1 && value <= 50, "Choose between 1 and 50 financial records."),
  search: z.string().trim().max(100, "Search must be 100 characters or fewer.")
    .transform(value => value || undefined).optional(),
  fromDate: z.iso.date().optional(),
  toDate: z.iso.date().optional(),
  settlementOption: z.enum(SETTLEMENT_OPTIONS).optional(),
  status: z.enum(FINANCIAL_RECORD_STATUSES).optional(),
  cursor: cursorSchema.optional(),
}).strict().refine(
  query => !query.fromDate || !query.toDate || query.fromDate <= query.toDate,
  { path: ["toDate"], message: "The end date must be on or after the start date." },
);
