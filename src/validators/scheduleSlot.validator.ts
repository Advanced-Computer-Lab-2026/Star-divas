/**
 * File overview: Zod validation schemas for schedule slot assignment endpoints (Requirement 76).
 */

import { z } from "zod";
import { FORMAT_PATTERNS } from "@/constants";

export const assignCourseSlotsSchema = z.object({
  studentId: z
    .string()
    .trim()
    .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID format (must be XX-XXXX or XX-XXXXX)"),
  termId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "termId must be a 24-character hexadecimal ObjectId"),
  courseCode: z
    .string()
    .trim()
    .min(1, "Course code is required"),
  slotIds: z
    .array(z.string().trim().min(1, "Slot ID cannot be empty"))
    .min(1, "At least one slot must be selected")
    .refine((items) => new Set(items).size === items.length, {
      message: "Duplicate slots cannot be selected",
    }),
});

export type AssignCourseSlotsSchema = z.infer<typeof assignCourseSlotsSchema>;

export const changeAssignedSlotSchema = z
  .object({
    studentId: z
      .string()
      .trim()
      .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID format (must be XX-XXXX or XX-XXXXX)"),
    termId: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{24}$/, "termId must be a 24-character hexadecimal ObjectId"),
    courseCode: z.string().trim().min(1, "Course code is required"),
    oldSlotId: z.string().trim().min(1, "Old slot ID is required"),
    newSlotId: z.string().trim().min(1, "New slot ID is required"),
  })
  .refine((data) => data.oldSlotId !== data.newSlotId, {
    message: "New slot must be different from the currently assigned slot",
    path: ["newSlotId"],
  });

export type ChangeAssignedSlotSchema = z.infer<typeof changeAssignedSlotSchema>;

export const removeAssignedSlotSchema = z.object({
  studentId: z
    .string()
    .trim()
    .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID format (must be XX-XXXX or XX-XXXXX)"),
  termId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "termId must be a 24-character hexadecimal ObjectId"),
  courseCode: z.string().trim().min(1, "Course code is required"),
  slotId: z.string().trim().min(1, "Slot ID is required"),
});

export type RemoveAssignedSlotSchema = z.infer<typeof removeAssignedSlotSchema>;

export const markReadyForReviewSchema = z.object({
  studentId: z
    .string()
    .trim()
    .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID format (must be XX-XXXX or XX-XXXXX)"),
  termId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "termId must be a 24-character hexadecimal ObjectId"),
});

export type MarkReadyForReviewSchema = z.infer<typeof markReadyForReviewSchema>;


export const processScheduleSchema = z.object({
  studentId: z
    .string()
    .trim()
    .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID format (must be XX-XXXX or XX-XXXXX)"),
  termId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "termId must be a 24-character hexadecimal ObjectId"),
});

export type ProcessScheduleSchema = z.infer<typeof processScheduleSchema>;

export const reopenScheduleSchema = z.object({
  studentId: z
    .string()
    .trim()
    .regex(FORMAT_PATTERNS.STUDENT_ID, "Invalid student ID format (must be XX-XXXX or XX-XXXXX)"),
  termId: z
    .string()
    .trim()
    .regex(/^[0-9a-fA-F]{24}$/, "termId must be a 24-character hexadecimal ObjectId"),
  reason: z
    .string()
    .trim()
    .min(1, "A reason for reopening the schedule is required"),
});

export type ReopenScheduleSchema = z.infer<typeof reopenScheduleSchema>;
