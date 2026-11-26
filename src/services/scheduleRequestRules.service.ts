import { ScheduleRequestError } from "./scheduleRequest.errors";
import { getUniversityDate, haveSameCourseCodeSet } from "@/utils/schedule.utils";
import { selectedCourseCodes } from "@/utils/selectedCourses";
import type { IScheduleSlot } from "@/types/slot.types";
import type { ScheduleRecord } from "@/types/schedule.types";
import type { RequestActor, RequestOffering, RequestPerson, RequestTerm, ScheduleRequestStore } from "@/types/scheduleRequest.types";

export function requireValue<T>(value: T | null | undefined, message: string): T {
  if (value === null || value === undefined) throw new ScheduleRequestError(message, 404);
  return value;
}
export async function requestPerson(store: ScheduleRequestStore, actor: RequestActor, roles: string[]) {
  const person = await store.person(actor.userId);
  if (!person || actor.accountStatus !== "active" || person.accountStatus !== "active"
    || person.role !== actor.role || !roles.includes(person.role)
    || (["normalStudent", "advisingStudent"].includes(person.role) && !person.studentId)
    || (person.role === "advisor" && person.inAdvisingSystem !== true)) {
    throw new ScheduleRequestError("You do not have access to these requests.", 403);
  }
  return person;
}
export function deadlineOpen(term: RequestTerm, kind: "swapDeadline" | "advisingDeadline", now: Date) {
  const date = term[kind]?.slice(0, 10);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ScheduleRequestError("The term deadline is not configured correctly.");
  return getUniversityDate(now) <= date;
}
export function requireDeadline(term: RequestTerm, kind: "swapDeadline" | "advisingDeadline", now: Date) {
  if (!deadlineOpen(term, kind, now)) throw new ScheduleRequestError("The deadline for this action has passed.");
}
export function clashes(slot: IScheduleSlot, others: IScheduleSlot[]) {
  return others.filter(other => slot.day === other.day && slot.startTime < other.endTime && other.startTime < slot.endTime);
}
export function courseCodes(schedule: ScheduleRecord) { return [...new Set(schedule.assignedSlots.map(slot => slot.courseCode))].sort(); }
export function snapshotMatches(left: IScheduleSlot, right: IScheduleSlot) {
  return ["slotId", "type", "day", "startTime", "endTime", "room"].every(key =>
    left[key as keyof IScheduleSlot] === right[key as keyof IScheduleSlot]);
}
export async function completeSchedule(store: ScheduleRequestStore, student: RequestPerson, term: RequestTerm,
  status: "processed" | "readyForStudentReview"): Promise<{ schedule: ScheduleRecord; offerings: RequestOffering[] }> {
  const schedule = requireValue(await store.schedule(requireValue(student.studentId, "Student ID is missing."), term.id), "No schedule is available.");
  if (schedule.studentType !== student.role || schedule.studentId !== student.studentId || schedule.term !== term.id
    || schedule.academicYear !== term.academicYear || (schedule.season && schedule.season !== term.season)
    || schedule.status !== status || !schedule.assignedSlots.length
    || (status === "readyForStudentReview" && (!schedule.validationStatus.isValid || schedule.validationStatus.issues.length))) {
    throw new ScheduleRequestError("A complete, valid schedule in the required state is needed.");
  }
  const codes = courseCodes(schedule);
  if (selectedCourseCodes(schedule.selectedCourses).some(code => !codes.includes(code))) {
    throw new ScheduleRequestError("A selected course is missing its required meeting slots.");
  }
  const offerings = await store.offerings(term.id, codes);
  const courses = await store.courses(codes);
  if (courses.length !== codes.length || courses.some(course => !course.creditHours || !Number.isFinite(course.creditHours))
    || courses.reduce((total, course) => total + (course.creditHours ?? 0), 0) !== schedule.totalCreditHours) {
    throw new ScheduleRequestError("The registered course credits are inconsistent.");
  }
  validateSlots(schedule.assignedSlots, offerings, term);
  for (const assigned of schedule.assignedSlots) {
    const slot = offerings.find(offering => offering.courseCode === assigned.courseCode)!.slots.find(slot => slot.slotId === assigned.slotId)!;
    if (slot.assignedCount < 1) throw new ScheduleRequestError("An assigned meeting has no recorded seat reservation.");
  }
  return { schedule, offerings };
}
export function validateSlots(slots: IScheduleSlot[], offerings: RequestOffering[], term: RequestTerm) {
  if (!slots.length || new Set(slots.map(slot => `${slot.courseCode}:${slot.slotId}`)).size !== slots.length) {
    throw new ScheduleRequestError("The schedule contains missing or duplicate meetings.");
  }
  for (const code of new Set(slots.map(slot => slot.courseCode))) {
    const matching = offerings.filter(offering => offering.courseCode === code);
    if (matching.length !== 1) throw new ScheduleRequestError("A unique published offering is required for every course.");
    const offering = matching[0];
    if (!offering.isPublished || offering.term !== term.id || offering.academicYear !== term.academicYear || offering.season !== term.season) {
      throw new ScheduleRequestError("The published offering does not match this term.");
    }
    const assigned = slots.filter(slot => slot.courseCode === code);
    for (const slot of assigned) {
      const canonical = offering.slots.filter(candidate => candidate.slotId === slot.slotId);
      if (canonical.length !== 1 || !snapshotMatches(slot, { ...canonical[0], courseCode: code })
        || slot.startTime >= slot.endTime) throw new ScheduleRequestError("A meeting no longer matches its published offering.");
      const capacity = canonical[0];
      if (![capacity.maxCapacity, capacity.assignedCount, capacity.remainingCapacity].every(Number.isInteger)
        || capacity.maxCapacity < 1 || capacity.assignedCount < 0 || capacity.assignedCount > capacity.maxCapacity
        || capacity.remainingCapacity !== capacity.maxCapacity - capacity.assignedCount) {
        throw new ScheduleRequestError("The slot capacity data is inconsistent.");
      }
    }
    if (!haveSameCourseCodeSet(assigned.map(slot => slot.type), offering.slots.map(slot => slot.type))) {
      throw new ScheduleRequestError("A required lecture, tutorial or lab is missing.");
    }
  }
  for (let index = 0; index < slots.length; index++) {
    if (clashes(slots[index], slots.slice(index + 1)).length) throw new ScheduleRequestError("The schedule contains overlapping meetings.");
  }
}
