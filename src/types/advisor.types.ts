export interface AdvisorSummary {
  _id: string;
  fullName: string;
  email: string;
  inAdvisingSystem: boolean;
  accountStatus: string;
}

export interface AdvisorActor {
  _id: string;
  fullName: string;
  email: string;
  /** Administrators only read student details; every other advising action rejects them. */
  role: "advisor" | "coordinator" | "administrator";
  inAdvisingSystem?: boolean;
}

export interface AdvisingStudentSummary {
  academicTerm?: { id: string; academicYear: string; season: string } | null;
  scheduleStatus?: string | null;
  pendingRequestTypes?: string[];
  _id: string;
  studentId: string;
  fullName: string;
  email: string;
  major?: string;
  currentSemester?: number;
  assignedAdvisorId: AdvisorSummary | null;
  workflowStatus?: string;
  blockingStep?: string | null;
  workflowUpdatedAt?: string | null;
  advisingReason?: string;
  accountStatus?: string;
}

export type AdvisingWorkflowSnapshot = import("@/services/student-workflow").StudentWorkflowSnapshot & {
  academicTerm?: { id: string; academicYear: string; season: string };
  pendingRequestTypes?: string[];
};

export interface AdvisingStudentDetails extends AdvisingStudentSummary {
  termHistory?: AdvisingTermProgress[];
  academicStanding?: string;
  gpa?: number;
  advisorHistory: { advisorId: AdvisorSummary | null; assignedAt: string; unassignedAt: string | null }[];
  academicRecord?: {
    completedHours?: number;
    completed?: { code: string; grade: string; academicYear: string; season: string }[];
    current?: string[]; remaining?: string[]; failed?: string[]; unattended?: string[];
  };
}

export interface AdvisingTermProgress {
  academicTerm: { id: string; academicYear: string; season: string } | null;
  scheduleStatus: string | null;
  workflowStatus: string;
  blockingStep: string | null;
  pendingRequestTypes: string[];
  workflowUpdatedAt: string | null;
}

export interface AdvisingStudentPage {
  students: AdvisingStudentSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdvisorTerm {
  _id: string;
  academicYear: string;
  season: string;
}
