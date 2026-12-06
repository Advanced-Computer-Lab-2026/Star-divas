/**
 * File overview: Service layer for Sprint 3 Feature #1 (Smart Auto-Schedule
 * Generator). Coordinates authorization, eligibility rules (via
 * AdvisingScheduleBuilderService), constraint solving, and atomic draft apply.
 */
import type { IUserDocument } from "@/models/User";
import {
  AutoScheduleRepository,
  autoScheduleRepository,
  AutoScheduleRepositoryCapacityError,
  AutoScheduleRepositoryConflictError,
  type CommitAutoApplySlot,
} from "@/repositories/autoSchedule.repository";
import {
  AdvisingScheduleBuilderAuthenticationError,
  AdvisingScheduleBuilderAuthorizationError,
  AdvisingScheduleBuilderDataError,
  AdvisingScheduleBuilderDeadlineError,
  AdvisingScheduleBuilderNotFoundError,
  AdvisingScheduleBuilderService,
  advisingScheduleBuilderService,
} from "@/services/advisingScheduleBuilder.service";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";
import type {
  AutoApplyRequest,
  AutoApplyResponse,
  AutoGenerateRequest,
  AutoGenerateResponse,
  SolverCourseInput,
} from "@/types/autoSchedule.types";
import { generateCandidateSchedules } from "@/utils/autoScheduleSolver.utils";
import { isTimeOverlapping } from "@/utils/slot.utils";
import { isDeadlinePassed } from "@/utils/termDates";

export class AutoScheduleAuthenticationError extends Error {
  constructor(message = "Authentication required.") {
    super(message);
    this.name = "AutoScheduleAuthenticationError";
  }
}

export class AutoScheduleAuthorizationError extends Error {
  constructor(message = "Only Advisors and Coordinators can auto-generate advising schedules.") {
    super(message);
    this.name = "AutoScheduleAuthorizationError";
  }
}

export class AutoScheduleNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AutoScheduleNotFoundError";
  }
}

export class AutoScheduleValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AutoScheduleValidationError";
  }
}

export class AutoScheduleDeadlineError extends Error {
  constructor(message = "The advising deadline has passed for this academic term.") {
    super(message);
    this.name = "AutoScheduleDeadlineError";
  }
}

export class AutoScheduleConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AutoScheduleConflictError";
  }
}

export class AutoScheduleCapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AutoScheduleCapacityError";
  }
}

function assertStaff(actor: IUserDocument | null): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") {
    throw new AutoScheduleAuthenticationError();
  }
  if (actor.role !== "advisor" && actor.role !== "coordinator") {
    throw new AutoScheduleAuthorizationError();
  }
  if (isRemovedAdvisor(actor)) {
    throw new AutoScheduleAuthorizationError(REMOVED_ADVISOR_MESSAGE);
  }
}

function mapBuilderError(error: unknown): never {
  if (error instanceof AdvisingScheduleBuilderAuthenticationError) {
    throw new AutoScheduleAuthenticationError(error.message);
  }
  if (error instanceof AdvisingScheduleBuilderAuthorizationError) {
    throw new AutoScheduleAuthorizationError(error.message);
  }
  if (error instanceof AdvisingScheduleBuilderNotFoundError) {
    throw new AutoScheduleNotFoundError(error.message);
  }
  if (error instanceof AdvisingScheduleBuilderDeadlineError) {
    throw new AutoScheduleDeadlineError(error.message);
  }
  if (error instanceof AdvisingScheduleBuilderDataError) {
    throw new AutoScheduleValidationError(error.message);
  }
  throw error;
}

export class AutoScheduleService {
  constructor(
    private readonly repo: AutoScheduleRepository = autoScheduleRepository,
    private readonly builderService: AdvisingScheduleBuilderService = advisingScheduleBuilderService,
  ) {}

  authorizeStaff(actor: IUserDocument | null): void {
    assertStaff(actor);
  }

  /**
   * Read-only: computes up to 3 clash-free candidate schedules ranked by
   * Preference Match % without mutating seat counts or schedule documents.
   */
  async autoGenerate(
    studentId: string,
    input: AutoGenerateRequest,
    actor: IUserDocument | null,
  ): Promise<AutoGenerateResponse> {
    assertStaff(actor);

    let snapshot;
    try {
      snapshot = await this.builderService.getSnapshot(
        { studentId, termId: input.termId },
        actor,
      );
    } catch (error) {
      mapBuilderError(error);
    }

    if (isDeadlinePassed(new Date(snapshot.term.advisingDeadline))) {
      throw new AutoScheduleDeadlineError(
        "The advising deadline has passed for this academic term.",
      );
    }

    if (
      snapshot.schedule &&
      snapshot.schedule.status !== "draft" &&
      snapshot.schedule.status !== "reopened"
    ) {
      throw new AutoScheduleConflictError(
        "Cannot auto-generate candidates for a schedule that is Ready for Student Review or already Processed.",
      );
    }

    const fillRemainingHours = input.fillRemainingHours ?? true;
    const mandatorySet = new Set(snapshot.mandatoryCourseCodes);
    const selectedSet = new Set(snapshot.schedule?.selectedCourses ?? []);
    const eligibleCodes = fillRemainingHours
      ? snapshot.eligibleCourses.map((c) => c.code)
      : [];

    const allCandidateCodes = [
      ...new Set([
        ...snapshot.mandatoryCourseCodes,
        ...selectedSet,
        ...eligibleCodes,
      ]),
    ];

    const [coursesMeta, offerings, prefsRecord] = await Promise.all([
      this.repo.findCoursesMetadata(allCandidateCodes),
      this.repo.findPublishedOfferingsWithSlots(input.termId, allCandidateCodes),
      this.repo.findStudentPreferences(studentId),
    ]);

    const courseByCode = new Map(coursesMeta.map((c) => [c.code, c]));
    const offeringByCode = new Map(offerings.map((o) => [o.courseCode, o]));

    const warnings: string[] = [];
    const solverCourses: SolverCourseInput[] = [];

    for (const code of allCandidateCodes) {
      const meta = courseByCode.get(code);
      const offering = offeringByCode.get(code);
      const isMandatory = mandatorySet.has(code);
      const isAlreadySelected = selectedSet.has(code);

      if (!meta || typeof meta.creditHours !== "number" || meta.creditHours <= 0) {
        if (isMandatory || isAlreadySelected) {
          warnings.push(`Catalogue credit hours are missing for ${code}.`);
        }
        continue;
      }

      if (!offering || !offering.isPublished) {
        if (isMandatory || isAlreadySelected) {
          warnings.push(
            `${code} has no published offering in ${snapshot.term.season} ${snapshot.term.academicYear}.`,
          );
        }
        continue;
      }

      const matchingPlacements = meta.placements
        .filter((p) => p.major === snapshot.student.major)
        .map((p) => p.semester);
      const earliestPlacementSemester =
        matchingPlacements.length > 0 ? Math.min(...matchingPlacements) : 99;

      solverCourses.push({
        courseCode: code,
        courseName: meta.title,
        creditHours: meta.creditHours,
        isMandatory,
        isAlreadySelected,
        earliestPlacementSemester,
        slots: offering.slots,
      });
    }

    // Preferences are term-scoped: apply only if saved for this term
    const rankedPreferences =
      prefsRecord.termId === input.termId ? prefsRecord.ranked : [];

    const studentHeldSlotKeys = new Set(
      (snapshot.schedule?.assignedSlots ?? []).map(
        (s) => `${s.courseCode}:${s.slotId}`,
      ),
    );

    const solved = generateCandidateSchedules({
      courses: solverCourses,
      rankedPreferences,
      maxAllowedHours: snapshot.hours.maximumTotal,
      fillRemainingHours,
      maxCandidates: input.maxCandidates ?? 3,
      studentHeldSlotKeys,
    });

    return {
      studentId: snapshot.student.studentId,
      termId: snapshot.term.id,
      maxAllowedHours: snapshot.hours.maximumTotal,
      hasPreferences: rankedPreferences.length > 0,
      existingAssignedSlotsCount: snapshot.schedule?.assignedSlots.length ?? 0,
      warnings: [...warnings, ...solved.warnings],
      candidates: solved.candidates,
    };
  }

  /**
   * Atomically applies a chosen candidate schedule to the student's draft,
   * re-validating eligibility, credit limits, component completeness, clashes,
   * and seat capacities inside a MongoDB transaction.
   */
  async autoApply(
    studentId: string,
    input: AutoApplyRequest,
    actor: IUserDocument | null,
  ): Promise<AutoApplyResponse> {
    assertStaff(actor);

    let snapshot;
    try {
      snapshot = await this.builderService.getSnapshot(
        { studentId, termId: input.termId },
        actor,
      );
    } catch (error) {
      mapBuilderError(error);
    }

    if (isDeadlinePassed(new Date(snapshot.term.advisingDeadline))) {
      throw new AutoScheduleDeadlineError(
        "The advising deadline has passed for this academic term.",
      );
    }

    if (
      snapshot.schedule &&
      snapshot.schedule.status !== "draft" &&
      snapshot.schedule.status !== "reopened"
    ) {
      throw new AutoScheduleConflictError(
        "Only an open draft or reopened schedule can be updated with an auto-generated schedule.",
      );
    }

    // 1. Verify every submitted course is allowed for this student and term
    const allowedCodes = new Set<string>([
      ...snapshot.mandatoryCourseCodes,
      ...snapshot.eligibleCourses.map((c) => c.code),
      ...(snapshot.schedule?.selectedCourses ?? []),
    ]);

    for (const code of input.courseCodes) {
      if (!allowedCodes.has(code)) {
        throw new AutoScheduleConflictError(
          `Course '${code}' is not eligible or selected for this student and term.`,
        );
      }
    }

    // 2. Verify credit-hour ceiling and offering/slot integrity
    const [coursesMeta, offerings] = await Promise.all([
      this.repo.findCoursesMetadata(input.courseCodes),
      this.repo.findPublishedOfferingsWithSlots(input.termId, input.courseCodes),
    ]);

    const courseByCode = new Map(coursesMeta.map((c) => [c.code, c]));
    const offeringByCode = new Map(offerings.map((o) => [o.courseCode, o]));

    let totalHours = 0;
    for (const code of input.courseCodes) {
      const course = courseByCode.get(code);
      if (!course || typeof course.creditHours !== "number" || course.creditHours <= 0) {
        throw new AutoScheduleValidationError(
          `Catalogue credit hours are missing for ${code}.`,
        );
      }
      totalHours += course.creditHours;

      const offering = offeringByCode.get(code);
      if (!offering || !offering.isPublished) {
        throw new AutoScheduleConflictError(
          `Course '${code}' does not have a published offering in this term.`,
        );
      }
    }

    if (totalHours > snapshot.hours.maximumTotal) {
      throw new AutoScheduleConflictError(
        `Candidate total (${totalHours} hrs) exceeds the student's maximum allowed credit hours (${snapshot.hours.maximumTotal} hrs).`,
      );
    }

    // 3. Resolve submitted slots, verify component completeness per course
    const courseSet = new Set(input.courseCodes);
    const resolvedSlots: CommitAutoApplySlot[] = [];
    const typesByCourse = new Map<string, Set<string>>();

    for (const item of input.assignedSlots) {
      if (!courseSet.has(item.courseCode)) {
        throw new AutoScheduleValidationError(
          `Slot '${item.slotId}' references course '${item.courseCode}', which is not in courseCodes.`,
        );
      }
      const offering = offeringByCode.get(item.courseCode)!;
      const matched = offering.slots.find((s) => s.slotId === item.slotId);
      if (!matched) {
        throw new AutoScheduleValidationError(
          `Slot '${item.slotId}' does not exist in the published offering for ${item.courseCode}.`,
        );
      }

      const seenTypes = typesByCourse.get(item.courseCode) ?? new Set<string>();
      const typeKey = matched.type.toLowerCase();
      if (seenTypes.has(typeKey)) {
        throw new AutoScheduleValidationError(
          `Duplicate ${typeKey} slot provided for course '${item.courseCode}'.`,
        );
      }
      seenTypes.add(typeKey);
      typesByCourse.set(item.courseCode, seenTypes);

      resolvedSlots.push({
        courseCode: item.courseCode,
        slotId: matched.slotId,
        type: matched.type,
        day: matched.day,
        startTime: matched.startTime,
        endTime: matched.endTime,
        room: matched.room,
      });
    }

    for (const code of input.courseCodes) {
      const offering = offeringByCode.get(code)!;
      const requiredTypes = new Set(offering.slots.map((s) => s.type.toLowerCase()));
      const providedTypes = typesByCourse.get(code) ?? new Set<string>();
      for (const reqType of requiredTypes) {
        if (!providedTypes.has(reqType)) {
          throw new AutoScheduleValidationError(
            `Course '${code}' requires a ${reqType} slot to be included.`,
          );
        }
      }
    }

    // 4. Verify zero timetable clashes across all resolved slots
    for (let i = 0; i < resolvedSlots.length; i++) {
      for (let j = i + 1; j < resolvedSlots.length; j++) {
        const a = resolvedSlots[i];
        const b = resolvedSlots[j];
        if (
          a.day === b.day &&
          isTimeOverlapping(a.startTime, a.endTime, b.startTime, b.endTime)
        ) {
          throw new AutoScheduleConflictError(
            `Timetable clash between ${a.courseCode} (${a.startTime}-${a.endTime}) and ${b.courseCode} (${b.startTime}-${b.endTime}) on ${a.day}.`,
          );
        }
      }
    }

    // 5. Commit atomically inside a MongoDB transaction
    try {
      return await this.repo.commitAutoApply({
        studentId: snapshot.student.studentId,
        termId: snapshot.term.id,
        academicYear: snapshot.term.academicYear,
        season: snapshot.term.season,
        courseCodes: input.courseCodes,
        newSlots: resolvedSlots,
        appliedByUserId: actor._id.toString(),
        candidateRank: input.candidateRank ?? 1,
        preferenceMatchPercent: input.preferenceMatchPercent ?? null,
        satisfiedCount: input.satisfiedCount ?? 0,
        applicableCount: input.applicableCount ?? 0,
      });
    } catch (error) {
      if (error instanceof AutoScheduleRepositoryCapacityError) {
        throw new AutoScheduleCapacityError(error.message);
      }
      if (error instanceof AutoScheduleRepositoryConflictError) {
        throw new AutoScheduleConflictError(error.message);
      }
      throw error;
    }
  }
}

export const autoScheduleService = new AutoScheduleService();
