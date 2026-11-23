// src/validators/courseOffering.validator.ts
import { z } from "zod";
import { MAJORS, SLOT_TYPES, TERM_SEASONS, TIMETABLE_DAYS } from "@/constants";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const academicYearRegex = /^\d{4}\/\d{4}$/;
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

/**
 * Validator for an individual slot (lecture, tutorial, lab).
 */
export const createSlotSchema = z.object({
  slotId: z.string().trim().min(1).optional(),
  type: z.enum(SLOT_TYPES, {
    message: `type must be one of: ${SLOT_TYPES.join(", ")}`,
  }),
  groupNumber: z.number({ message: "groupNumber is required" }).int().min(1, "groupNumber must be at least 1"),
  day: z.enum(TIMETABLE_DAYS, {
    message: `day must be one of: ${TIMETABLE_DAYS.join(", ")}`,
  }),
  startTime: z.string().regex(timeRegex, "startTime must be in 24h format HH:mm"),
  endTime: z.string().regex(timeRegex, "endTime must be in 24h format HH:mm"),
  room: z.string().trim().min(1, "room is required"),
  maxCapacity: z.number({ message: "maxCapacity is required" }).int().min(1, "maxCapacity must be at least 1"),
  assignedCount: z.number().int().min(0, "assignedCount cannot be negative").optional().default(0),
});

/**
 * Validator for eligible cohorts (major and semester).
 */
export const eligibleCohortSchema = z.object({
  major: z.enum(MAJORS, {
    message: `major must be one of: ${MAJORS.join(", ")}`,
  }),
  semester: z
    .number({ message: "semester is required" })
    .int()
    .min(1, "semester must be at least 1")
    .max(10, "semester cannot exceed 10"),
});

/**
 * Validator for creating a course offering (Requirement 22).
 */
export const createCourseOfferingSchema = z.object({
  academicYear: z
    .string()
    .regex(academicYearRegex, "academicYear must follow format YYYY/YYYY (e.g. 2026/2027)"),
  term: z.string().regex(objectIdRegex, "term must be a valid 24-character hexadecimal ObjectId"),
  season: z.enum(TERM_SEASONS, {
    message: `season must be one of: ${TERM_SEASONS.join(", ")}`,
  }),
  courseId: z.string().regex(objectIdRegex, "courseId must be a valid 24-character hexadecimal ObjectId"),
  courseCode: z.string().trim().min(1, "courseCode is required"),
  isPublished: z.boolean().optional().default(false),
  instructors: z.array(z.string().trim().min(1)).default([]),
  eligibleCohorts: z.array(eligibleCohortSchema).default([]),
  slots: z.array(createSlotSchema).min(1, "At least one slot is required in a course offering"),
});

/**
 * Validator for querying course offerings by term (Requirement 23).
 */
export const getCourseOfferingsQuerySchema = z.object({
  term: z.string().regex(objectIdRegex, "term query parameter must be a valid 24-character hexadecimal ObjectId"),
  isPublished: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
});

/**
 * Validator for course offering ID route parameter (Requirement 23).
 */
export const offeringIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "id parameter must be a valid 24-character hexadecimal ObjectId"),
});

export const duplicateOfferingsSchema = z.object({
  sourceTermId: z.string().regex(objectIdRegex, "sourceTermId must be a valid 24-character hexadecimal ObjectId"),
  targetTermId: z.string().regex(objectIdRegex, "targetTermId must be a valid 24-character hexadecimal ObjectId"),
}).refine((value) => value.sourceTermId !== value.targetTermId, {
  message: "Choose two different academic terms.",
  path: ["targetTermId"],
});

/**
 * Validator for updating an individual slot (Requirement 25).
 */
export const updateSlotSchema = z.object({
  slotId: z.string().trim().min(1).optional(),
  type: z.enum(SLOT_TYPES, {
    message: `type must be one of: ${SLOT_TYPES.join(", ")}`,
  }),
  groupNumber: z.number({ message: "groupNumber is required" }).int().min(1, "groupNumber must be at least 1"),
  day: z.enum(TIMETABLE_DAYS, {
    message: `day must be one of: ${TIMETABLE_DAYS.join(", ")}`,
  }),
  startTime: z.string().regex(timeRegex, "startTime must be in 24h format HH:mm"),
  endTime: z.string().regex(timeRegex, "endTime must be in 24h format HH:mm"),
  room: z.string().trim().min(1, "room is required"),
  maxCapacity: z.number({ message: "maxCapacity is required" }).int().min(1, "maxCapacity must be at least 1"),
  assignedCount: z.number().int().min(0, "assignedCount cannot be negative").optional(),
});

/**
 * Validator for updating a course offering (Requirements 25 & 27).
 */
export const updateCourseOfferingSchema = z.object({
  academicYear: z
    .string()
    .regex(academicYearRegex, "academicYear must follow format YYYY/YYYY (e.g. 2026/2027)")
    .optional(),
  season: z.enum(TERM_SEASONS, {
    message: `season must be one of: ${TERM_SEASONS.join(", ")}`,
  }).optional(),
  courseCode: z.string().trim().min(1, "courseCode cannot be empty").optional(),
  isPublished: z.boolean().optional(),
  instructors: z.array(z.string().trim().min(1)).optional(),
  eligibleCohorts: z.array(eligibleCohortSchema).optional(),
  slots: z.array(updateSlotSchema).min(1, "At least one slot is required in a course offering").optional(),
});

/**
 * Validator for querying course slots with remaining capacity (Requirement 75).
 */
export const getCourseSlotsCapacityQuerySchema = z
  .object({
    offeringId: z
      .string()
      .regex(objectIdRegex, "offeringId must be a valid 24-character hexadecimal ObjectId")
      .optional(),
    termId: z
      .string()
      .regex(objectIdRegex, "termId must be a valid 24-character hexadecimal ObjectId")
      .optional(),
    courseCode: z.string().trim().min(1, "courseCode cannot be empty").optional(),
    type: z.enum(SLOT_TYPES).optional(),
    availableOnly: z
      .enum(["true", "false"])
      .optional()
      .transform((val) => val === "true"),
  })
  .refine(
    (data) =>
      data.offeringId !== undefined ||
      (data.termId !== undefined && data.courseCode !== undefined),
    {
      message: "Either offeringId or both termId and courseCode must be provided",
    }
  );

/**
 * Validator for slots route param (Requirement 75).
 */
export const courseSlotsParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "id parameter must be a valid 24-character hexadecimal ObjectId"),
});

export const courseSlotsFilterQuerySchema = z.object({
  type: z.enum(SLOT_TYPES).optional(),
  availableOnly: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => val === "true"),
});

export type CreateCourseOfferingSchemaInput = z.infer<typeof createCourseOfferingSchema>;
export type CreateSlotSchemaInput = z.infer<typeof createSlotSchema>;
export type EligibleCohortSchemaInput = z.infer<typeof eligibleCohortSchema>;
export type UpdateSlotSchemaInput = z.infer<typeof updateSlotSchema>;
export type UpdateCourseOfferingSchemaInput = z.infer<typeof updateCourseOfferingSchema>;
export type GetCourseSlotsCapacityQueryInput = z.infer<typeof getCourseSlotsCapacityQuerySchema>;
