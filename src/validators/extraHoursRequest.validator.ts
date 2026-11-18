import { z } from "zod";
import { EXTRA_HOURS_DECISIONS, FORMAT_PATTERNS, SETTLEMENT_OPTIONS, SETTLEMENT_STATUSES } from "@/constants";

const objectId = /^[0-9a-fA-F]{24}$/;

export const extraHoursRequestIdSchema = z.object({
  id: z.string().regex(objectId, "Request ID must be a valid ObjectId."),
});

export const createExtraHoursRequestSchema = z.object({
  studentId: z.string().trim().regex(FORMAT_PATTERNS.STUDENT_ID),
  termId: z.string().trim().regex(objectId),
  courseCodes: z.array(z.string().trim().min(1).max(32)).min(1).max(20)
    .refine((codes) => new Set(codes).size === codes.length, "Courses must be unique."),
});

export const decideExtraHoursRequestSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  note: z.string().trim().min(1, "A decision note is required.").max(1000),
});

export const extraHoursRequestQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
  studentId: z.string().trim().regex(FORMAT_PATTERNS.STUDENT_ID).optional(),
  advisorId: z.string().trim().regex(objectId).optional(),
  advisorSearch: z.string().trim().min(1).max(100).optional(),
  termId: z.string().trim().regex(objectId).optional(),
  decision: z.enum(EXTRA_HOURS_DECISIONS).optional(),
  settlementOption: z.enum([...SETTLEMENT_OPTIONS, "none"]).optional(),
  settlementStatus: z.enum([...SETTLEMENT_STATUSES, "none"]).optional(),
});

export type CreateExtraHoursRequestInput = z.infer<typeof createExtraHoursRequestSchema>;
export type DecideExtraHoursRequestInput = z.infer<typeof decideExtraHoursRequestSchema>;
export type ExtraHoursRequestQueryInput = z.infer<typeof extraHoursRequestQuerySchema>;
