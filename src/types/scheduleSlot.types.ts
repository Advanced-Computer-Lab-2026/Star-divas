/**
 * File overview: Defines data transfer types and domain interfaces for
 * advising student schedule slot assignments (Requirement 76).
 */

import type { SlotType, TimetableDay, ScheduleStatus } from "@/constants";

export interface AssignedSlotDTO {
  courseCode: string;
  slotId: string;
  type: SlotType;
  day: TimetableDay;
  startTime: string;
  endTime: string;
  room: string;
}

export interface AssignCourseSlotsInput {
  studentId: string;
  termId: string;
  courseCode: string;
  slotIds: string[];
}

export interface AssignCourseSlotsResult {
  scheduleId: string;
  studentId: string;
  termId: string;
  courseCode: string;
  assignedSlots: AssignedSlotDTO[];
  totalCreditHours: number;
  scheduleStatus: ScheduleStatus;
  version: number;
}

export interface ChangeAssignedSlotInput {
  studentId: string;
  termId: string;
  courseCode: string;
  oldSlotId: string;
  newSlotId: string;
}

export interface ChangeAssignedSlotResult {
  scheduleId: string;
  studentId: string;
  termId: string;
  courseCode: string;
  oldSlotId: string;
  newSlot: AssignedSlotDTO;
  assignedSlots: AssignedSlotDTO[];
  totalCreditHours: number;
  scheduleStatus: ScheduleStatus;
  version: number;
}

export interface RemoveAssignedSlotInput {
  studentId: string;
  termId: string;
  courseCode: string;
  slotId: string;
}

export interface RemoveAssignedSlotResult {
  scheduleId: string;
  studentId: string;
  termId: string;
  courseCode: string;
  removedSlotId: string;
  assignedSlots: AssignedSlotDTO[];
  totalCreditHours: number;
  scheduleStatus: ScheduleStatus;
  version: number;
}

export interface MarkReadyForReviewInput {
  studentId: string;
  termId: string;
}

export interface MarkReadyForReviewResult {
  scheduleId: string;
  studentId: string;
  termId: string;
  status: ScheduleStatus;
  version: number;
  totalCreditHours: number;
}


export interface ProcessScheduleInput {
  studentId: string;
  termId: string;
}

export interface ProcessScheduleResult {
  scheduleId: string;
  studentId: string;
  termId: string;
  status: ScheduleStatus;
  version: number;
  totalCreditHours: number;
}

export interface ReopenScheduleInput {
  studentId: string;
  termId: string;
  reason: string;
}

export interface ReopenScheduleResult {
  scheduleId: string;
  studentId: string;
  termId: string;
  status: ScheduleStatus;
  version: number;
  reopenReason: string;
  totalCreditHours: number;
}
