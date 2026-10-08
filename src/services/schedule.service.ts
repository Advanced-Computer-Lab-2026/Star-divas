/**
 * File overview: Applies Student Schedule access rules and combines repository
 * data into the weekly timetable, registered-course, and slot-detail response.
 */
import type {
  RegisteredCourse,
  EligibleSwapGroup,
  ScheduleQuery,
  ScheduleReadRepository,
  ScheduleViewer,
  WeeklySchedule,
} from "@/types/schedule.types";
import {
  getDaysOff,
  getUniversityDate,
  haveSameCourseCodeSet,
  sortScheduleSlots,
} from "@/utils/schedule.utils";

export class ScheduleAccessError extends Error {}
export class ScheduleUnavailableError extends Error {}
export class ScheduleTermError extends Error {}
export class ScheduleDataError extends Error {}

/** Requirements 31 through 34 and 49 reader: never changes schedules or capacities. */
export class ScheduleService {
  constructor(private readonly repository: ScheduleReadRepository) {}

  async getWeeklySchedule(viewer: ScheduleViewer, query: ScheduleQuery, now = new Date()): Promise<WeeklySchedule> {
    if (viewer.accountStatus !== "active" || (viewer.role === "advisor" && viewer.inAdvisingSystem !== true)) {
      throw new ScheduleAccessError("You do not have access to this schedule.");
    }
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
      ? this.repository.findTerm(query.term).then((term) => ({ term, isAmbiguous: false }))
      : this.repository.findCurrentTerms(getUniversityDate(now)).then((terms) => ({
        term: terms[0] ?? null,
        isAmbiguous: terms.length > 1,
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

    if (termResolution.isAmbiguous) {
      throw new ScheduleTermError("More than one term is current. Open a schedule for a specific term.");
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
      // The schedule writer (req 79/80) certifies ALL academic/slot rules.
      // A draft/reopened record stays hidden even when an old valid flag remains.
      const reviewReady = student.role === "advisingStudent"
        && schedule.status === "readyForStudentReview"
        && schedule.validationStatus.isValid === true
        && schedule.validationStatus.issues.length === 0
        && schedule.assignedSlots.length > 0;
      if (!processed && !reviewReady) {
        throw new ScheduleUnavailableError("Your schedule is not available for viewing yet.");
      }
    }

    const orderedSlots = sortScheduleSlots(schedule.assignedSlots);
    const courseCodes = [...new Set(orderedSlots.map((slot) => slot.courseCode))]
      .sort((left, right) => left.localeCompare(right));
    const loadsSwapGroups = isStudent && student.role === "normalStudent";
    if (loadsSwapGroups && (schedule.status !== "processed" || schedule.studyGroup === null)) {
      throw new ScheduleDataError(
        "A processed standard-group schedule is required to preview destination groups.",
      );
    }
    const [courses, templates] = await Promise.all([
      this.repository.findCourses(courseCodes),
      loadsSwapGroups
        ? this.repository.findPublishedTemplates(term.id)
        : Promise.resolve([]),
    ]);
    let registeredCourses: RegisteredCourse[] | undefined;
    let totalRegisteredCreditHours: number | undefined;
    let eligibleSwapGroups: EligibleSwapGroup[] | undefined;

    if (isStudent) {
      registeredCourses = courseCodes.map((courseCode) => {
        const course = courses.get(courseCode);
        if (!course || !course.title.trim() || course.creditHours === null
          || !Number.isFinite(course.creditHours) || course.creditHours <= 0) {
          throw new ScheduleDataError(
            `Credit-hour information is incomplete for ${courseCode}. Contact the scheduling team.`,
          );
        }
        return {
          courseCode,
          courseName: course.title,
          creditHours: course.creditHours,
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
      totalRegisteredCreditHours = registeredCourses.reduce(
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
          const slots = sortScheduleSlots(template.slots).map((slot) => ({
            ...slot,
            courseName: courses.get(slot.courseCode)?.title || "Course name unavailable",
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

    return {
      id: schedule.id, student, term, studyGroup: schedule.studyGroup,
      status: schedule.status, version: schedule.version, isStaffView: !isStudent,
      slots: orderedSlots.map((slot) => ({
        ...slot, courseName: courses.get(slot.courseCode)?.title || "Course name unavailable",
      })),
      daysOff: getDaysOff(schedule.assignedSlots),
      registeredCourses,
      totalRegisteredCreditHours,
      eligibleSwapGroups,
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
