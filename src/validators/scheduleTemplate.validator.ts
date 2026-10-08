// src/validators/scheduleTemplate.validator.ts
import { z } from "zod";
import { FACULTIES, MAJORS, SLOT_TYPES, TIMETABLE_DAYS } from "@/constants";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
const objectIdRegex = /^[0-9a-fA-F]{24}$/;

/**
 * Validator for a timetable slot inside a schedule template.
 */
export const scheduleSlotSchema = z.object({
  courseCode: z.string().trim().min(1, "courseCode is required"),
  slotId: z.string().trim().min(1, "slotId is required"),
  type: z.enum(SLOT_TYPES, {
    message: `type must be one of: ${SLOT_TYPES.join(", ")}`,
  }),
  day: z.enum(TIMETABLE_DAYS, {
    message: `day must be one of: ${TIMETABLE_DAYS.join(", ")}`,
  }),
  startTime: z.string().regex(timeRegex, "startTime must be in 24h format HH:mm"),
  endTime: z.string().regex(timeRegex, "endTime must be in 24h format HH:mm"),
  room: z.string().trim().min(1, "room is required"),
});

/**
 * Validator for creating a standard schedule template (Requirement 28).
 */
export const createScheduleTemplateSchema = z.object({
  term: z.string().regex(objectIdRegex, "term must be a valid 24-character hexadecimal ObjectId"),
  faculty: z.enum(FACULTIES).default("MET"),
  major: z.enum(MAJORS, {
    message: `major must be one of: ${MAJORS.join(", ")}`,
  }),
  semester: z
    .number({ message: "semester is required" })
    .int()
    .min(1, "semester must be at least 1")
    .max(10, "semester cannot exceed 10"),
  studyGroup: z
    .number({ message: "studyGroup is required" })
    .int()
    .min(1, "studyGroup must be at least 1"),
  isPublished: z.boolean().optional().default(false),
  slots: z.array(scheduleSlotSchema).min(1, "At least one slot is required in a schedule template"),
});

export type CreateScheduleTemplateValidation = z.infer<typeof createScheduleTemplateSchema>;

/**
 * Query schema for listing schedule templates.
 */
export const getScheduleTemplatesQuerySchema = z.object({
  term: z.string().regex(objectIdRegex, "term must be a valid ObjectId").optional(),
  major: z.enum(MAJORS).optional(),
  semester: z.coerce.number().int().min(1).max(10).optional(),
  studyGroup: z.coerce.number().int().min(1).optional(),
});

export type GetScheduleTemplatesQuery = z.infer<typeof getScheduleTemplatesQuerySchema>;

/**
 * Route parameter validator for template ID.
 */
export const templateIdParamSchema = z.object({
  id: z.string().regex(objectIdRegex, "template id must be a valid 24-character hexadecimal ObjectId"),
});

/**
 * Validator for updating a standard schedule template (Requirement 29).
 */
export const updateScheduleTemplateSchema = z
  .object({
    major: z.enum(MAJORS, {
      message: `major must be one of: ${MAJORS.join(", ")}`,
    }).optional(),
    semester: z
      .number()
      .int()
      .min(1, "semester must be at least 1")
      .max(10, "semester cannot exceed 10")
      .optional(),
    studyGroup: z
      .number()
      .int()
      .min(1, "studyGroup must be at least 1")
      .optional(),
    isPublished: z.boolean().optional(),
    slots: z
      .array(scheduleSlotSchema)
      .min(1, "At least one slot is required in a schedule template")
      .optional(),
  })
  .refine(
    (data) =>
      data.major !== undefined ||
      data.semester !== undefined ||
      data.studyGroup !== undefined ||
      data.isPublished !== undefined ||
      data.slots !== undefined,
    {
      message: "At least one field must be provided to update a schedule template",
    }
  );

export type UpdateScheduleTemplateValidation = z.infer<typeof updateScheduleTemplateSchema>;
