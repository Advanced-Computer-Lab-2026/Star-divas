import type { AccountStatus, ScheduleStatus, TermSeason, TimetableDay, UserRole } from "@/constants";
import type { IScheduleSlot } from "@/types/slot.types";

/** Trusted, server-resolved identity. Never construct this from query parameters. */
export interface ScheduleViewer {
  userId: string;
  role: UserRole;
  accountStatus: AccountStatus;
  studentId?: string;
  inAdvisingSystem?: boolean;
}

export interface ScheduleStudent {
  studentId: string;
  fullName: string;
  role: "normalStudent" | "advisingStudent";
}

export interface ScheduleTerm {
  id: string;
  academicYear: string;
  season: TermSeason;
}

/** Persistence read contract; IDs are serialized at the repository boundary. */
export interface ScheduleRecord {
  id: string;
  studentId: string;
  term: string;
  academicYear: string;
  season?: TermSeason;
  studentType: "normalStudent" | "advisingStudent";
  studyGroup: number | null;
  status: ScheduleStatus;
  version: number;
  validationStatus: { isValid: boolean; issues: unknown[] };
  assignedSlots: IScheduleSlot[];
}

export interface WeeklyScheduleSlot extends IScheduleSlot {
  courseName: string;
}

export interface WeeklySchedule {
  id: string;
  student: ScheduleStudent;
  term: ScheduleTerm;
  studyGroup: number | null;
  status: ScheduleStatus;
  version: number;
  slots: WeeklyScheduleSlot[];
  daysOff: TimetableDay[];
  isStaffView: boolean;
}

export interface ScheduleQuery {
  studentId?: string;
  term?: string;
}

/** Allows service tests without MongoDB, and shared-model integration later. */
export interface ScheduleReadRepository {
  findStudent(studentId: string): Promise<ScheduleStudent | null>;
  findTerm(termId: string): Promise<ScheduleTerm | null>;
  findCurrentTerms(universityDate: string): Promise<ScheduleTerm[]>;
  findSchedule(studentId: string, termId: string): Promise<ScheduleRecord | null>;
  findCourseNames(courseCodes: string[]): Promise<Map<string, string>>;
}
