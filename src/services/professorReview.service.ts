import "server-only";
import type { IUserDocument } from "@/models/User";
import type { ProfessorReviewFields } from "@/models/ProfessorReview";
import { professorReviewRepository, type ProfessorReviewRepository } from "@/repositories/professorReview.repository";
import type {
  ModerationItem, OwnReview, ProfessorCourse, ProfessorEntry, PublishedReview, ReportReason, ReviewOption,
  ReviewPage, ReviewSummary, ReviewWorkspace,
} from "@/types/professorReview.types";
import { reviewWindow } from "@/utils/professorReviews";
import type { DirectoryQuery, ModerationInput, ProfileQuery, ReviewSubmission } from "@/validators/professorReview.validator";

const PAGE_SIZE = 12;
const EMPTY_SUMMARY: ReviewSummary = { reviewCount: 0, scoreCount: 0, average: null };

export class ProfessorReviewError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function signedIn(actor: IUserDocument | null) {
  if (!actor || actor.accountStatus !== "active") throw new ProfessorReviewError("Sign in to view lecture reviews.", 401);
  return actor;
}

function student(actor: IUserDocument | null) {
  const user = signedIn(actor);
  const { studentId } = user;
  if ((user.role !== "normalStudent" && user.role !== "advisingStudent") || !studentId) {
    throw new ProfessorReviewError("Only enrolled students can submit reviews.", 403);
  }
  return { user, studentId };
}

function moderator(actor: IUserDocument | null) {
  const user = signedIn(actor);
  if (user.role !== "coordinator" && user.role !== "administrator") {
    throw new ProfessorReviewError("This review queue is restricted to moderators.", 403);
  }
  return user;
}

function publicReview(row: ProfessorReviewFields, course?: ProfessorCourse): Omit<PublishedReview, "mine"> {
  return {
    id: row._id,
    course: course ?? { id: String(row.courseId), code: row.courseCode, title: row.courseTitle },
    term: { id: String(row.termId), label: row.termLabel },
    attendance: row.attendance,
    lectureScore: row.lectureScore,
    teachingTags: row.teachingTags,
    assessmentTags: row.assessmentTags,
    comment: row.comment,
  };
}

function summary(row?: ReviewSummary): ReviewSummary {
  return row ? { reviewCount: row.reviewCount, scoreCount: row.scoreCount, average: row.average } : EMPTY_SUMMARY;
}

function duplicate(error: unknown) {
  return error instanceof Error && "code" in error && error.code === 11000;
}

export class ProfessorReviewService {
  constructor(private readonly repository: ProfessorReviewRepository) {}

  private async directoryEntries(query: Pick<DirectoryQuery, "course" | "offeringTerm">) {
    const [offerings, reviewedCourses] = await Promise.all([
      this.repository.offerings({
        ...(query.course ? { courseCode: query.course } : {}),
        ...(query.offeringTerm ? { term: query.offeringTerm } : {}),
      }),
      query.offeringTerm ? [] : this.repository.reviewedCourses(undefined, query.course),
    ]);
    const entries = new Map<string, ProfessorEntry>();
    const courseIds = new Set<string>();
    for (const offering of offerings) {
      courseIds.add(offering.course.id);
      for (const { id, name } of offering.instructors) {
        const entry = entries.get(id) ?? { id, name, courses: [], ...EMPTY_SUMMARY };
        if (!entry.courses.some((course) => course.id === offering.course.id)) entry.courses.push(offering.course);
        entries.set(id, entry);
      }
    }
    for (const { professorId, name, course } of reviewedCourses) {
      courseIds.add(course.id);
      const entry = entries.get(professorId) ?? { id: professorId, name, courses: [], ...EMPTY_SUMMARY };
      if (!entry.courses.some((item) => item.id === course.id)) entry.courses.push(course);
      entries.set(professorId, entry);
    }
    const courseId = query.course && courseIds.size === 1 ? [...courseIds][0] : undefined;
    const scores = await this.repository.summaries(courseId ? { courseId } : {}, "professorId");
    const scoresByProfessor = new Map(scores.map((row) => [row._id, summary(row)]));
    return [...entries.values()].map((entry) => ({
      ...entry,
      ...scoresByProfessor.get(entry.id),
      courses: entry.courses.sort((a, b) => a.code.localeCompare(b.code)),
    }));
  }

  async directory(query: DirectoryQuery, actor: IUserDocument | null) {
    signedIn(actor);
    const entries = await this.directoryEntries(query);
    const terms = query.q.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = entries.filter((entry) => {
      const name = entry.name.toLowerCase();
      return terms.every((term) => name.includes(term)) || entry.courses.some((course) => {
        const searchable = `${name} ${course.code} ${course.code.replace(/\s/g, "")} ${course.title}`.toLowerCase();
        return terms.every((term) => searchable.includes(term));
      });
    });
    matches.sort((a, b) => {
      const delta = query.sort === "rating" ? (b.average ?? -1) - (a.average ?? -1)
        : query.sort === "reviews" ? b.reviewCount - a.reviewCount : 0;
      return delta || a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
    });
    return { entries: matches.slice((query.page - 1) * PAGE_SIZE, query.page * PAGE_SIZE), pageCount: Math.ceil(matches.length / PAGE_SIZE) };
  }

  async profile(id: string, query: ProfileQuery, actor: IUserDocument | null): Promise<ReviewPage> {
    const user = signedIn(actor);
    const [offerings, reviewedCourses] = await Promise.all([
      this.repository.offerings(), this.repository.reviewedCourses(id),
    ]);
    const courses = new Map<string, ProfessorEntry["courses"][number]>();
    let name = reviewedCourses[0]?.name;
    for (const { course } of reviewedCourses) courses.set(course.id, course);
    for (const offering of offerings) {
      const instructor = offering.instructors.find((entry) => entry.id === id);
      if (!instructor) continue;
      name = instructor.name;
      courses.set(offering.course.id, offering.course);
    }
    if (!name) throw new ProfessorReviewError("Professor not found.", 404);
    const sortedCourses = [...courses.values()].sort((a, b) => a.code.localeCompare(b.code));
    const course = query.course ? sortedCourses.find((entry) => entry.code === query.course) : null;
    if (query.course && !course) throw new ProfessorReviewError("This course isn’t listed for the professor.", 404);
    const filter = {
      professorId: id,
      courseId: course?.id,
      termId: query.term,
    };
    const [[rows, count, terms], [stats]] = await Promise.all([
      this.repository.published(filter, query.page, PAGE_SIZE),
      this.repository.summaries(filter, null),
    ]);
    return {
      professor: { id, name, courses: sortedCourses, ...summary(stats) },
      course: course ?? null,
      summary: summary(stats),
      terms: terms.map((term) => ({ id: String(term._id), label: term.label })).sort((a, b) => b.label.localeCompare(a.label)),
      reviews: rows.map((row) => ({ ...publicReview(row, courses.get(String(row.courseId))), mine: String(row.authorId) === String(user._id) })),
      pageCount: Math.ceil(count / PAGE_SIZE),
    };
  }

  private async eligibleOfferings(user: IUserDocument, studentId: string, input?: ReviewSubmission) {
    const pairs = await this.repository.enrollmentFilter(studentId, user.academicRecord?.completed ?? []);
    if (pairs.length === 0) return [];
    return this.repository.offerings({
      $or: pairs,
      ...(input ? { courseId: input.courseId, term: input.termId } : {}),
    });
  }

  async workspace(actor: IUserDocument | null, now = new Date()): Promise<ReviewWorkspace> {
    const { user, studentId } = student(actor);
    const [offerings, rows] = await Promise.all([
      this.eligibleOfferings(user, studentId), this.repository.own(String(user._id)),
    ]);
    const options: ReviewOption[] = offerings.flatMap((offering) => offering.instructors.map((instructor) => ({
      professorId: instructor.id,
      professorName: instructor.name,
      course: offering.course,
      term: offering.term,
      ...reviewWindow(offering.teachingEnd, now),
    })));
    const courses = await this.repository.coursesById(rows.map((row) => row.courseId));
    options.sort((a, b) => (b.opensOn ?? "").localeCompare(a.opensOn ?? "") ||
      a.course.code.localeCompare(b.course.code) || a.professorName.localeCompare(b.professorName));
    const reviews: OwnReview[] = rows.flatMap((row) => row.status === "deleted" ? [] : [{
      ...publicReview(row, courses.get(String(row.courseId))), mine: true, professorId: row.professorId, professorName: row.professorName, status: row.status,
    }]);
    return { options, reviews };
  }

  async submit(input: ReviewSubmission, actor: IUserDocument | null, reviewId?: string, now = new Date()) {
    const { user, studentId } = student(actor);
    const [offering] = await this.eligibleOfferings(user, studentId, input);
    const instructor = offering?.instructors.find(({ id }) => id === input.professorId);
    if (!offering || !instructor) {
      throw new ProfessorReviewError("Choose an instructor from a published offering you were enrolled in.", 422);
    }
    if (!reviewWindow(offering.teachingEnd, now).isOpen) {
      throw new ProfessorReviewError("Reviews open after the last teaching day in Cairo.", 422);
    }
    const { attendance, lectureScore, teachingTags, assessmentTags, comment } = input;
    const data = {
      professorId: instructor.id,
      professorName: instructor.name,
      courseId: offering.course.id,
      courseCode: offering.course.code,
      courseTitle: offering.course.title,
      termId: offering.term.id,
      termLabel: offering.term.label,
      authorId: String(user._id),
      attendance, lectureScore, teachingTags, assessmentTags, comment,
    };
    if (reviewId) {
      const updated = await this.repository.edit(reviewId, data);
      if (!updated) throw new ProfessorReviewError("Review not found or unavailable to edit.", 404);
      return { id: reviewId };
    }
    try {
      return { id: await this.repository.create(data, instructor) };
    } catch (error) {
      if (duplicate(error)) throw new ProfessorReviewError("You already reviewed this professor for this course.", 409);
      throw error;
    }
  }

  async remove(id: string, actor: IUserDocument | null) {
    const { user } = student(actor);
    if (!await this.repository.remove(id, String(user._id))) {
      throw new ProfessorReviewError("Review not found.", 404);
    }
    return { id };
  }

  async report(id: string, reason: ReportReason, actor: IUserDocument | null) {
    const user = signedIn(actor);
    try {
      if (!await this.repository.report(id, String(user._id), reason)) {
        throw new ProfessorReviewError("This review is unavailable to report.", 404);
      }
    } catch (error) {
      if (duplicate(error)) throw new ProfessorReviewError("You’ve already reported this review.", 409);
      throw error;
    }
    return { id };
  }

  async queue(page: number, actor: IUserDocument | null) {
    moderator(actor);
    const { rows, pending, count } = await this.repository.moderationQueue(page, PAGE_SIZE);
    const items: ModerationItem[] = rows.flatMap((row) => row.status === "deleted" ? [] : [{
      review: publicReview(row),
      status: row.status,
      professorName: row.professorName,
      reason: row.moderation?.at(-1)?.reason ?? "",
      reports: pending.filter((report) => report.reviewId === row._id).map((report) => ({ id: report._id, reason: report.reason })),
    }]);
    return { items, pageCount: Math.ceil(count / PAGE_SIZE) };
  }

  async moderate(id: string, input: ModerationInput, actor: IUserDocument | null) {
    const user = moderator(actor);
    if (!await this.repository.moderate(id, input, String(user._id))) {
      throw new ProfessorReviewError("The review or report changed. Refresh the queue and try again.", 409);
    }
    return { id };
  }
}

export const professorReviewService = new ProfessorReviewService(professorReviewRepository);
