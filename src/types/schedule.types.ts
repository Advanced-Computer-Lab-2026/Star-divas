/**
 * File overview: Defines the shared Student Schedule data contracts used by the
 * database, service, API, and UI layers for requirements 31 through 34 and 49.
 */
import type {
  AccountStatus,
  Faculty,
  Major,
  ScheduleStatus,
  TermSeason,
  TimetableDay,
  UserRole,
} from "@/constants";
import type { IScheduleSlot } from "@/types/slot.types";
import type { SelectedCourse } from "@/utils/selectedCourses";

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
  swapDeadline?: string;
  advisingDeadline?: string;
}

/** Minimal catalogue projection used by the schedule reader. */
export interface ScheduleCourse {
  code: string;
  title: string;
  creditHours: number | null;
}

/** Published offering slots used to verify persisted schedule/template snapshots. */
export interface ScheduleOfferingRecord {
  courseCode: string;
  slots: IScheduleSlot[];
}

/** One assigned meeting shown after a student selects a registered course. */
export type RegisteredCourseSlot = Omit<IScheduleSlot, "courseCode">;

/** Student-facing registered-course row and assigned meetings for requirements 32–33. */
export interface RegisteredCourse {
  courseCode: string;
  courseName: string;
  creditHours: number;
  assignedSlots: RegisteredCourseSlot[];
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
  totalCreditHours: number;
  validationStatus: { isValid: boolean; issues: unknown[] };
  selectedCourses?: SelectedCourse[];
  assignedSlots: IScheduleSlot[];
}

export interface WeeklyScheduleSlot extends IScheduleSlot {
  courseName: string;
}

/** Published standard-group template read from MongoDB for requirement 34. */
export interface ScheduleTemplateRecord {
  id: string;
  academicYear: string;
  term: string;
  season?: TermSeason;
  faculty: Faculty;
  major: Major;
  semester: number;
  studyGroup: number;
  isPublished: boolean;
  slots: IScheduleSlot[];
}

/** Browser-safe complete destination schedule for a whole-schedule swap preview. */
export interface EligibleSwapGroup {
  templateId: string;
  studyGroup: number;
  major: Major;
  semester: number;
  slots: WeeklyScheduleSlot[];
  daysOff: TimetableDay[];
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
  /** Server-derived UI capability; every mutation independently authorizes its actor. */
  canEditSchedule?: boolean;
  registeredCourses?: RegisteredCourse[];
  totalRegisteredCreditHours?: number;
  eligibleSwapGroups?: EligibleSwapGroup[];
  requestWindow?: { deadline: string | null; isOpen: boolean };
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
  findCourses(courseCodes: string[]): Promise<Map<string, ScheduleCourse>>;
  findPublishedOfferings(termId: string, courseCodes: string[]): Promise<ScheduleOfferingRecord[]>;
  findPublishedTemplates(termId: string): Promise<ScheduleTemplateRecord[]>;
}

export interface AssignStudentGroupInput {
  studentId: string;
  termId: string;
  studyGroup: number;
  templateId?: string;
}

export interface AssignStudentGroupResult {
  studentId: string;
  termId: string;
  studyGroup: number;
  scheduleId: string;
  totalCreditHours: number;
  assignedSlotsCount: number;
}
