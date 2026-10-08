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
