import { z } from "zod";
import { FORMAT_PATTERNS } from "@/constants";

const objectId = /^[0-9a-fA-F]{24}$/;

export const advisingScheduleBuilderQuerySchema = z.object({
  studentId: z.string().trim().regex(FORMAT_PATTERNS.STUDENT_ID),
  termId: z.string().trim().regex(objectId),
});

export const advisingScheduleBuilderCourseSchema = advisingScheduleBuilderQuerySchema.extend({
  courseCode: z.string().trim().min(1).max(32),
});

export type AdvisingScheduleBuilderQuery = z.infer<typeof advisingScheduleBuilderQuerySchema>;
export type AdvisingScheduleBuilderCourseInput = z.infer<typeof advisingScheduleBuilderCourseSchema>;
