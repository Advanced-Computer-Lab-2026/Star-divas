import { z } from "zod";
import { FORMAT_PATTERNS } from "@/constants";

export const assignStudentGroupSchema = z.object({
  studentId: z
    .string()
    .trim()
    .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID format (must be XX-XXXX or XX-XXXXX)"),
  termId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "termId must be a 24-character hexadecimal ObjectId"),
  studyGroup: z
    .coerce
    .number()
    .int("Study group must be an integer")
    .min(1, "Study group must be at least 1"),
  templateId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "templateId must be a 24-character hexadecimal ObjectId")
    .optional(),
});

export type AssignStudentGroupSchema = z.infer<typeof assignStudentGroupSchema>;
