import { z } from "zod";
import { FORMAT_PATTERNS, SCHEDULE_HISTORY_ACTIONS } from "@/constants";

const dateOnly = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Use a valid date.");

const filterFields = {
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID, "Use a student ID like 64-12345.").optional(),
  action: z.enum(SCHEDULE_HISTORY_ACTIONS).optional(),
  fromDate: dateOnly.optional(),
  toDate: dateOnly.optional(),
  search: z.string().trim().max(100, "Search must be 100 characters or fewer.").optional()
    .transform((value) => value || undefined),
};

function dateOrder(value: { fromDate?: string; toDate?: string }) {
  return !value.fromDate || !value.toDate || value.fromDate <= value.toDate;
}
const dateOrderIssue = { message: "The start date must be on or before the end date.", path: ["toDate"] };

export const scheduleActivityQuerySchema = z.object({
  ...filterFields,
  page: z.coerce.number().int().min(1).max(100_000).default(1),
}).strict().refine(dateOrder, dateOrderIssue);

export const scheduleActivityExportSchema = z.object({
  ...filterFields,
  format: z.enum(["csv", "pdf"]),
}).strict().refine(dateOrder, dateOrderIssue);
