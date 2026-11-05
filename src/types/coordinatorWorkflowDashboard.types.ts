import type { StudentWorkflowStatus } from "@/services/student-workflow";

export type CoordinatorWorkflowRequestType =
  | "groupSwap"
  | "scheduleDraft"
  | "studentReview"
  | "changeRequest"
  | "approval"
  | "settlement"
  | "processing"
  | "workflow";

export interface CoordinatorWorkflowDashboardItem {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  studentType: "normalStudent" | "advisingStudent";
  assignedAdvisorId: string | null;
  assignedAdvisorName: string | null;
  workflowStatus: StudentWorkflowStatus;
  blockingStep: string | null;
  requestType: CoordinatorWorkflowRequestType;
  requestLabel: string;
  requestStatus: string;
  requestDetails: string | null;
  requestId: string | null;
  updatedAt: string | null;
}

export interface CoordinatorWorkflowDashboardGroup {
  studentType: "normalStudent" | "advisingStudent";
  requestType: CoordinatorWorkflowRequestType;
  requestLabel: string;
  advisorId: string | null;
  advisorName: string | null;
  items: CoordinatorWorkflowDashboardItem[];
}

export interface CoordinatorWorkflowDashboard {
  academicTerm: { academicYear: string; season: string } | null;
  studentCount: number;
  itemCount: number;
  groups: CoordinatorWorkflowDashboardGroup[];
}
