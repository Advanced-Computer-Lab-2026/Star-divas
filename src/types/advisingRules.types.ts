export interface AdvisingRulesCourseRow {
  code: string;
  title: string;
  creditHours: number | null;
  reasons?: string[];
  selected?: boolean;
  kind?: "core" | "humanity";
  prerequisites?: string[];
  semester?: number | null;
  removalPending?: boolean;
}

export interface AdvisingRulesIssue {
  code: string;
  message: string;
}

export interface AdvisingRulesView {
  student: {
    studentId: string;
    fullName: string;
    major: string | null;
    gpa: number | null;
    currentSemester: number | null;
    completedHours: number;
    advisingReason: string | null;
  };
  term: { id: string; academicYear: string; season: string } | null;
  terms: Array<{ id: string; academicYear: string; season: string }>;
  allowance: {
    standardHours: number | null;
    hours: number | null;
    probation: boolean;
    canIncrease: boolean;
    explanation: string;
  };
  schedule: {
    id: string | null;
    status: string | null;
    workflowStatus: string;
    hasBachelorProject: boolean;
    bachelorProjectSeason: "Winter" | "Spring" | null;
    mandatoryHours: number;
    remainingHours: number | null;
    hoursBlocked: boolean;
  };
  bachelorEligibility: {
    eligible: boolean;
    englishComplete: boolean;
    explanation: string;
  };
  mandatoryCourses: AdvisingRulesCourseRow[];
  companionCourses: AdvisingRulesCourseRow[];
  companionChoices: AdvisingRulesCourseRow[];
  eligibleCourses: AdvisingRulesCourseRow[];
  validation: { isValid: boolean; issues: AdvisingRulesIssue[] };
  canEdit: boolean;
  canRequestRemoval: boolean;
  actorRole: string;
}

export interface RemovalRequestRow {
  id: string;
  studentId: string;
  studentName: string;
  courseCode: string;
  courseTitle: string;
  advisorId: string;
  advisorName: string;
  advisorEmail: string;
  reason: string;
  explanation: string;
  status: string;
  coordinatorNote: string | null;
  submittedAt: string;
  resolvedAt: string | null;
  termLabel: string;
}
