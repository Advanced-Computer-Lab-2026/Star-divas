import { selectedCourseCodes } from "@/utils/selectedCourses";
import type { IUserDocument } from "@/models/User";
import {
  AdvisingScheduleBuilderRepository,
  advisingScheduleBuilderRepository,
  AdvisingScheduleBuilderRepositoryError,
} from "@/repositories/advisingScheduleBuilder.repository";
import type { AdvisingScheduleBuilderInput, AdvisingScheduleBuilderSnapshot } from "@/types/advisingScheduleBuilder.types";
import {
  calculateDraftHours,
  academicCourseLists,
  isGraduatingWithinOneYear,
  isProbationaryStudent,
  standardCreditHourAllowance,
} from "@/utils/advisingScheduleBuilder.utils";
import { dateToDateOnly, isDeadlinePassed } from "@/utils/termDates";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";

export class AdvisingScheduleBuilderAuthenticationError extends Error {}
export class AdvisingScheduleBuilderAuthorizationError extends Error {}
export class AdvisingScheduleBuilderNotFoundError extends Error {}
export class AdvisingScheduleBuilderConflictError extends Error {}
export class AdvisingScheduleBuilderDataError extends Error {}
export class AdvisingScheduleBuilderDeadlineError extends Error {}

function assertStaff(actor: IUserDocument | null): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") {
    throw new AdvisingScheduleBuilderAuthenticationError("Authentication required.");
  }
  if (actor.role !== "advisor" && actor.role !== "coordinator") {
    throw new AdvisingScheduleBuilderAuthorizationError("Only Advisors and Coordinators can edit advising schedules.");
  }
  if (isRemovedAdvisor(actor)) {
    throw new AdvisingScheduleBuilderAuthorizationError(REMOVED_ADVISOR_MESSAGE);
  }
}

function supportsSeason(seasons: readonly string[], season: string): boolean {
  if (season === "Summer") {
    return seasons.some((value) => value === "Summer" || value === "SummerRound1" || value === "SummerRound2");
  }
  return seasons.includes(season);
}

export class AdvisingScheduleBuilderService {
  constructor(
    private readonly repo: AdvisingScheduleBuilderRepository = advisingScheduleBuilderRepository,
  ) {}

  authorizeStaff(actor: IUserDocument | null): void {
    assertStaff(actor);
  }

  async getSnapshot(
    input: AdvisingScheduleBuilderInput,
    actor: IUserDocument | null,
  ): Promise<AdvisingScheduleBuilderSnapshot> {
    assertStaff(actor);
    const [student, term, schedule] = await Promise.all([
      this.repo.findStudent(input.studentId),
      this.repo.findTerm(input.termId),
      this.repo.findSchedule(input.studentId, input.termId),
    ]);
    if (!student || student.accountStatus !== "active") {
      throw new AdvisingScheduleBuilderNotFoundError("Active advising student not found.");
    }
    if (!student.major || !student.currentSemester || !student.academicRecord) {
      throw new AdvisingScheduleBuilderDataError("The student's academic record is incomplete.");
    }
    const academic = academicCourseLists(student.academicRecord);
    if (!term) throw new AdvisingScheduleBuilderNotFoundError("Academic term not found.");

    const selectedCourses = [...new Set([
      ...selectedCourseCodes(schedule?.selectedCourses),
      ...(schedule?.assignedSlots.map((slot) => slot.courseCode) ?? []),
    ])].sort();
    const approvedRemovalCodes = new Set(
      await this.repo.findApprovedRemovalCodes(input.studentId, input.termId),
    );
    const mandatoryCourseCodes = [...new Set([
      ...academic.failedCodes,
      ...academic.unattendedCodes,
    ])].filter((code) => !approvedRemovalCodes.has(code)).sort();
    const completedCodes = new Set(academic.completedCodes);
    const currentCodes = new Set(academic.currentCodes);
    const selectedCodes = new Set(selectedCourses);
    const mandatoryCodes = new Set(mandatoryCourseCodes);

    const candidateCodes = [...new Set(academic.remainingCodes)].filter(
      (code) => !completedCodes.has(code)
        && !currentCodes.has(code)
        && !selectedCodes.has(code)
        && !mandatoryCodes.has(code),
    );
    const repeatCodes = new Set([
      ...academic.completedCodes,
      ...academic.failedCodes,
      ...academic.unattendedCodes,
    ]);
    const extraHoursCandidateCodes = [...new Set([
      ...academic.remainingCodes,
      ...academic.failedCodes,
      ...academic.unattendedCodes,
      ...academic.completedCodes,
    ])].filter((code) => !currentCodes.has(code) && !selectedCodes.has(code));
    const [courses, offerings, extraHours] = await Promise.all([
      this.repo.findCourses([...new Set([...candidateCodes, ...extraHoursCandidateCodes, ...selectedCourses])]),
      this.repo.findPublishedOfferings(input.termId),
      this.repo.findAppliedExtraHours(input.studentId, input.termId),
    ]);
    const courseByCode = new Map(courses.map((course) => [course.code, course]));
    const selectedHours = selectedCourses.reduce((sum, code) => {
      const course = courseByCode.get(code);
      if (!course || typeof course.creditHours !== "number" || course.creditHours <= 0) {
        throw new AdvisingScheduleBuilderDataError(`Catalogue credit hours are missing for ${code}.`);
      }
      return sum + course.creditHours;
    }, 0);
    const offeringByCode = new Map(offerings.map((offering) => [offering.courseCode, offering]));
    const completedPrerequisites = completedCodes;
    const eligibleCourses = candidateCodes.flatMap((code) => {
      const course = courseByCode.get(code);
      const offering = offeringByCode.get(code);
      if (!course || typeof course.creditHours !== "number" || course.creditHours <= 0) {
        throw new AdvisingScheduleBuilderDataError(`Catalogue data is missing for remaining course ${code}.`);
      }
      const placementMatches = course.placements.some((placement) =>
        placement.major === student.major && placement.semester <= student.currentSemester!,
      );
      const cohortMatches = offering?.eligibleCohorts.some((cohort) =>
        cohort.major === student.major && cohort.semester === student.currentSemester,
      ) ?? false;
      const prerequisitesMet = course.prerequisites.every((prerequisite) =>
        completedPrerequisites.has(prerequisite),
      );
      if (
        !offering
        || !cohortMatches
        || !placementMatches
        || !prerequisitesMet
        || !supportsSeason(course.offeringSeasons, term.season)
      ) {
        return [];
      }
      return [{ code: course.code, title: course.title, creditHours: course.creditHours }];
    });
    const extraHoursCourses = extraHoursCandidateCodes.map((code) => {
      const course = courseByCode.get(code);
      if (!course || typeof course.creditHours !== "number" || course.creditHours <= 0) {
        throw new AdvisingScheduleBuilderDataError(`Catalogue data is missing for extra-hours candidate ${code}.`);
      }
      return {
        code,
        title: course.title,
        creditHours: course.creditHours,
        isRepeat: repeatCodes.has(code),
      };
    });

    const probation = isProbationaryStudent(student);
    const allowed = standardCreditHourAllowance(student.currentSemester, probation);
    const { remaining, maximumTotal } = calculateDraftHours(selectedHours, allowed, extraHours);

    return {
      student: {
        studentId: student.studentId!,
        fullName: student.fullName,
        major: student.major,
        currentSemester: student.currentSemester,
        academicStanding: student.academicStanding ?? null,
      },
      term: {
        id: term._id.toString(),
        academicYear: term.academicYear,
        season: term.season,
        advisingDeadline: dateToDateOnly(term.advisingDeadline),
      },
      schedule: schedule ? {
        id: schedule._id.toString(),
        status: schedule.status,
        version: schedule.version,
        selectedCourses,
        selectedCourseDetails: selectedCourses.map((code) => {
          const course = courseByCode.get(code);
          if (!course || typeof course.creditHours !== "number" || course.creditHours <= 0) {
            throw new AdvisingScheduleBuilderDataError(`Catalogue data is missing for selected course ${code}.`);
          }
          return { code, title: course.title, creditHours: course.creditHours };
        }),
        assignedSlots: schedule.assignedSlots.map((slot) => ({
          courseCode: slot.courseCode,
          slotId: slot.slotId,
        })),
      } : null,
      eligibleCourses,
      extraHoursCourses,
      mandatoryCourseCodes,
      hours: {
        selected: selectedHours,
        allowed,
        extra: extraHours,
        remaining,
        probation,
        graduatingWithinOneYear: isGraduatingWithinOneYear(student.currentSemester),
        maximumTotal,
      },
    };
  }

  async createDraft(input: AdvisingScheduleBuilderInput, actor: IUserDocument | null) {
    assertStaff(actor);
    const student = await this.repo.findStudent(input.studentId);
    if (!student || student.accountStatus !== "active") {
      throw new AdvisingScheduleBuilderNotFoundError("Active advising student not found.");
    }
    const term = await this.repo.findTerm(input.termId);
    if (!term) throw new AdvisingScheduleBuilderNotFoundError("Academic term not found.");
    if (isDeadlinePassed(term.advisingDeadline)) {
      throw new AdvisingScheduleBuilderDeadlineError("The advising deadline has passed for this term.");
    }
    const schedule = await this.repo.ensureDraft({
      studentId: input.studentId,
      termId: input.termId,
      academicYear: term.academicYear,
      season: term.season,
    });
    if (schedule.status !== "draft" && schedule.status !== "reopened") {
      throw new AdvisingScheduleBuilderConflictError("This schedule is already locked and cannot be reopened as a draft.");
    }
    return this.getSnapshot(input, actor);
  }

  async addCourse(input: AdvisingScheduleBuilderInput & { courseCode: string }, actor: IUserDocument | null) {
    assertStaff(actor);
    const snapshot = await this.getSnapshot(input, actor);
    if (!snapshot.schedule) {
      throw new AdvisingScheduleBuilderConflictError("Create the draft schedule before adding a course.");
    }
    if (snapshot.schedule.status !== "draft" && snapshot.schedule.status !== "reopened") {
      throw new AdvisingScheduleBuilderConflictError("Only an open draft schedule can be changed.");
    }
    if (isDeadlinePassed(new Date(snapshot.term.advisingDeadline))) {
      throw new AdvisingScheduleBuilderDeadlineError("The advising deadline has passed for this term.");
    }
    const course = snapshot.eligibleCourses.find((candidate) => candidate.code === input.courseCode);
    if (!course) {
      throw new AdvisingScheduleBuilderConflictError("This course is not eligible for the selected student and term.");
    }
    if (snapshot.hours.selected + course.creditHours > snapshot.hours.maximumTotal) {
      throw new AdvisingScheduleBuilderConflictError("This course would exceed the available credit-hour limit.");
    }
    try {
      await this.repo.addCourse({
        ...input,
        maxTotalHours: snapshot.hours.maximumTotal,
      });
    } catch (error) {
      if (error instanceof AdvisingScheduleBuilderRepositoryError) {
        throw new AdvisingScheduleBuilderConflictError(error.message);
      }
      throw error;
    }
    return this.getSnapshot(input, actor);
  }

  async removeCourse(input: AdvisingScheduleBuilderInput & { courseCode: string }, actor: IUserDocument | null) {
    assertStaff(actor);
    const snapshot = await this.getSnapshot(input, actor);
    if (!snapshot.schedule) throw new AdvisingScheduleBuilderNotFoundError("Draft schedule not found.");
    if (snapshot.schedule.status !== "draft" && snapshot.schedule.status !== "reopened") {
      throw new AdvisingScheduleBuilderConflictError("Only an open draft schedule can be changed.");
    }
    if (isDeadlinePassed(new Date(snapshot.term.advisingDeadline))) {
      throw new AdvisingScheduleBuilderDeadlineError("The advising deadline has passed for this term.");
    }
    if (snapshot.mandatoryCourseCodes.includes(input.courseCode)) {
      throw new AdvisingScheduleBuilderConflictError("A mandatory course cannot be removed from the draft.");
    }
    try {
      await this.repo.removeCourse(input);
    } catch (error) {
      if (error instanceof AdvisingScheduleBuilderRepositoryError) {
        throw new AdvisingScheduleBuilderConflictError(error.message);
      }
      throw error;
    }
    return this.getSnapshot(input, actor);
  }

  async saveDraft(input: AdvisingScheduleBuilderInput, actor: IUserDocument | null) {
    assertStaff(actor);
    const snapshot = await this.getSnapshot(input, actor);
    if (!snapshot.schedule) throw new AdvisingScheduleBuilderNotFoundError("Draft schedule not found.");
    if (snapshot.schedule.status !== "draft" && snapshot.schedule.status !== "reopened") {
      throw new AdvisingScheduleBuilderConflictError("Only an open draft schedule can be saved.");
    }
    if (isDeadlinePassed(new Date(snapshot.term.advisingDeadline))) {
      throw new AdvisingScheduleBuilderDeadlineError("The advising deadline has passed for this term.");
    }
    try {
      await this.repo.saveDraft(input);
    } catch (error) {
      if (error instanceof AdvisingScheduleBuilderRepositoryError) {
        throw new AdvisingScheduleBuilderConflictError(error.message);
      }
      throw error;
    }
    return this.getSnapshot(input, actor);
  }
}

export const advisingScheduleBuilderService = new AdvisingScheduleBuilderService();
