import { z } from "zod";
import { FORMAT_PATTERNS, GRADUATION_PLAN_STATUSES, REQUEST_DECISION_STATUSES } from "@/constants";

export const graduationIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid record ID.");
export const graduationStudentSchema = z.string().trim().regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID.");
export const graduationContextSchema = z.object({ studentId: graduationStudentSchema }).strict();
const version = z.number().int().min(1);
const terms = z.array(z.object({
  term: graduationIdSchema,
  courses: z.array(z.string().trim().min(1).max(40)).max(150),
}).strict()).max(3).refine(items => new Set(items.map(item => item.term)).size === items.length, "A term cannot appear twice.");
export const graduationCreateSchema = z.object({
  studentId: graduationStudentSchema, terms, exitExamRequestId: graduationIdSchema.nullable().default(null),
}).strict();
export const graduationUpdateSchema = graduationCreateSchema.omit({ studentId: true }).extend({ version }).strict();
export const graduationVersionSchema = z.object({ version }).strict();
export const graduationDecisionSchema = z.object({
  version, decision: z.enum(["accepted", "rejected"]), note: z.string().trim().min(1).max(2000),
}).strict();
export const exitExamCreateSchema = z.object({
  studentId: graduationStudentSchema, courseCode: z.string().trim().min(1).max(40),
  reason: z.string().trim().min(1).max(2000),
}).strict();
export const exitExamDecisionSchema = graduationDecisionSchema.extend({ decision: z.enum(["approved", "rejected"]) }).strict();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}, "Invalid calendar date.");
const queryShape = {
  page: z.coerce.number().int().min(1).max(10000).default(1),
  advisorId: graduationIdSchema.optional(), studentId: graduationStudentSchema.optional(),
  search: z.string().trim().max(100).optional(), fromDate: date.optional(), toDate: date.optional(),
};
export const exitExamCandidateQuerySchema = z.object({ page: queryShape.page, search: queryShape.search }).strict();
const datesInOrder = (value: { fromDate?: string; toDate?: string }) => !value.fromDate || !value.toDate || value.fromDate <= value.toDate;
export const graduationQuerySchema = z.object({ ...queryShape, status: z.enum(GRADUATION_PLAN_STATUSES).optional() }).strict()
  .refine(datesInOrder, "Start date must be on or before end date.");
export const exitExamQuerySchema = z.object({ ...queryShape, advisorName: z.string().trim().max(100).optional(), status: z.enum(REQUEST_DECISION_STATUSES).optional() }).strict()
  .refine(datesInOrder, "Start date must be on or before end date.");
