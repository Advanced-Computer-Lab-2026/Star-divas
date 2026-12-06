/**
 * File overview: Shared TypeScript data contracts for Sprint 3 Feature #1
 * (Smart Auto-Schedule Generator) across solver, repository, service, API, and UI.
 */
import type {
  PreferenceKind,
  ScheduleStatus,
  SlotType,
  TimetableDay,
} from "@/constants";
import type { WeeklyScheduleSlot } from "@/types/schedule.types";

export interface AutoGenerateRequest {
  termId: string;
  fillRemainingHours?: boolean;
  maxCandidates?: number;
}

export type PreferenceEvaluationStatus =
  | "satisfied"
  | "unsatisfied"
  | "notApplicable";

export interface PreferenceEvaluationItem {
  priority: number;
  kind: PreferenceKind;
  label: string;
  status: PreferenceEvaluationStatus;
  weight: number;
  earnedWeight: number;
  detail: string;
}

export interface AutoScheduleCandidateSlot extends WeeklyScheduleSlot {
  groupNumber: number;
}

export interface AutoScheduleCandidate {
  candidateId: string;
  rank: number;
  preferenceMatchPercent: number | null;
  satisfiedCount: number;
  applicableCount: number;
  totalCreditHours: number;
  courseCodes: string[];
  daysOnCampus: TimetableDay[];
  daysOff: TimetableDay[];
  slots: AutoScheduleCandidateSlot[];
  preferenceBreakdown: PreferenceEvaluationItem[];
}

export interface AutoGenerateResponse {
  studentId: string;
  termId: string;
  maxAllowedHours: number;
  hasPreferences: boolean;
  existingAssignedSlotsCount: number;
  warnings: string[];
  candidates: AutoScheduleCandidate[];
}

export interface AutoApplySlotInput {
  courseCode: string;
  slotId: string;
}

export interface AutoApplyRequest {
  termId: string;
  courseCodes: string[];
  assignedSlots: AutoApplySlotInput[];
  candidateRank?: number;
  preferenceMatchPercent?: number | null;
  satisfiedCount?: number;
  applicableCount?: number;
}

export interface AutoScheduleSummaryDTO {
  appliedAt: string;
  appliedBy: string;
  candidateRank: number;
  preferenceMatchPercent: number | null;
  satisfiedCount: number;
  applicableCount: number;
}

export interface AutoApplyResponse {
  scheduleId: string;
  version: number;
  status: ScheduleStatus;
  totalCreditHours: number;
  selectedCourses: string[];
  assignedSlotsCount: number;
  autoScheduleSummary: AutoScheduleSummaryDTO;
}

/** Normalized offering slot consumed by the pure constraint solver. */
export interface SolverOfferingSlot {
  slotId: string;
  type: SlotType;
  groupNumber: number;
  day: TimetableDay;
  startTime: string;
  endTime: string;
  room: string;
  remainingCapacity: number;
}

/** Normalized course input consumed by the pure constraint solver. */
export interface SolverCourseInput {
  courseCode: string;
  courseName: string;
  creditHours: number;
  isMandatory: boolean;
  isAlreadySelected: boolean;
  earliestPlacementSemester: number;
  slots: SolverOfferingSlot[];
}
