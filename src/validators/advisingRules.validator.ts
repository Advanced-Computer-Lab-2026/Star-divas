import { z } from "zod";
import { FORMAT_PATTERNS, MANDATORY_REMOVAL_REASONS, REQUEST_DECISION_STATUSES } from "@/constants";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "termId must be a valid id");
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD date");

export const advisingRulesQuerySchema = z.object({
  termId: objectId.optional(),
});

export const mandatorySelectionSchema = z.object({
  termId: objectId.optional(),
  courseCodes: z.array(z.string().trim().min(1)).max(40),
});

export const bachelorProjectSchema = z.object({
  termId: objectId.optional(),
  season: z.enum(["Winter", "Spring"]).optional(),
  companionCodes: z.array(z.string().trim().min(1)).max(4).optional(),
  remove: z.boolean().optional(),
});

export const removalRequestSchema = z.object({
  termId: objectId.optional(),
  courseCode: z.string().trim().min(1),
  reason: z.enum(MANDATORY_REMOVAL_REASONS),
  explanation: z.string().trim().min(3).max(1000),
});

export const removalListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  advisorId: objectId.optional(),
  status: z.enum(REQUEST_DECISION_STATUSES).optional(),
  fromDate: dateOnly.optional(),
  toDate: dateOnly.optional(),
}).refine(
  (query) => !query.fromDate || !query.toDate || query.fromDate <= query.toDate,
  { message: "fromDate must be on or before toDate", path: ["toDate"] }
);

export const removalDecisionSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  note: z.string().trim().min(3).max(1000),
});

export const studentIdParamSchema = z.object({
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid GUC student ID"),
});

export const removalIdParamSchema = z.object({
  id: objectId,
});
