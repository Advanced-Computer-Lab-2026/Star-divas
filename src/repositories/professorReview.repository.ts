import "server-only";
import { randomUUID } from "node:crypto";
import { Types } from "mongoose";
import { TERM_SEASONS, type TermSeason } from "@/constants";
import { connectToDatabase } from "@/lib/db";
import { Course } from "@/models/Course";
import { CourseOffering } from "@/models/CourseOffering";
import { Professor } from "@/models/Professor";
import { ProfessorReview, type ProfessorReviewFields } from "@/models/ProfessorReview";
import { ProfessorReviewReport } from "@/models/ProfessorReviewReport";
import { Schedule } from "@/models/Schedule";
import { Term } from "@/models/Term";
import type { CompletedCourseAttempt } from "@/types/academicHistory.types";
import type { ReportReason } from "@/types/professorReview.types";
import type { ModerationInput } from "@/validators/professorReview.validator";
import { instructorDisplayName, instructorId, normalizeInstructor } from "@/utils/professorReviews";

const REVIEW_FIELDS = "_id professorId professorName courseId courseCode courseTitle termId termLabel authorId attendance lectureScore teachingTags assessmentTags comment status";
type ReviewFilter = { professorId?: string; courseId?: string; termId?: string };
type ReviewData = Omit<ProfessorReviewFields,
  "_id" | "status" | "createdAt" | "updatedAt" | "moderation" | "authorId" | "courseId" | "termId"
> & { authorId: string; courseId: string; termId: string };
type OfferingFilter = {
  term?: string;
  courseCode?: string;
  courseId?: string;
  $or?: { term: Types.ObjectId; courseCode: string }[];
};

function publishedFilter({ professorId, courseId, termId }: ReviewFilter) {
  return {
    status: "published" as const,
    ...(professorId ? { professorId } : {}),
    ...(courseId ? { courseId: new Types.ObjectId(courseId) } : {}),
    ...(termId ? { termId: new Types.ObjectId(termId) } : {}),
  };
}

export class ProfessorReviewRepository {
  private indexes: Promise<unknown> | undefined;

  private ensureIndexes() {
    this.indexes ??= Promise.all([Professor.createIndexes(), ProfessorReview.createIndexes(), ProfessorReviewReport.createIndexes()])
      .catch((error: unknown) => { this.indexes = undefined; throw error; });
    return this.indexes;
  }

  async offerings(filter: OfferingFilter = {}) {
    await connectToDatabase();
    const [offerings, professors] = await Promise.all([
      CourseOffering.find({ ...filter, isPublished: true, "instructors.0": { $exists: true } })
        .select("courseId term instructors").sort({ _id: 1 }).lean().exec(),
      Professor.find().select("_id displayName aliases").lean().exec(),
    ]);
    const aliases = new Map(professors.flatMap((professor) =>
      professor.aliases.map((alias) => [normalizeInstructor(alias), professor] as const)));
    const [courses, terms] = await Promise.all([
      Course.find({ _id: { $in: offerings.map((offering) => offering.courseId) } }).select("code title").lean().exec(),
      Term.find({ _id: { $in: offerings.map((offering) => offering.term) } })
        .select("academicYear season teachingEnd").lean().exec(),
    ]);
    const courseMap = new Map(courses.map((course) => [String(course._id), course]));
    const termMap = new Map(terms.map((term) => [String(term._id), term]));

    return offerings.flatMap((offering) => {
      const course = courseMap.get(String(offering.courseId));
      const term = termMap.get(String(offering.term));
      if (!course || !term) return [];
      const instructors = new Map<string, { id: string; name: string; alias: string }>();
      for (const listed of offering.instructors) {
        const alias = normalizeInstructor(listed);
        if (!alias) continue;
        const canonical = aliases.get(alias);
        const id = canonical?._id ?? instructorId(alias);
        instructors.set(id, { id, name: canonical?.displayName ?? instructorDisplayName(listed), alias });
      }
      return [{
        course: { id: String(course._id), code: course.code, title: course.title },
        term: { id: String(term._id), label: `${term.season} ${term.academicYear}` },
        teachingEnd: term.teachingEnd,
        instructors: [...instructors.values()],
      }];
    });
  }

  async enrollmentFilter(studentId: string, completed: CompletedCourseAttempt[]) {
    await connectToDatabase();
    const academicTerms = new Map<string, { academicYear: string; season: TermSeason }>();
    for (const { academicYear, season } of completed) {
      const termSeason = TERM_SEASONS.find((value) => value === season);
      if (termSeason) academicTerms.set(`${academicYear}:${season}`, { academicYear, season: termSeason });
    }
    const [schedules, terms] = await Promise.all([
      Schedule.find({ studentId, status: "processed" }).select("term assignedSlots.courseCode").lean().exec(),
      academicTerms.size
        ? Term.find({ $or: [...academicTerms.values()] }).select("academicYear season").lean().exec()
        : [],
    ]);
    const termIds = new Map(terms.map((term) => [`${term.academicYear}:${term.season}`, term._id]));
    const pairs = new Map<string, { term: Types.ObjectId; courseCode: string }>();
    for (const { code, academicYear, season } of completed) {
      const term = termIds.get(`${academicYear}:${season}`);
      if (term) pairs.set(`${term}:${code}`, { courseCode: code, term });
    }
    for (const schedule of schedules) {
      for (const { courseCode } of schedule.assignedSlots ?? []) {
        pairs.set(`${schedule.term}:${courseCode}`, { courseCode, term: schedule.term });
      }
    }
    return [...pairs.values()];
  }

  async summaries(filter: ReviewFilter, group: "professorId" | null) {
    await connectToDatabase();
    return ProfessorReview.aggregate<{
      _id: string | null; reviewCount: number; scoreCount: number; average: number | null;
    }>([
      { $match: publishedFilter(filter) },
      { $group: {
        _id: group ? `$${group}` : null,
        reviewCount: { $sum: 1 },
        scoreCount: { $sum: { $cond: [{ $isNumber: "$lectureScore" }, 1, 0] } },
        average: { $avg: "$lectureScore" },
      } },
    ]).exec();
  }

  async reviewedCourses(professorId?: string, courseCode?: string) {
    await connectToDatabase();
    return ProfessorReview.aggregate<{
      professorId: string;
      name: string;
      course: { id: string; code: string; title: string };
    }>([
      { $match: { status: "published", ...(professorId ? { professorId } : {}) } },
      { $group: {
        _id: { professorId: "$professorId", courseId: "$courseId" },
        name: { $first: "$professorName" },
        snapshotCode: { $first: "$courseCode" },
        snapshotTitle: { $first: "$courseTitle" },
      } },
      { $lookup: { from: Course.collection.name, localField: "_id.courseId", foreignField: "_id", as: "catalogue" } },
      { $project: {
        _id: 0, professorId: "$_id.professorId", name: 1,
        course: {
          id: { $toString: "$_id.courseId" },
          code: { $ifNull: [{ $first: "$catalogue.code" }, "$snapshotCode"] },
          title: { $ifNull: [{ $first: "$catalogue.title" }, "$snapshotTitle"] },
        },
      } },
      ...(courseCode ? [{ $match: { "course.code": courseCode } }] : []),
    ]).exec();
  }

  async coursesById(ids: Types.ObjectId[]) {
    await connectToDatabase();
    const courses = await Course.find({ _id: { $in: ids } }).select("code title").lean().exec();
    return new Map(courses.map((row) => [String(row._id), { id: String(row._id), code: row.code, title: row.title }]));
  }

  async published(query: ReviewFilter, page: number, limit: number) {
    await connectToDatabase();
    const filter = publishedFilter(query);
    const termFilter = publishedFilter({ ...query, termId: undefined });
    return Promise.all([
      ProfessorReview.find(filter).select(REVIEW_FIELDS).sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit).limit(limit).lean().exec(),
      ProfessorReview.countDocuments(filter).exec(),
      ProfessorReview.aggregate<{ _id: Types.ObjectId; label: string }>([
        { $match: termFilter },
        { $group: { _id: "$termId", label: { $first: "$termLabel" } } },
      ]).exec(),
    ]);
  }

  async own(authorId: string) {
    await connectToDatabase();
    return ProfessorReview.find({ authorId, status: { $ne: "deleted" } }).select(REVIEW_FIELDS)
      .sort({ updatedAt: -1 }).lean().exec();
  }

  async create(data: ReviewData, instructor: { id: string; name: string; alias: string }) {
    await connectToDatabase();
    await this.ensureIndexes();
    await Professor.updateOne({ _id: instructor.id }, {
      $setOnInsert: { displayName: instructor.name, aliases: [instructor.alias] },
    }, { upsert: true });
    const review = await ProfessorReview.create({ ...data, _id: randomUUID() });
    return review._id;
  }

  async edit(id: string, data: ReviewData) {
    await connectToDatabase();
    return ProfessorReview.findOneAndUpdate({
      _id: id, authorId: data.authorId, professorId: data.professorId, courseId: data.courseId,
      status: { $in: ["published", "hidden"] },
    }, { $set: data }, { runValidators: true });
  }

  async remove(id: string, authorId: string) {
    await connectToDatabase();
    return ProfessorReview.findOneAndUpdate({ _id: id, authorId, status: { $ne: "deleted" } }, {
      $set: { status: "deleted", comment: "", lectureScore: null, teachingTags: [], assessmentTags: [] },
      $unset: { authorId: 1, attendance: 1 },
    });
  }

  async report(id: string, reporterId: string, reason: ReportReason) {
    await connectToDatabase();
    await this.ensureIndexes();
    const review = await ProfessorReview.findOne({ _id: id, status: "published" }).select("authorId").lean().exec();
    if (!review || String(review.authorId) === String(reporterId)) return false;
    await ProfessorReviewReport.create({ _id: randomUUID(), reviewId: id, reporterId, reason });
    return true;
  }

  async moderationQueue(page: number, limit: number) {
    await connectToDatabase();
    const queue = await ProfessorReview.aggregate<{ rows: ProfessorReviewFields[]; total: { count: number }[] }>([
      { $match: { status: { $in: ["published", "hidden"] } } },
      { $lookup: {
        from: ProfessorReviewReport.collection.name,
        localField: "_id",
        foreignField: "reviewId",
        pipeline: [{ $match: { status: "pending" } }, { $limit: 1 }, { $project: { _id: 1 } }],
        as: "pending",
      } },
      { $match: { $or: [{ status: "hidden" }, { "pending.0": { $exists: true } }] } },
      { $facet: {
        rows: [
          { $sort: { updatedAt: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit },
          { $project: { authorId: 0, createdAt: 0, updatedAt: 0, "moderation.by": 0, "moderation.at": 0 } },
        ],
        total: [{ $count: "count" }],
      } },
    ]).exec();
    const rows = queue[0]?.rows ?? [];
    const pending = await ProfessorReviewReport.find({ reviewId: { $in: rows.map((row) => row._id) }, status: "pending" })
      .select("_id reviewId reason").lean().exec();
    return { rows, pending, count: queue[0]?.total[0]?.count ?? 0 };
  }

  async moderate(id: string, input: ModerationInput, by: string) {
    const mongoose = await connectToDatabase();
    const session = await mongoose.startSession();
    try {
      return await session.withTransaction(async () => {
        const status = input.action === "hide" ? "published" : "hidden";
        const filter = input.action === "dismiss" ? { $in: ["published", "hidden"] as const } : status;
        if (input.action === "dismiss" && !await ProfessorReviewReport.exists({ reviewId: id, status: "pending" }).session(session)) {
          return false;
        }
        const result = await ProfessorReview.updateOne({ _id: id, status: filter }, {
          $push: { moderation: { ...input, by, at: new Date() } },
          ...(input.action === "dismiss" ? {} : {
            $set: { status: input.action === "hide" ? "hidden" : "published" },
          }),
        }, { session });
        if (result.matchedCount === 0) return false;
        await ProfessorReviewReport.updateMany({ reviewId: id, status: "pending" }, { $set: { status: "resolved" } }, { session });
        return true;
      });
    } finally {
      await session.endSession();
    }
  }
}

export const professorReviewRepository = new ProfessorReviewRepository();
