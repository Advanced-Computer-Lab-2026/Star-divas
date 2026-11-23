import type { Types } from "mongoose";
import type { Major, SlotType, TermSeason, TimetableDay } from "@/constants";
import type { IBaseSlot, IOfferingSlot, IScheduleSlot } from "./slot.types";

export type { IBaseSlot, IOfferingSlot, IScheduleSlot };

/**
 * A scheduled group/slot within a course offering (alias of IOfferingSlot).
 */
export type ISlot = IOfferingSlot;

/**
 * Student cohorts eligible for this course offering.
 */
export interface IEligibleCohort {
  major: Major;
  semester: number;
}

/**
 * Course offering document structure matching docs/DATABASE.md.
 */
export interface ICourseOffering {
  _id?: string | Types.ObjectId;
  academicYear: string;
  term: Types.ObjectId | string;
  season: TermSeason;
  courseId: Types.ObjectId | string;
  courseCode: string;
  isPublished: boolean;
  instructors: string[];
  eligibleCohorts: IEligibleCohort[];
  slots: ISlot[];
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Input DTO for creating a new slot within an offering.
 */
export interface CreateSlotInput {
  slotId?: string;
  type: SlotType;
  groupNumber: number;
  day: TimetableDay;
  startTime: string;
  endTime: string;
  room: string;
  maxCapacity: number;
  assignedCount?: number;
  remainingCapacity?: number;
}

/**
 * Input DTO for creating a course offering (Requirement 22).
 */
export interface CreateCourseOfferingInput {
  academicYear: string;
  term: string;
  season: TermSeason;
  courseId: string;
  courseCode: string;
  isPublished?: boolean;
  instructors: string[];
  eligibleCohorts: IEligibleCohort[];
  slots: CreateSlotInput[];
}

/**
 * Input DTO for updating an individual slot (Requirement 25).
 */
export interface UpdateSlotInput {
  slotId?: string;
  type: SlotType;
  groupNumber: number;
  day: TimetableDay;
  startTime: string;
  endTime: string;
  room: string;
  maxCapacity: number;
  assignedCount?: number;
}

/**
 * Input DTO for updating a course offering or its slots (Requirements 25 & 27).
 */
export interface UpdateCourseOfferingInput {
  academicYear?: string;
  season?: TermSeason;
  courseCode?: string;
  isPublished?: boolean;
  instructors?: string[];
  eligibleCohorts?: IEligibleCohort[];
  slots?: UpdateSlotInput[];
}

/**
 * Summary view of a course offering when listing by term (Requirement 23).
 */
export interface CourseOfferingSummary {
  id: string;
  _id?: string;
  academicYear: string;
  term: string;
  season: TermSeason;
  courseId: string;
  courseCode: string;
  isPublished: boolean;
  instructors: string[];
  eligibleCohorts: IEligibleCohort[];
  slots?: ISlot[];
  totalSlots: number;
  totalCapacity: number;
  totalAssigned: number;
  createdAt?: string;
}

/**
 * Detailed view of a course offering including all its slots (Requirement 23).
 */
export interface CourseOfferingDetail extends ICourseOffering {
  id: string;
}

/**
 * Slot details with remaining capacity calculation and utilization (Requirement 75).
 */
export interface CourseSlotCapacityDetail extends ISlot {
  hasRemainingCapacity: boolean;
  isFull: boolean;
  utilizationPercent: number;
}

/**
 * Summary and categorized slot availability response (Requirement 75).
 */
export interface CourseSlotsCapacityResponse {
  offeringId: string;
  courseCode: string;
  courseTitle?: string;
  creditHours?: number;
  termId: string;
  academicYear: string;
  season: TermSeason;
  isPublished: boolean;
  instructors: string[];
  eligibleCohorts: IEligibleCohort[];
  summary: {
    totalSlots: number;
    totalMaxCapacity: number;
    totalAssignedCount: number;
    totalRemainingCapacity: number;
    lectureSlotCount: number;
    tutorialSlotCount: number;
    labSlotCount: number;
    availableSlotsCount: number;
    fullSlotsCount: number;
  };
  slots: CourseSlotCapacityDetail[];
  lectures: CourseSlotCapacityDetail[];
  tutorials: CourseSlotCapacityDetail[];
  labs: CourseSlotCapacityDetail[];
}

export interface DuplicateOfferingsInput {
  sourceTermId: string;
  targetTermId: string;
}

export interface OfferingDuplicationConflict {
  courseCode: string;
  otherCourseCode: string;
  kind: "room" | "instructor";
  day: TimetableDay;
  startTime: string;
  endTime: string;
  message: string;
}

export interface DuplicateOfferingsResult {
  sourceTermId: string;
  targetTermId: string;
  createdCourseCodes: string[];
  skippedCourseCodes: string[];
  conflicts: OfferingDuplicationConflict[];
}
