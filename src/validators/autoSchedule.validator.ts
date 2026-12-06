/**
 * File overview: Zod request validators for Sprint 3 Feature #1
 * (Smart Auto-Schedule Generator) API endpoints.
 */
import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const autoGenerateSchema = z.object({
  termId: z
    .string()
    .trim()
    .regex(objectIdRegex, "termId must be a valid MongoDB ObjectId"),
  fillRemainingHours: z.boolean().optional().default(true),
  maxCandidates: z.number().int().min(1).max(3).optional().default(3),
});

export type AutoGenerateSchemaInput = z.infer<typeof autoGenerateSchema>;

export const autoApplySlotSchema = z.object({
  courseCode: z.string().trim().min(1, "courseCode is required"),
  slotId: z.string().trim().min(1, "slotId is required"),
});

export const autoApplySchema = z.object({
  termId: z
    .string()
    .trim()
    .regex(objectIdRegex, "termId must be a valid MongoDB ObjectId"),
  courseCodes: z
    .array(z.string().trim().min(1, "Course code cannot be empty"))
    .min(1, "At least one course must be included")
    .refine(
      (codes) => new Set(codes).size === codes.length,
      "Duplicate course codes are not allowed",
    ),
  assignedSlots: z
    .array(autoApplySlotSchema)
    .min(1, "At least one assigned slot is required"),
  candidateRank: z.number().int().min(1).max(3).optional().default(1),
  preferenceMatchPercent: z
    .number()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .default(null),
  satisfiedCount: z.number().int().min(0).optional().default(0),
  applicableCount: z.number().int().min(0).optional().default(0),
});

export type AutoApplySchemaInput = z.infer<typeof autoApplySchema>;
