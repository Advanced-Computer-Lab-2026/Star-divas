import type { ScheduleQuery, ScheduleReadRepository, ScheduleViewer, WeeklySchedule } from "@/types/schedule.types";
import { getDaysOff, getUniversityDate, sortScheduleSlots } from "@/utils/schedule.utils";

export class ScheduleAccessError extends Error {}
export class ScheduleUnavailableError extends Error {}
export class ScheduleTermError extends Error {}

/** Requirement 31 only: reads never assign slots or change workflow/capacity. */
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

    const student = await this.repository.findStudent(studentId);
    if (!student) throw new ScheduleUnavailableError("No schedule is available to view.");
    if ((isStudent && student.role !== viewer.role)
      || ((viewer.role === "advisor" || viewer.role === "coordinator") && student.role !== "advisingStudent")) {
      throw new ScheduleAccessError("You do not have access to this schedule.");
    }

    let term;
    if (query.term) {
      term = await this.repository.findTerm(query.term);
    } else {
      const terms = await this.repository.findCurrentTerms(getUniversityDate(now));
      if (terms.length > 1) throw new ScheduleTermError("More than one term is current. Open a schedule for a specific term.");
      term = terms[0];
    }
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

    const courseCodes = [...new Set(schedule.assignedSlots.map((slot) => slot.courseCode))];
    const names = await this.repository.findCourseNames(courseCodes);
    return {
      id: schedule.id, student, term, studyGroup: schedule.studyGroup,
      status: schedule.status, version: schedule.version, isStaffView: !isStudent,
      slots: sortScheduleSlots(schedule.assignedSlots).map((slot) => ({
        ...slot, courseName: names.get(slot.courseCode) || "Course name unavailable",
      })),
      daysOff: getDaysOff(schedule.assignedSlots),
    };
  }
}
