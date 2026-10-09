/**
 * File overview: Contains pure helpers for ordering schedule slots, finding
 * days off, and handling the university date without database or UI concerns.
 */
import { TIMETABLE_DAYS } from "@/constants";
import type { IScheduleSlot } from "@/types/slot.types";

export function getDaysOff(slots: readonly IScheduleSlot[]) {
  const occupiedDays = new Set(slots.map((slot) => slot.day));
  return TIMETABLE_DAYS.filter((day) => !occupiedDays.has(day));
}

export function sortScheduleSlots<T extends IScheduleSlot>(slots: readonly T[]): T[] {
  return [...slots].sort((a, b) => TIMETABLE_DAYS.indexOf(a.day) - TIMETABLE_DAYS.indexOf(b.day)
    || a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime)
    || a.courseCode.localeCompare(b.courseCode) || a.slotId.localeCompare(b.slotId));
}

export function getUniversityDate(now: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

/** Requirement 34 compares unique course-code sets, independent of order. */
export function haveSameCourseCodeSet(
  leftCodes: readonly string[],
  rightCodes: readonly string[],
): boolean {
  const left = new Set(leftCodes);
  const right = new Set(rightCodes);
  return left.size === right.size && [...left].every((code) => right.has(code));
}

/** Role-page links for requirement 31 staff entry points. */
export function getAdvisingScheduleHref(studentId: string, termId?: string): string {
  const path = `/advising/students/${encodeURIComponent(studentId)}/schedule`;
  return termId ? `${path}?termId=${encodeURIComponent(termId)}` : path;
}

export function getStaffScheduleHref(studentId: string, termId?: string): string {
  const path = `/students/${encodeURIComponent(studentId)}/schedule`;
  return termId ? `${path}?term=${encodeURIComponent(termId)}` : path;
}

export function getAdminScheduleHref(studentId: string, termId?: string): string {
  const path = `/admin/students/${encodeURIComponent(studentId)}/schedule`;
  return termId ? `${path}?term=${encodeURIComponent(termId)}` : path;
}
