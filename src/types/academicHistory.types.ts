import type { Types } from "mongoose";
import type {
  AcademicStanding,
  Major,
  PreferenceKind,
  StoredCourseOfferingSeason,
  TimetableDay,
  TranscriptSeason,
  UserRole,
} from "@/constants";

/** Where a displayed GPA came from: calculated from recorded grades, or the stored record value. */
export type GpaBasis =
  | { source: "grades"; hours: number; courses: number }
  | { source: "record" };

export interface CompletedCourseAttempt {
  code: string;
  grade: string;
  academicYear: string;
  season: TranscriptSeason;
}

export interface AcademicRecord {
  completedHours: number;
  completed: CompletedCourseAttempt[];
  current: string[];
  remaining: string[];
  failed: string[];
  unattended: string[];
}

export type DayPreferenceKind = Extract<
  PreferenceKind,
  "preferDay" | "avoidDay" | "dayOff"
>;

export interface DayPreference {
  kind: DayPreferenceKind;
  value: TimetableDay;
  priority: number;
}

export interface TimeRangePreference {
  kind: "preferTimeRange" | "avoidTimeRange";
  value: {
    startTime: string;
    endTime: string;
  };
  priority: number;
}

export interface GroupPreference {
  kind: "preferGroup";
  value: {
    courseCode?: string;
    groupNumber: number;
  };
  priority: number;
}

export type RankedPreference =
  | DayPreference
  | TimeRangePreference
  | GroupPreference;

export interface SchedulingPreferences {
  term: Types.ObjectId | string | null;
  ranked: RankedPreference[];
  note: string;
  updatedAt: Date | null;
}

export interface AcademicUser {
  _id?: Types.ObjectId | string;
  fullName: string;
  email: string;
  role: UserRole;
  accountStatus: "active" | "inactive";
  studentId?: string;
  major?: Major;
  currentSemester?: number;
  academicStanding?: AcademicStanding;
  gpa?: number;
  assignedAdvisorId?: Types.ObjectId | string | null;
  academicRecord?: AcademicRecord;
  preferences?: SchedulingPreferences;
}

export interface CourseCatalogueRecord {
  _id?: Types.ObjectId | string;
  code: string;
  title: string;
  creditHours: number | null;
  prerequisites: string[];
  offeringSeasons: StoredCourseOfferingSeason[];
}

export interface EnrichedCourse {
  code: string;
  title: string;
  creditHours: number | null;
}

export interface RemainingCourse extends EnrichedCourse {
  prerequisites: string[];
  offeringSeasons: StoredCourseOfferingSeason[];
}

export interface CompletedCourse extends EnrichedCourse, CompletedCourseAttempt {}

export interface MandatoryCourseCandidate extends RemainingCourse {
  reasons: Array<"failed" | "unattended">;
}

export type CourseHistorySection = "current" | "completed" | "remaining";

export interface AcademicHistoryResponse {
  student: {
    studentId: string;
    fullName: string;
    major: Major;
    gpa: number;
    gpaBasis: GpaBasis;
    completedHours: number;
    currentSemester: number;
    advisor: { fullName: string; email: string } | null;
  };
  completed: CompletedCourse[];
  current: EnrichedCourse[];
  remaining: RemainingCourse[];
  mandatoryCandidates: MandatoryCourseCandidate[];
  counts: Record<CourseHistorySection, number>;
  pagination: {
    section: CourseHistorySection;
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
}

export type TranscriptSeasonGroups = Record<
  TranscriptSeason,
  CompletedCourse[]
>;

export interface TranscriptResponse {
  student: {
    studentId: string;
    fullName: string;
    major: Major;
    /** Cumulative GPA (GUC scale): calculated from grades when possible, else the stored value; null if neither. */
    gpa: number | null;
    gpaBasis: GpaBasis;
  };
  academicYear: string;
  attendedYears: string[];
  seasons: TranscriptSeasonGroups;
}

/** Every attended year, newest first (transcript "All years" view and PDF). */
export interface FullTranscriptResponse {
  student: TranscriptResponse["student"];
  attendedYears: string[];
  years: { academicYear: string; seasons: TranscriptSeasonGroups }[];
}

export interface PreferencesResponse {
  studentId: string;
  term: string | null;
  /** Human label of `term`, e.g. "Spring 2027/2028". */
  termLabel: string | null;
  ranked: RankedPreference[];
  note: string;
  updatedAt: string | null;
  advisingDeadline: string | null;
  deadlinePassed: boolean;
}
