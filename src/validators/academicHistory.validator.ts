import { z } from "zod";
import { FORMAT_PATTERNS, TIMETABLE_DAYS } from "@/constants";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const academicStudentParamSchema = z.object({
  studentId: z
    .string()
    .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid GUC student ID"),
});

export const academicHistoryQuerySchema = z.object({
  termId: z
    .string()
    .regex(objectIdRegex, "termId must be a valid ObjectId")
    .optional(),
  section: z
    .enum(["current", "completed", "remaining"])
    .optional()
    .default("current"),
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(25).optional().default(10),
});

/** "all" returns every attended year at once. */
const transcriptYearSchema = z.union([
  z.literal("all"),
  z.string().regex(FORMAT_PATTERNS.ACADEMIC_YEAR, "academicYear must use YYYY/YYYY or all"),
]);

export const transcriptQuerySchema = z.object({
  academicYear: transcriptYearSchema.optional(),
});

export const transcriptPdfQuerySchema = z.object({
  academicYear: transcriptYearSchema,
});

const dayPreferenceSchema = z.object({
  kind: z.enum(["preferDay", "avoidDay", "dayOff"]),
  value: z.enum(TIMETABLE_DAYS),
  priority: z.number().int().min(1),
});

const timePreferenceSchema = z
  .object({
    kind: z.enum(["preferTimeRange", "avoidTimeRange"]),
    value: z.object({
      startTime: z.string().regex(timeRegex, "Invalid start time"),
      endTime: z.string().regex(timeRegex, "Invalid end time"),
    }),
    priority: z.number().int().min(1),
  })
  .superRefine((preference, context) => {
    if (preference.value.startTime >= preference.value.endTime) {
      context.addIssue({
        code: "custom",
        path: ["value", "endTime"],
        message: "End time must be after start time",
      });
    }
  });

const groupPreferenceSchema = z.object({
  kind: z.literal("preferGroup"),
  value: z.object({
    courseCode: z
      .string()
      .trim()
      .optional()
      .transform((code) => code || undefined),
    groupNumber: z.number().int().min(1),
  }),
  priority: z.number().int().min(1),
});

export const rankedPreferenceSchema = z.discriminatedUnion("kind", [
  dayPreferenceSchema,
  timePreferenceSchema,
  groupPreferenceSchema,
]);

export const updatePreferencesSchema = z
  .object({
    termId: z
      .string()
      .regex(objectIdRegex, "termId must be a valid ObjectId"),
    ranked: z.array(rankedPreferenceSchema).max(20),
    note: z.string().trim().max(1000).optional().default(""),
  })
  .superRefine((input, context) => {
    const priorities = input.ranked.map((item) => item.priority);
    if (new Set(priorities).size !== priorities.length) {
      context.addIssue({
        code: "custom",
        path: ["ranked"],
        message: "Preference priorities must be unique",
      });
      return;
    }

    const ordered = [...priorities].sort((a, b) => a - b);
    if (ordered.some((priority, index) => priority !== index + 1)) {
      context.addIssue({
        code: "custom",
        path: ["ranked"],
        message: "Preference priorities must form a continuous order",
      });
    }
  });

export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
