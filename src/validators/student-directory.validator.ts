import { z } from "zod";

const workflowStatuses = [
  "scheduleAssigned",
  "swapRequestOpen",
  "swapCompleted",
  "swapWithdrawn",
  "swapExpired",
  "notStarted",
  "draft",
  "readyForStudentReview",
  "changeRequestPending",
  "pendingApproval",
  "awaitingPaymentChoice",
  "deferredToNextInstallment",
  "readyToProcess",
  "processed",
  "reopened",
] as const;

export const studentDirectoryQuerySchema = z.object({
  search: z.string().trim().max(100).optional().default(""),
  studentType: z.enum(["normalStudent", "advisingStudent"]).optional(),
  assignedAdvisorId: z.string().trim().max(100).optional(),
  major: z.enum(["CS", "DMET"]).optional(),
  semester: z.coerce.number().int().min(1).max(20).optional(),
  academicStanding: z.enum(["good", "probation"]).optional(),
  workflowStatus: z.enum(workflowStatuses).optional(),
  blockingStep: z.string().trim().max(100).optional(),
  accountStatus: z.enum(["active", "inactive"]).optional(),
});

export type StudentDirectoryQuery = z.infer<typeof studentDirectoryQuerySchema>;