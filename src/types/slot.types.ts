// src/types/slot.types.ts
import type { SlotType, TimetableDay } from "@/constants";

/**
 * Base interface for all timetable slots across the system.
 * Shared by course offerings, schedule templates, and student schedules.
 */
export interface IBaseSlot {
  slotId: string;
  type: SlotType;
  day: TimetableDay;
  startTime: string; // 24-hour format HH:mm
  endTime: string;   // 24-hour format HH:mm
  room: string;
}

/**
 * Slot representation inside `course_offerings.slots`.
 * Tracks group assignment and seat capacities for that specific course offering.
 */
export interface IOfferingSlot extends IBaseSlot {
  groupNumber: number;
  maxCapacity: number;
  assignedCount: number;
  remainingCapacity: number;
}

/**
 * Denormalized slot snapshot inside `schedule_templates.slots` and `schedules.assignedSlots`.
 * Contains timetable slots from multiple different courses for fast timetable rendering.
 */
export interface IScheduleSlot extends IBaseSlot {
  courseCode: string;
  extraHoursRequestId?: string | null;
}
