import { z } from "zod";
import { ADVISING_REASONS, FORMAT_PATTERNS, MAJORS, SCHEDULE_STATUSES } from "@/constants";

export const advisorEmailSchema = z.object({
  email: z.string().trim().toLowerCase().regex(FORMAT_PATTERNS.STAFF_EMAIL, "Enter a GUC staff email ending in @guc.edu.eg"),
});

export const advisorAssignmentSchema = z.object({
  studentId: z.string().trim().regex(FORMAT_PATTERNS.STUDENT_ID),
  advisorId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid advisor ID"),
});

export const advisingStudentQuerySchema = z.object({
  term: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  search: z.string().trim().max(100).optional(),
  advisorId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  major: z.enum(MAJORS).optional(),
  advisingReason: z.enum(ADVISING_REASONS).optional(),
  scheduleStatus: z.enum(SCHEDULE_STATUSES).optional(),
  pendingRequestType: z.enum(["slotChange", "mandatoryCourseRemoval", "extraHours", "exitExam", "graduationPlan"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
}).refine(input => !(input.scheduleStatus || input.pendingRequestType) || !!input.term, {
  message: "Select an academic term for schedule or pending-request filters", path: ["term"],
});

export const advisorMembershipSchema = advisorEmailSchema.extend({
  inAdvisingSystem: z.boolean(),
});

export const advisingStudentIdSchema = z.string().trim().regex(FORMAT_PATTERNS.STUDENT_ID);
export const advisorObjectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export type AdvisingStudentQuery = z.infer<typeof advisingStudentQuerySchema>;
