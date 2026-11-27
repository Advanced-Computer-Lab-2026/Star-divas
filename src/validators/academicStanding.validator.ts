import { z } from "zod";
import { ACADEMIC_STANDINGS, FORMAT_PATTERNS } from "@/constants";

export const standingStudentIdSchema = z.string().trim().regex(FORMAT_PATTERNS.STUDENT_ID, "Student IDs use the XX-XXXXX format.");

export const recordStandingSchema = z.object({
  termId: z.string().regex(/^[a-f\d]{24}$/i, "Choose an academic term."),
  standing: z.enum(ACADEMIC_STANDINGS),
}).strict();
