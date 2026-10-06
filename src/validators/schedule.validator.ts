/**
 * File overview: Validates the optional student and term query parameters
 * accepted by the weekly Student Schedule API.
 */
import { z } from "zod";
import { FORMAT_PATTERNS } from "@/constants";

export const scheduleQuerySchema = z.object({
  studentId: z.string().regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID").optional(),
  term: z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid academic term ID").optional(),
}).strict();
