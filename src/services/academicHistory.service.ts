import { Types } from "mongoose";
import type { IUserDocument } from "@/models/User";
import {
  courseRepository,
  CourseRepository,
} from "@/repositories/course.repository";
import {
  mandatoryCourseRemovalRepository,
  MandatoryCourseRemovalRepository,
} from "@/repositories/mandatoryCourseRemoval.repository";
import {
  termRepository,
  TermRepository,
} from "@/repositories/term.repository";
import {
  userRepository,
  UserRepository,
} from "@/repositories/user.repository";
import type {
  AcademicHistoryResponse,
  CompletedCourseAttempt,
  CourseCatalogueRecord,
  GpaBasis,
  CourseHistorySection,
  PreferencesResponse,
  RankedPreference,
  FullTranscriptResponse,
  TranscriptResponse,
} from "@/types/academicHistory.types";
import type { UpdatePreferencesInput } from "@/validators/academicHistory.validator";
import {
  buildCourseMap,
  calculateCumulativeGpa,
  buildMandatoryCandidates,
  enrichCompletedCourse,
  enrichCourse,
  enrichRemainingCourse,
  groupTranscriptBySeason,
} from "@/utils/academicHistory.utils";
import { isDeadlinePassed } from "@/utils/termDates";
import { isRemovedAdvisor, REMOVED_ADVISOR_MESSAGE } from "@/services/advisor.errors";

export class AcademicAuthenticationError extends Error {}
export class AcademicAuthorizationError extends Error {}
export class AcademicNotFoundError extends Error {}
export class AcademicDeadlineError extends Error {}

function assertActor(actor: IUserDocument | null): asserts actor is IUserDocument {
  if (!actor || actor.accountStatus !== "active") {
    throw new AcademicAuthenticationError("Authentication required");
  }
}

function authorizeRead(
  actor: IUserDocument,
  target: IUserDocument,
  options: { allowNormalStudent?: boolean } = {}
): void {
  const isNormalTarget = options.allowNormalStudent && target.role === "normalStudent";
  if (target.role !== "advisingStudent" && !isNormalTarget) {
    throw new AcademicNotFoundError("Advising student not found");
  }

  if (actor.role === "advisingStudent" || (options.allowNormalStudent && actor.role === "normalStudent")) {
    if (actor.studentId !== target.studentId) {
      throw new AcademicAuthorizationError(
        "You may access only your own academic information"
      );
    }
    return;
  }

  if (actor.role !== "advisor" && actor.role !== "coordinator") {
    throw new AcademicAuthorizationError(
      "Your role cannot access advising-student academic information"
    );
  }

  if (isRemovedAdvisor(actor)) {
    throw new AcademicAuthorizationError(REMOVED_ADVISOR_MESSAGE);
  }
}

function requireStudentFields(target: IUserDocument) {
  const record = target.academicRecord;
  if (
    !target.studentId ||
    !target.major ||
    target.gpa === undefined ||
    target.currentSemester === undefined ||
    !record
  ) {
    throw new AcademicNotFoundError("Student academic record is incomplete");
  }
  return {
    studentId: target.studentId,
    major: target.major,
    gpa: target.gpa,
    currentSemester: target.currentSemester,
    record: {
      completedHours: record.completedHours ?? 0,
      completed: Array.isArray(record.completed) ? record.completed : [],
      current: Array.isArray(record.current) ? record.current : [],
      remaining: Array.isArray(record.remaining) ? record.remaining : [],
      failed: Array.isArray(record.failed) ? record.failed : [],
      unattended: Array.isArray(record.unattended) ? record.unattended : [],
    },
  };
}

/** Calculated GPA from grades when possible, otherwise the stored record value. */
function resolveGpa(
  attempts: CompletedCourseAttempt[],
  courseMap: Map<string, CourseCatalogueRecord>,
  stored: number | undefined
): { gpa: number | null; gpaBasis: GpaBasis } {
  const calculated = calculateCumulativeGpa(attempts, courseMap);
  if (calculated) return { gpa: calculated.gpa, gpaBasis: { source: "grades", hours: calculated.hours, courses: calculated.courses } };
  return { gpa: typeof stored === "number" ? stored : null, gpaBasis: { source: "record" } };
}

export class AcademicHistoryService {
  constructor(
    private readonly users: UserRepository = userRepository,
    private readonly courses: CourseRepository = courseRepository,
    private readonly terms: TermRepository = termRepository,
    private readonly removals: MandatoryCourseRemovalRepository =
      mandatoryCourseRemovalRepository
  ) {}

  private async targetForRead(
    studentId: string,
    actor: IUserDocument | null,
    options: { allowNormalStudent?: boolean } = {}
  ) {
    assertActor(actor);
    const target = await this.users.findByStudentId(studentId);
    if (!target) throw new AcademicNotFoundError("Advising student not found");
    authorizeRead(actor, target, options);
    return { actor, target };
  }

  async getAcademicHistory(
    studentId: string,
    actor: IUserDocument | null,
    termId?: string,
    requestedPage = 1,
    pageSize = 10,
    section: CourseHistorySection = "current"
  ): Promise<AcademicHistoryResponse> {
    const { actor: authorizedActor, target } = await this.targetForRead(
      studentId,
      actor,
      { allowNormalStudent: true }
    );
    const { studentId: id, major, gpa, currentSemester, record } =
      requireStudentFields(target);

    const counts = {
      current: record.current.length,
      completed: record.completed.length,
      remaining: record.remaining.length,
    };
    const totalItems = counts[section];
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const start = (page - 1) * pageSize;
    const completedPage =
      section === "completed"
        ? record.completed.slice(start, start + pageSize)
        : [];
    const currentPage =
      section === "current"
        ? record.current.slice(start, start + pageSize)
        : [];
    const remainingPage =
      section === "remaining"
        ? record.remaining.slice(start, start + pageSize)
        : [];
    const mayViewMandatory =
      authorizedActor.role === "advisor" ||
      authorizedActor.role === "coordinator";
    const allCodes = [
      ...record.completed.map((attempt) => attempt.code),
      ...currentPage,
      ...remainingPage,
      ...(mayViewMandatory ? record.failed : []),
      ...(mayViewMandatory ? record.unattended : []),
    ];
    const courseDocs = await this.courses.findByCodes(allCodes);
    const courseMap = buildCourseMap(
      courseDocs.map((course) => course.toObject() as CourseCatalogueRecord)
    );

    const advisor = target.assignedAdvisorId
      ? await this.users.findById(target.assignedAdvisorId)
      : null;

    const mandatoryTermId =
      termId ??
      (mayViewMandatory
        ? (await this.terms.findAdvisingTerm())?._id.toString()
        : undefined);
    const approvedRemovals = mayViewMandatory && mandatoryTermId
      ? await this.removals.findApprovedCourseCodes(id, mandatoryTermId)
      : [];

    return {
      student: {
        studentId: id,
        fullName: target.fullName,
        major,
        ...(() => {
          const resolved = resolveGpa(record.completed, courseMap, gpa);
          return { gpa: resolved.gpa ?? gpa, gpaBasis: resolved.gpaBasis };
        })(),
        completedHours: record.completedHours,
        currentSemester,
        advisor: advisor
          ? { fullName: advisor.fullName, email: advisor.email }
          : null,
      },
      completed: completedPage.map((attempt) =>
        enrichCompletedCourse(attempt, courseMap)
      ),
      current: currentPage.map((code) => enrichCourse(code, courseMap)),
      remaining: remainingPage.map((code) =>
        enrichRemainingCourse(code, courseMap)
      ),
      mandatoryCandidates: mayViewMandatory
        ? buildMandatoryCandidates(
            record.failed,
            record.unattended,
            approvedRemovals,
            courseMap
          )
        : [],
      counts,
      pagination: {
        section,
        page,
        pageSize,
        totalItems,
        totalPages,
      },
    };
  }

  async getTranscript(
    studentId: string,
    requestedAcademicYear: string | undefined,
    actor: IUserDocument | null
  ): Promise<TranscriptResponse> {
    const { target } = await this.targetForRead(studentId, actor, {
      allowNormalStudent: true,
    });
    const { studentId: id, major, record } = requireStudentFields(target);
    const attendedYears = [
      ...new Set(record.completed.map((attempt) => attempt.academicYear)),
    ].sort((a, b) => b.localeCompare(a));
    const academicYear = requestedAcademicYear ?? attendedYears[0];

    if (!academicYear || !attendedYears.includes(academicYear)) {
      throw new AcademicNotFoundError(
        "No transcript exists for that academic year"
      );
    }

    const attempts = record.completed.filter(
      (attempt) => attempt.academicYear === academicYear
    );
    const courseDocs = await this.courses.findByCodes(
      record.completed.map((attempt) => attempt.code)
    );
    const courseMap = buildCourseMap(
      courseDocs.map((course) => course.toObject() as CourseCatalogueRecord)
    );

    return {
      student: { studentId: id, fullName: target.fullName, major, ...resolveGpa(record.completed, courseMap, target.gpa) },
      academicYear,
      attendedYears,
      seasons: groupTranscriptBySeason(
        record.completed,
        academicYear,
        courseMap
      ),
    };
  }

  /** Every attended year in one response, newest year first. */
  async getFullTranscript(studentId: string, actor: IUserDocument | null): Promise<FullTranscriptResponse> {
    const { target } = await this.targetForRead(studentId, actor, { allowNormalStudent: true });
    const { studentId: id, major, record } = requireStudentFields(target);
    const attendedYears = [...new Set(record.completed.map((attempt) => attempt.academicYear))]
      .sort((a, b) => b.localeCompare(a));
    if (attendedYears.length === 0) throw new AcademicNotFoundError("No transcript exists for that academic year");
    const courseDocs = await this.courses.findByCodes(record.completed.map((attempt) => attempt.code));
    const courseMap = buildCourseMap(courseDocs.map((course) => course.toObject() as CourseCatalogueRecord));
    return {
      student: { studentId: id, fullName: target.fullName, major, ...resolveGpa(record.completed, courseMap, target.gpa) },
      attendedYears,
      years: attendedYears.map((academicYear) => ({
        academicYear,
        seasons: groupTranscriptBySeason(record.completed, academicYear, courseMap),
      })),
    };
  }

  async getPreferences(
    studentId: string,
    actor: IUserDocument | null,
    requestedTermId?: string
  ): Promise<PreferencesResponse> {
    const { target } = await this.targetForRead(studentId, actor);
    if (!target.studentId) {
      throw new AcademicNotFoundError("Advising student not found");
    }
    const id = target.studentId;
    const preferences = target.preferences;
    const termId =
      requestedTermId ?? preferences?.term?.toString() ?? undefined;
    const term = termId
      ? await this.terms.findById(termId)
      : await this.terms.findAdvisingTerm();
    if (termId && !term) {
      throw new AcademicNotFoundError("Academic term not found");
    }
    const deadline = term?.advisingDeadline ?? null;
    const preferencesMatchTerm =
      !termId ||
      !preferences?.term ||
      preferences.term.toString() === termId;

    return {
      studentId: id,
      term: term?._id.toString() ?? null,
      termLabel: term ? `${term.season} ${term.academicYear}` : null,
      ranked: preferencesMatchTerm
        ? ((preferences?.ranked ?? []) as RankedPreference[])
        : [],
      note: preferencesMatchTerm ? (preferences?.note ?? "") : "",
      updatedAt:
        preferencesMatchTerm && preferences?.updatedAt
          ? preferences.updatedAt.toISOString()
          : null,
      advisingDeadline: deadline?.toISOString() ?? null,
      deadlinePassed: deadline ? isDeadlinePassed(deadline) : false,
    };
  }

  async updatePreferences(
    studentId: string,
    input: UpdatePreferencesInput,
    actor: IUserDocument | null,
    now = new Date()
  ): Promise<PreferencesResponse> {
    assertActor(actor);
    if (actor.role !== "advisingStudent" || actor.studentId !== studentId) {
      throw new AcademicAuthorizationError(
        "Only the advising student may update these preferences"
      );
    }

    const term = await this.terms.findById(input.termId);
    if (!term) throw new AcademicNotFoundError("Academic term not found");
    if (isDeadlinePassed(term.advisingDeadline, now)) {
      throw new AcademicDeadlineError(
        "The advising deadline has passed for this term"
      );
    }

    const updatedAt = now;
    const updated = await this.users.updatePreferences(studentId, {
      term: new Types.ObjectId(input.termId),
      ranked: input.ranked as RankedPreference[],
      note: input.note,
      updatedAt,
    });
    if (!updated) throw new AcademicNotFoundError("Advising student not found");

    return {
      studentId,
      term: input.termId,
      termLabel: `${term.season} ${term.academicYear}`,
      ranked: input.ranked as RankedPreference[],
      note: input.note,
      updatedAt: updatedAt.toISOString(),
      advisingDeadline: term.advisingDeadline.toISOString(),
      deadlinePassed: false,
    };
  }
}

export const academicHistoryService = new AcademicHistoryService();
