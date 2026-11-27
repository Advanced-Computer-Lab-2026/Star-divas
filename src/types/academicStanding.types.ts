import type { AcademicStanding, ProbationWarningEmailStatus, StandingRecordSeason, UserRole, AccountStatus } from "@/constants";

export interface StandingActor {
  userId: string;
  fullName: string;
  role: UserRole;
  accountStatus: AccountStatus;
  inAdvisingSystem?: boolean;
}

export interface StandingTermRef { id: string; academicYear: string; season: StandingRecordSeason }

export interface StandingStudent {
  userId: string;
  studentId: string;
  fullName: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  advisor: { fullName: string; email: string } | null;
}

export interface ProbationWarningDTO {
  previousTermLabel: string;
  notifiedAt: string;
  emailStatus: ProbationWarningEmailStatus;
  emailSentAt: string | null;
}

export interface StandingRecordDTO {
  id: string;
  termId: string;
  termLabel: string;
  standing: AcademicStanding;
  recordedByName: string;
  recordedAt: string;
  warning: ProbationWarningDTO | null;
}

export interface StandingOverview {
  records: StandingRecordDTO[];
  terms: (StandingTermRef & { label: string })[];
  canRecord: boolean;
}

export interface ProbationWarningEmailJob {
  recordId: string;
  studentEmail: string;
  studentName: string;
  previousTermLabel: string;
  termLabel: string;
  advisor: { fullName: string; email: string } | null;
}

export type WarningEmailResult =
  | { status: "sent"; messageId: string }
  | { status: "failed"; error: string }
  | { status: "notConfigured" };

export interface AcademicStandingRepositoryPort {
  findStudent(studentId: string): Promise<StandingStudent | null>;
  findTerm(termId: string): Promise<StandingTermRef | null>;
  listTerms(): Promise<StandingTermRef[]>;
  listRecords(studentId: string): Promise<StandingRecordDTO[]>;
  /** One transaction: upsert, flag new consecutive-probation warnings, publish in-app notices, refresh users.academicStanding. */
  saveStanding(input: { student: StandingStudent; term: StandingTermRef; standing: AcademicStanding; actor: StandingActor; now: Date }): Promise<void>;
  /** Warning records for this student whose email is not sent yet. */
  pendingWarningIds(studentId: string): Promise<string[]>;
  claimWarningEmail(recordId: string, now: Date): Promise<ProbationWarningEmailJob | null>;
  finishWarningEmail(recordId: string, result: WarningEmailResult, now: Date): Promise<void>;
}
