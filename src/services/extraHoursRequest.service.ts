import { selectedCourseCodes as persistedSelectedCourseCodes, type SelectedCourse } from "@/utils/selectedCourses";
import { Types } from "mongoose";
import { FINANCIAL_RATES } from "@/constants";
import type { IUserDocument } from "@/models/User";
import {
  ExtraHoursRequestRepository,
  extraHoursRequestRepository,
} from "@/repositories/extraHoursRequest.repository";
import type {
  ExtraHoursEligibilityChecks,
  ExtraHoursRequestListResponse,
  ExtraHoursRequestQuery,
} from "@/types/extraHours.types";
import type {
  CreateExtraHoursRequestInput,
  DecideExtraHoursRequestInput,
} from "@/validators/extraHoursRequest.validator";
import { isDeadlinePassed } from "@/utils/termDates";
import {
  academicCourseLists,
  isGraduatingWithinOneYear,
  isProbationaryStudent,
  standardCreditHourAllowance,
} from "@/utils/advisingScheduleBuilder.utils";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";

export class ExtraHoursRequestAuthenticationError extends Error {}
export class ExtraHoursRequestAuthorizationError extends Error {}
export class ExtraHoursRequestNotFoundError extends Error {}
export class ExtraHoursRequestConflictError extends Error {}
export class ExtraHoursRequestEligibilityError extends Error {}
export class ExtraHoursRequestDataError extends Error {}

function assertActive(actor: IUserDocument | null): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") {
    throw new ExtraHoursRequestAuthenticationError("Authentication required.");
  }
}

function assertAdvisor(actor: IUserDocument | null): asserts actor is IUserDocument {
  assertActive(actor);
  if (actor.role !== "advisor" || isRemovedAdvisor(actor)) {
    throw new ExtraHoursRequestAuthorizationError(
      isRemovedAdvisor(actor) ? REMOVED_ADVISOR_MESSAGE : "Advisor access is required.",
    );
  }
}

function assertCoordinator(actor: IUserDocument | null): asserts actor is IUserDocument {
  assertActive(actor);
  if (actor.role !== "coordinator") {
    throw new ExtraHoursRequestAuthorizationError("Coordinator access is required.");
  }
}

function selectedCourseCodes(schedule: {
  selectedCourses?: SelectedCourse[] | null;
  assignedSlots: Array<{ courseCode: string }>;
}): string[] {
  return [...new Set([...persistedSelectedCourseCodes(schedule.selectedCourses), ...schedule.assignedSlots.map((slot) => slot.courseCode)])];
}

function repeatCodes(student: IUserDocument): Set<string> {
  const record = academicCourseLists(student.academicRecord);
  return new Set([
    ...record.completedCodes,
    ...record.failedCodes,
    ...record.unattendedCodes,
  ]);
}

function maximumTotalHours(semester: number, graduatingWithinOneYear: boolean): number {
  if (graduatingWithinOneYear) return 34;
  return Math.min(34, standardCreditHourAllowance(semester, false) + 3);
}

export class ExtraHoursRequestService {
  constructor(
    private readonly repo: ExtraHoursRequestRepository = extraHoursRequestRepository,
  ) {}

  authorizeAdvisor(actor: IUserDocument | null): void {
    assertAdvisor(actor);
  }

  authorizeCoordinator(actor: IUserDocument | null): void {
    assertCoordinator(actor);
  }

  async list(
    actor: IUserDocument | null,
    query: ExtraHoursRequestQuery,
  ): Promise<ExtraHoursRequestListResponse> {
    assertActive(actor);
    if (actor.role === "coordinator") {
      const result = await this.repo.list(query);
      return {
        ...result,
        items: result.items.map((item) => ({ ...item, canWithdraw: false })),
      };
    }
    if (actor.role !== "advisor" || isRemovedAdvisor(actor)) {
      throw new ExtraHoursRequestAuthorizationError(
        isRemovedAdvisor(actor) ? REMOVED_ADVISOR_MESSAGE : "Only Advisors and Coordinators can view extra-hours requests.",
      );
    }
    if (!query.studentId) {
      throw new ExtraHoursRequestAuthorizationError("An Advisor must select an advising student to view requests.");
    }
    if (query.advisorId || query.advisorSearch || query.decision || query.settlementOption || query.settlementStatus) {
      throw new ExtraHoursRequestAuthorizationError("These request filters are available only to Coordinators.");
    }
    const student = await this.repo.findStudent(query.studentId);
    if (!student || student.accountStatus !== "active") {
      throw new ExtraHoursRequestNotFoundError("Active advising student not found.");
    }
    const result = await this.repo.list(query);
    return {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        canWithdraw: item.coordinatorDecision === "pending"
          && item.advisorId.toString() === actor._id?.toString(),
      })),
    };
  }

  async create(input: CreateExtraHoursRequestInput, actor: IUserDocument | null) {
    assertAdvisor(actor);
    if (!actor._id) throw new ExtraHoursRequestAuthenticationError("The Advisor identity is invalid.");
    const [student, term] = await Promise.all([
      this.repo.findStudent(input.studentId),
      this.repo.findTerm(input.termId),
    ]);
    if (!student || student.accountStatus !== "active") {
      throw new ExtraHoursRequestNotFoundError("Active advising student not found.");
    }
    if (!term) throw new ExtraHoursRequestNotFoundError("Academic term not found.");
    if (isDeadlinePassed(term.advisingDeadline)) {
      throw new ExtraHoursRequestConflictError("The advising deadline has passed for this term.");
    }
    if (!student.currentSemester || !student.academicRecord) {
      throw new ExtraHoursRequestDataError("The student's academic record is incomplete.");
    }
    const probation = isProbationaryStudent(student);
    if (probation) {
      throw new ExtraHoursRequestEligibilityError("Probation students cannot receive extra credit hours.");
    }

    const schedule = await this.repo.findSchedule(input.studentId, input.termId);
    if (!schedule || (schedule.status !== "draft" && schedule.status !== "reopened")) {
      throw new ExtraHoursRequestConflictError("Create or reopen the advising draft before requesting extra hours.");
    }
    const selectedCodes = selectedCourseCodes(schedule);
    const selectedCourses = await this.repo.findCourses(selectedCodes);
    if (selectedCourses.length !== selectedCodes.length) {
      throw new ExtraHoursRequestDataError("Catalogue data is missing for a selected schedule course.");
    }
    const selectedHours = selectedCourses.reduce((sum, course) => {
      if (typeof course.creditHours !== "number" || course.creditHours <= 0) {
        throw new ExtraHoursRequestDataError(`Catalogue credit hours are missing for ${course.code}.`);
      }
      return sum + course.creditHours;
    }, 0);

    const codesPreviouslyTaken = repeatCodes(student);
    const record = academicCourseLists(student.academicRecord);
    const currentCodes = new Set(record.currentCodes);
    const allowedRequestCodes = new Set([
      ...record.remainingCodes,
      ...record.failedCodes,
      ...record.unattendedCodes,
      ...record.completedCodes,
    ]);
    if (input.courseCodes.some((code) => !allowedRequestCodes.has(code) || currentCodes.has(code))) {
      throw new ExtraHoursRequestEligibilityError("Choose courses from the student's remaining or previously attempted course record.");
    }
    if (input.courseCodes.some((code) => selectedCodes.includes(code))) {
      throw new ExtraHoursRequestEligibilityError("A course already selected in the draft cannot also be requested as extra hours.");
    }
    const courses = await this.repo.findCourses(input.courseCodes);
    if (courses.length !== input.courseCodes.length) {
      throw new ExtraHoursRequestDataError("One or more requested courses are missing from the catalogue.");
    }

    const pricedCourses = courses.map((course) => {
      if (typeof course.creditHours !== "number" || course.creditHours <= 0) {
        throw new ExtraHoursRequestDataError(`Catalogue credit hours are missing for ${course.code}.`);
      }
      const isRepeat = codesPreviouslyTaken.has(course.code);
      const pricePerHour = isRepeat
        ? FINANCIAL_RATES.REPEATED_COURSE_PER_HOUR
        : FINANCIAL_RATES.NEW_COURSE_PER_HOUR;
      return {
        courseId: course._id,
        code: course.code,
        creditHours: course.creditHours,
        isRepeat,
        pricePerHour,
        subtotal: course.creditHours * pricePerHour,
      };
    });
    const requestedHours = pricedCourses.reduce((sum, course) => sum + course.creditHours, 0);
    const graduatingWithinOneYear = isGraduatingWithinOneYear(student.currentSemester);
    const standardAllowance = standardCreditHourAllowance(student.currentSemester, false);
    const maximumTotal = maximumTotalHours(student.currentSemester, graduatingWithinOneYear);
    const outstanding = await this.repo.findOutstanding(input.studentId, input.termId);
    const outstandingHours = outstanding.reduce((sum, request) => sum + request.requestedHours, 0);
    const requestedHoursWithinLimit = selectedHours + outstandingHours + requestedHours <= maximumTotal;
    if (!requestedHoursWithinLimit) {
      throw new ExtraHoursRequestEligibilityError(
        `The request would exceed the ${maximumTotal}-hour maximum for this student and term.`,
      );
    }
    const eligibilityChecks: ExtraHoursEligibilityChecks = {
      probation,
      graduatingWithinOneYear,
      standardAllowance,
      selectedHours,
      maximumTotalHours: maximumTotal,
      requestedHoursWithinLimit,
    };
    const request = await this.repo.create({
      studentId: input.studentId,
      advisorId: actor._id,
      academicYear: term.academicYear,
      term: term._id,
      season: term.season,
      requestedHours,
      courses: pricedCourses,
      totalCost: pricedCourses.reduce((sum, course) => sum + course.subtotal, 0),
      eligibilityChecks,
      coordinatorDecision: "pending",
      coordinatorNote: null,
      settlementOption: null,
      settlementStatus: null,
      financialRecordId: null,
      resolvedBy: null,
      submittedAt: new Date(),
      resolvedAt: null,
      withdrawnBy: null,
      withdrawnAt: null,
    });
    return { id: request._id.toString(), requestedHours, totalCost: request.totalCost };
  }

  async decide(
    requestId: string,
    input: DecideExtraHoursRequestInput,
    actor: IUserDocument | null,
  ) {
    assertCoordinator(actor);
    if (!Types.ObjectId.isValid(requestId) || !actor._id) {
      throw new ExtraHoursRequestNotFoundError("Extra-hours request not found.");
    }
    const request = await this.repo.findById(requestId);
    if (!request) throw new ExtraHoursRequestNotFoundError("Extra-hours request not found.");
    if (request.coordinatorDecision !== "pending") {
      throw new ExtraHoursRequestConflictError("Only a pending request can be approved or rejected.");
    }

    let updatedEligibility = request.eligibilityChecks;
    if (input.decision === "approved") {
      const [student, term, schedule] = await Promise.all([
        this.repo.findStudent(request.studentId),
        this.repo.findTerm(request.term.toString()),
        this.repo.findSchedule(request.studentId, request.term.toString()),
      ]);
      if (!student || !term || !schedule || !student.currentSemester || !student.academicRecord) {
        throw new ExtraHoursRequestDataError("The student, term, academic record, or draft schedule is unavailable.");
      }
      const probation = isProbationaryStudent(student);
      const graduatingWithinOneYear = isGraduatingWithinOneYear(student.currentSemester);
      const standardAllowance = standardCreditHourAllowance(student.currentSemester, false);
      const maximumTotal = maximumTotalHours(student.currentSemester, graduatingWithinOneYear);
      const currentCodes = selectedCourseCodes(schedule);
      const academicRecord = academicCourseLists(student.academicRecord);
      const allowedRequestCodes = new Set([
        ...academicRecord.remainingCodes,
        ...academicRecord.failedCodes,
        ...academicRecord.unattendedCodes,
        ...academicRecord.completedCodes,
      ]);
      const activeCourseCodes = new Set([...academicRecord.currentCodes, ...currentCodes]);
      if (request.courses.some((course) =>
        !allowedRequestCodes.has(course.code) || activeCourseCodes.has(course.code),
      )) {
        throw new ExtraHoursRequestEligibilityError(
          "One or more requested courses are no longer eligible for the student.",
        );
      }
      const selectedCourses = await this.repo.findCourses(currentCodes);
      if (selectedCourses.length !== currentCodes.length) {
        throw new ExtraHoursRequestDataError("Catalogue data is missing for a selected schedule course.");
      }
      const selectedHours = selectedCourses.reduce((sum, course) => sum + (course.creditHours ?? 0), 0);
      const outstanding = await this.repo.findOutstanding(request.studentId, request.term.toString(), requestId);
      const outstandingHours = outstanding.reduce((sum, item) => sum + item.requestedHours, 0);
      const requestedHours = request.courses.reduce((sum, course) => sum + course.creditHours, 0);
      const requestedHoursWithinLimit = !probation && selectedHours + outstandingHours + requestedHours <= maximumTotal;
      const currentRepeatCodes = repeatCodes(student);
      const catalogCourses = await this.repo.findCourses(request.courses.map((course) => course.code));
      const catalogByCode = new Map(catalogCourses.map((course) => [course.code, course]));
      for (const requested of request.courses) {
        const catalog = catalogByCode.get(requested.code);
        const isRepeat = currentRepeatCodes.has(requested.code);
        const pricePerHour = isRepeat
          ? FINANCIAL_RATES.REPEATED_COURSE_PER_HOUR
          : FINANCIAL_RATES.NEW_COURSE_PER_HOUR;
        if (
          !catalog
          || catalog._id.toString() !== requested.courseId.toString()
          || catalog.creditHours !== requested.creditHours
          || requested.isRepeat !== isRepeat
          || requested.pricePerHour !== pricePerHour
          || requested.subtotal !== requested.creditHours * pricePerHour
        ) {
          throw new ExtraHoursRequestDataError(`The itemized cost for ${requested.code} no longer matches the catalogue and academic record.`);
        }
      }
      if (probation) {
        throw new ExtraHoursRequestEligibilityError("Probation status prevents approval of extra hours.");
      }
      if (!requestedHoursWithinLimit || requestedHours !== request.requestedHours) {
        throw new ExtraHoursRequestEligibilityError("The request no longer meets the credit-hour eligibility limit.");
      }
      updatedEligibility = {
        probation,
        graduatingWithinOneYear,
        standardAllowance,
        selectedHours,
        maximumTotalHours: maximumTotal,
        requestedHoursWithinLimit,
      };
    }

    const updated = await this.repo.decide({
      requestId,
      decision: input.decision,
      note: input.note,
      resolvedBy: actor._id,
      eligibilityChecks: updatedEligibility,
    });
    if (!updated) throw new ExtraHoursRequestConflictError("The request was already resolved by another Coordinator.");
    return { id: updated._id.toString(), decision: updated.coordinatorDecision };
  }

  async withdraw(requestId: string, actor: IUserDocument | null) {
    assertAdvisor(actor);
    if (!Types.ObjectId.isValid(requestId) || !actor._id) {
      throw new ExtraHoursRequestNotFoundError("Extra-hours request not found.");
    }
    const request = await this.repo.findById(requestId);
    if (!request) throw new ExtraHoursRequestNotFoundError("Extra-hours request not found.");
    if (request.advisorId.toString() !== actor._id.toString()) {
      throw new ExtraHoursRequestAuthorizationError("You may withdraw only requests you submitted.");
    }
    if (request.coordinatorDecision !== "pending") {
      throw new ExtraHoursRequestConflictError("Only a pending request can be withdrawn. Resolved requests use their applicable follow-up workflow.");
    }
    const withdrawn = await this.repo.withdraw(requestId, actor._id);
    if (!withdrawn) throw new ExtraHoursRequestConflictError("The request was already resolved by another user.");
    return { id: withdrawn._id.toString(), decision: withdrawn.coordinatorDecision };
  }
}

export const extraHoursRequestService = new ExtraHoursRequestService();
