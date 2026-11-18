import type { AcademicRecord, CourseCatalogueRecord } from "./academicHistory.types";
import type { GraduationPlanStatus, RequestDecisionStatus, TermSeason, UserRole } from "@/constants";

export interface GraduationActor {
  userId: string;
  role: UserRole;
  accountStatus: "active" | "inactive";
  inAdvisingSystem?: boolean;
  studentId?: string;
}
export interface GraduationPerson extends GraduationActor { fullName: string; email: string }
export interface GraduationStudent {
  studentId: string; fullName: string; currentSemester: number; gpa: number;
  academicStanding?: string; academicRecord: AcademicRecord;
}
export interface GraduationTerm {
  id: string; academicYear: string; season: TermSeason;
  termStart: string; termEnd: string; advisingDeadline: string;
}
export interface PlannedTerm {
  term: string; academicYear: string; season: TermSeason; courses: string[]; termHours: number;
}
export interface GraduationReview {
  decision: "accepted" | "rejected"; note: string; by: string; at: string;
}
export interface GraduationPlan {
  id: string; studentId: string; advisorId: string; status: GraduationPlanStatus;
  horizonStartTerm: string; terms: PlannedTerm[]; exitExamRequestId: string | null;
  coordinatorNote: string | null; reviewedBy: string | null;
  submittedAt: string | null; reviewedAt: string | null;
  reviews: GraduationReview[]; version: number; createdAt: string; updatedAt: string;
  studentName?: string; advisorName?: string; advisorEmail?: string;
}
export interface ExitExamRequest {
  id: string; studentId: string; advisorId: string; term: string;
  academicYear: string; season: TermSeason; courseId: string; courseCode: string;
  reason: string; status: RequestDecisionStatus; coordinatorNote: string | null;
  resolvedBy: string | null; submittedAt: string; resolvedAt: string | null; version: number;
  studentName?: string; advisorName?: string; advisorEmail?: string;
}
export interface GraduationQuery {
  page: number; status?: GraduationPlanStatus | RequestDecisionStatus;
  advisorId?: string; advisorName?: string; studentId?: string; search?: string; fromDate?: string; toDate?: string;
}
export interface GraduationScope { advisorId?: string; studentId?: string; submittedOnly?: boolean; acceptedOnly?: boolean }
export interface GraduationPage<T> { entries: T[]; total: number; page: number; totalPages: number }
export interface ExitExamCandidate { studentId: string; fullName: string; email: string; major?: string; courseCode: string }
export interface GraduationInput { studentId: string; terms: { term: string; courses: string[] }[]; exitExamRequestId: string | null }
export interface GraduationUpdate extends Omit<GraduationInput, "studentId"> { version: number }
export interface GraduationContext {
  student: Omit<GraduationStudent, "academicRecord">;
  hasExistingPlan?: boolean;
  existingPlanId?: string | null;
  failedCourseCodes: string[];
  passedCourseCodes: string[];
  courses: (CourseCatalogueRecord & { availableTerms: string[] })[];
  terms: (GraduationTerm & { creditLimit: number; standardCreditLimit: number })[];
  exitExams: ExitExamRequest[]; issues: string[];
}
export interface GraduationSnapshot {
  student: GraduationStudent | null; terms: GraduationTerm[]; courses: CourseCatalogueRecord[];
  published: { term: string; courseCode: string }[];
  approvals: { term: string; requestedHours: number; courses: string[] }[];
  exits: ExitExamRequest[];
}
export interface GraduationStore {
  account(id: string): Promise<GraduationPerson | null>;
  snapshot(studentId: string): Promise<GraduationSnapshot>;
  plan(id: string): Promise<GraduationPlan | null>;
  planForStudent(studentId: string): Promise<GraduationPlan | null>;
  exit(id: string): Promise<ExitExamRequest | null>;
  plans(scope: GraduationScope, query: GraduationQuery): Promise<{ entries: GraduationPlan[]; total: number }>;
  exits(scope: GraduationScope, query: GraduationQuery): Promise<{ entries: ExitExamRequest[]; total: number }>;
  insertPlan(plan: Omit<GraduationPlan, "id" | "studentName" | "advisorName" | "advisorEmail">): Promise<GraduationPlan>;
  updatePlan(plan: GraduationPlan, expectedStatus: GraduationPlanStatus, expectedVersion: number): Promise<GraduationPlan | null>;
  deletePlan(id: string, advisorId: string, version: number): Promise<boolean>;
  insertExit(request: Omit<ExitExamRequest, "id" | "studentName" | "advisorName" | "advisorEmail">): Promise<ExitExamRequest>;
  updateExit(request: ExitExamRequest, version: number): Promise<ExitExamRequest | null>;
}
export interface GraduationRepository extends GraduationStore {
  planningTerms(): Promise<GraduationTerm[]>;
  exitCandidates(query: Pick<GraduationQuery, "page" | "search">, termId: string): Promise<{ entries: ExitExamCandidate[]; total: number }>;
  transaction<T>(work: (store: GraduationStore) => Promise<T>): Promise<T>;
}
