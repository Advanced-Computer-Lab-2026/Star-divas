import { selectedCourseCodes } from "@/utils/selectedCourses";
/**
 * File overview: Applies Student Schedule access rules and combines repository
 * data into the weekly timetable, registered-course, and slot-detail response.
 */
import type {
  RegisteredCourse,
  EligibleSwapGroup,
  ScheduleQuery,
  ScheduleReadRepository,
  ScheduleOfferingRecord,
  ScheduleTerm,
  ScheduleViewer,
  WeeklySchedule,
} from "@/types/schedule.types";
import type { IScheduleSlot } from "@/types/slot.types";
import {
  getDaysOff,
  getUniversityDate,
  haveSameCourseCodeSet,
  sortScheduleSlots,
} from "@/utils/schedule.utils";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";

export class ScheduleAccessError extends Error {}
export class ScheduleUnavailableError extends Error {}
export class ScheduleTermError extends Error {
  constructor(message: string, readonly terms: ScheduleTerm[] = []) {
    super(message);
    this.name = "ScheduleTermError";
  }
}
export class ScheduleDataError extends Error {}

function slotSnapshotMatches(left: IScheduleSlot, right: IScheduleSlot): boolean {
  return left.courseCode === right.courseCode
    && left.slotId === right.slotId
    && left.type.toLowerCase() === right.type.toLowerCase()
    && left.day === right.day
    && left.startTime === right.startTime
    && left.endTime === right.endTime
    && left.room === right.room;
}

function getSlotIntegrityIssue(
  slots: IScheduleSlot[],
  offeringRecords: ScheduleOfferingRecord[],
  requireCompleteComponents: boolean,
): string | null {
  const offerings = new Map<string, ScheduleOfferingRecord>();
  for (const offering of offeringRecords) {
    if (offerings.has(offering.courseCode)) {
      return `More than one published offering exists for ${offering.courseCode}.`;
    }
    offerings.set(offering.courseCode, offering);
  }

  const assignedByCourse = new Map<string, IScheduleSlot[]>();
  for (const slot of slots) {
    const offering = offerings.get(slot.courseCode);
    if (!offering) return `No published offering exists for ${slot.courseCode}.`;
    const canonicalSlot = offering.slots.find((candidate) => candidate.slotId === slot.slotId);
    if (!canonicalSlot || !slotSnapshotMatches(slot, canonicalSlot)) {
      return `Assigned slot ${slot.slotId} no longer matches the published offering.`;
    }
    assignedByCourse.set(slot.courseCode, [...(assignedByCourse.get(slot.courseCode) ?? []), slot]);
  }

  if (requireCompleteComponents) {
    for (const [courseCode, assigned] of assignedByCourse) {
      const offering = offerings.get(courseCode);
      if (!offering) continue;
      const requiredTypes = new Set(offering.slots.map((slot) => slot.type.toLowerCase()));
      const assignedTypes = new Set(assigned.map((slot) => slot.type.toLowerCase()));
      for (const type of requiredTypes) {
        if (!assignedTypes.has(type)) {
          return `${courseCode} is missing its required ${type} slot.`;
        }
      }
    }
  }
  return null;
}

/** Requirements 31 through 34 and 49 reader: never changes schedules or capacities. */
export class ScheduleService {
  constructor(private readonly repository: ScheduleReadRepository) {}

  async getWeeklySchedule(viewer: ScheduleViewer, query: ScheduleQuery, now = new Date()): Promise<WeeklySchedule> {
    if (viewer.accountStatus !== "active") {
      throw new ScheduleAccessError("You do not have access to this schedule.");
    }
    if (isRemovedAdvisor(viewer)) throw new ScheduleAccessError(REMOVED_ADVISOR_MESSAGE);
    const isStudent = viewer.role === "normalStudent" || viewer.role === "advisingStudent";
    const studentId = query.studentId ?? (isStudent ? viewer.studentId : undefined);
    if (!studentId || (isStudent && studentId !== viewer.studentId)) {
      throw new ScheduleAccessError("You do not have access to this schedule.");
    }
    if (!isStudent && !["advisor", "coordinator", "administrator"].includes(viewer.role)) {
      throw new ScheduleAccessError("You do not have access to this schedule.");
    }

    const studentPromise = this.repository.findStudent(studentId);
    const termResolutionPromise = query.term
      ? this.repository.findTerm(query.term).then((term) => ({ term, currentTerms: [] as ScheduleTerm[] }))
      : this.repository.findCurrentTerms(getUniversityDate(now)).then((terms) => ({
        term: terms[0] ?? null,
        currentTerms: terms,
      }));
    const [student, termResolution] = await Promise.all([
      studentPromise,
      termResolutionPromise,
    ]);
    if (!student) throw new ScheduleUnavailableError("No schedule is available to view.");
    if ((isStudent && student.role !== viewer.role)
      || ((viewer.role === "advisor" || viewer.role === "coordinator") && student.role !== "advisingStudent")) {
      throw new ScheduleAccessError("You do not have access to this schedule.");
    }

    if (termResolution.currentTerms.length > 1) {
      throw new ScheduleTermError(
        "More than one academic term is currently active. Choose the term you want to view.",
        termResolution.currentTerms,
      );
    }
    const term = termResolution.term;
    if (!term) throw new ScheduleUnavailableError("No current academic term is available.");
    const schedule = await this.repository.findSchedule(studentId, term.id);
    if (!schedule || schedule.studentType !== student.role || schedule.term !== term.id
      || schedule.studentId !== studentId || schedule.academicYear !== term.academicYear
      || (schedule.season && schedule.season !== term.season)) {
      throw new ScheduleUnavailableError("No schedule is available to view.");
    }

    if (isStudent) {
      const processed = schedule.status === "processed";
      // A draft/reopened record stays hidden even when an old valid flag remains.
      // Published-offering completeness is independently checked below so a
      // stale flag cannot expose a partial review-ready schedule.
      const reviewReady = student.role === "advisingStudent"
        && schedule.status === "readyForStudentReview"
        && schedule.validationStatus.isValid === true
        && schedule.validationStatus.issues.length === 0;
      if (!processed && !reviewReady) {
        throw new ScheduleUnavailableError("Your schedule is not available for viewing yet.");
      }
    }

    const orderedSlots = sortScheduleSlots(schedule.assignedSlots);
    const courseCodes = [...new Set([
      ...selectedCourseCodes(schedule.selectedCourses),
      ...orderedSlots.map((slot) => slot.courseCode),
    ])]
      .sort((left, right) => left.localeCompare(right));
    const loadsSwapGroups = isStudent && student.role === "normalStudent";
    if (loadsSwapGroups && (schedule.status !== "processed" || schedule.studyGroup === null)) {
      throw new ScheduleDataError(
        "A processed standard-group schedule is required to preview destination groups.",
      );
    }
    const [courses, offerings, templates] = await Promise.all([
      this.repository.findCourses(courseCodes),
      this.repository.findPublishedOfferings(term.id, courseCodes),
      loadsSwapGroups
        ? this.repository.findPublishedTemplates(term.id)
        : Promise.resolve([]),
    ]);
    let registeredCourses: RegisteredCourse[] | undefined;
    let totalRegisteredCreditHours: number | undefined;
    let eligibleSwapGroups: EligibleSwapGroup[] | undefined;

    for (const courseCode of courseCodes) {
      const course = courses.get(courseCode);
      if (!course || !course.title.trim() || course.creditHours === null
        || !Number.isFinite(course.creditHours) || course.creditHours <= 0) {
        throw new ScheduleDataError(
          `Catalogue information is incomplete for ${courseCode}. Contact the scheduling team.`,
        );
      }
    }

    const requiresCompleteComponents = schedule.status === "processed"
      || schedule.status === "readyForStudentReview";
    const slotIntegrityIssue = courseCodes.length === 0 && requiresCompleteComponents
      ? "The completed schedule has no assigned course slots."
      : requiresCompleteComponents && courseCodes.some(
          (code) => !orderedSlots.some((slot) => slot.courseCode === code),
        )
        ? "A selected course is missing its required meeting slots."
        : getSlotIntegrityIssue(orderedSlots, offerings, requiresCompleteComponents);
    if (slotIntegrityIssue) {
      if (isStudent && schedule.status === "readyForStudentReview") {
        throw new ScheduleUnavailableError("Your schedule is not available for viewing yet.");
      }
      throw new ScheduleDataError(`${slotIntegrityIssue} Contact the scheduling team.`);
    }

    if (isStudent) {
      const studentCourses: RegisteredCourse[] = courseCodes.map((courseCode) => {
        const course = courses.get(courseCode)!;
        return {
          courseCode,
          courseName: course.title,
          creditHours: course.creditHours!,
          // Requirement 33 uses the persisted schedule snapshot. Keeping this
          // assembly in the service prevents the browser from inventing links
          // between catalogue courses and assigned meetings.
          assignedSlots: orderedSlots
            .filter((slot) => slot.courseCode === courseCode)
            .map((slot) => ({
              slotId: slot.slotId,
              type: slot.type,
              day: slot.day,
              startTime: slot.startTime,
              endTime: slot.endTime,
              room: slot.room,
            })),
        };
      });
      registeredCourses = studentCourses;
      totalRegisteredCreditHours = studentCourses.reduce(
        (total, course) => total + course.creditHours,
        0,
      );
      if (schedule.totalCreditHours !== totalRegisteredCreditHours) {
        throw new ScheduleDataError(
          "The registered credit-hour total is inconsistent. Contact the scheduling team.",
        );
      }

      if (student.role === "normalStudent") {
        const eligibleTemplates = templates.filter((template) => {
          if (template.term !== term.id || template.academicYear !== term.academicYear
            || (template.season && template.season !== term.season)) {
            throw new ScheduleDataError(
              "A published schedule template is inconsistent with the selected term.",
            );
          }
          if (!template.isPublished || template.studyGroup === schedule.studyGroup) return false;
          return haveSameCourseCodeSet(
            courseCodes,
            template.slots.map((slot) => slot.courseCode),
          );
        });

        const seenGroups = new Set<number>();
        eligibleSwapGroups = eligibleTemplates.map((template) => {
          if (seenGroups.has(template.studyGroup)) {
            throw new ScheduleDataError(
              `Destination group ${template.studyGroup} is ambiguous for the selected term.`,
            );
          }
          seenGroups.add(template.studyGroup);
          const templateIntegrityIssue = getSlotIntegrityIssue(template.slots, offerings, true);
          if (templateIntegrityIssue) {
            throw new ScheduleDataError(
              `Destination group ${template.studyGroup} is inconsistent: ${templateIntegrityIssue}`,
            );
          }
          const slots = sortScheduleSlots(template.slots).map((slot) => ({
            ...slot,
            courseName: courses.get(slot.courseCode)!.title,
          }));
          return {
            templateId: template.id,
            studyGroup: template.studyGroup,
            major: template.major,
            semester: template.semester,
            slots,
            daysOff: getDaysOff(template.slots),
          };
        });
      }
    }

    const requestDeadline = student.role === "normalStudent" ? term.swapDeadline : term.advisingDeadline;
    return {
      id: schedule.id, student, term, studyGroup: schedule.studyGroup,
      status: schedule.status, version: schedule.version, isStaffView: !isStudent,
      canEditSchedule: student.role === "advisingStudent" && (viewer.role === "advisor" || viewer.role === "coordinator"),
      slots: orderedSlots.map((slot) => ({
        ...slot, courseName: courses.get(slot.courseCode)!.title,
      })),
      daysOff: getDaysOff(schedule.assignedSlots),
      registeredCourses,
      totalRegisteredCreditHours,
      eligibleSwapGroups,
      requestWindow: isStudent ? { deadline: requestDeadline ?? null,
        isOpen: !!requestDeadline && getUniversityDate(now) <= requestDeadline.slice(0, 10) } : undefined,
    };
  }

  /** Requirement 49: return only the signed-in student's final processed schedule. */
  async getProcessedScheduleForDownload(
    viewer: ScheduleViewer,
    query: ScheduleQuery,
    now = new Date(),
  ): Promise<WeeklySchedule> {
    if (viewer.role !== "normalStudent" && viewer.role !== "advisingStudent") {
      throw new ScheduleAccessError("Only students can download their own schedule.");
    }

    const schedule = await this.getWeeklySchedule(viewer, query, now);
    if (schedule.status !== "processed") {
      throw new ScheduleUnavailableError(
        "Only a processed schedule can be downloaded.",
      );
    }
    return schedule;
  }
}
