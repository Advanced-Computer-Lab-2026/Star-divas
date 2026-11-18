import "server-only";
import { coordinatorNotificationRepository } from "./coordinatorNotification.repository";
import { studentNotificationRepository } from "./studentNotification.repository";
import mongoose, { Types, type ClientSession } from "mongoose";
import { connectToDatabase, getDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { Term } from "@/models/Term";
import { Course } from "@/models/Course";
import { CourseOffering } from "@/models/CourseOffering";
import { GraduationPlanModel } from "@/models/GraduationPlan";
import { ExitExamRequestModel } from "@/models/ExitExamRequest";
import { GRADUATION_PAGE_SIZE } from "@/constants/graduation";
import { cairoDateRange } from "@/utils/extraHoursFinancialRecords.utils";
import type { ExitExamCandidate, GraduationRepository, GraduationScope, GraduationQuery, GraduationPlan, ExitExamRequest, GraduationSnapshot, GraduationPerson } from "@/types/graduation.types";

// JSON serialization converts only selected feature documents; user credentials are never projected.
function serialize<T>(value: unknown): T {
  return JSON.parse(JSON.stringify(value, (key, item) => key === "_id" ? String(item) : item)) as T;
}
function record<T>(value: unknown): T {
  const plain = serialize<Record<string, unknown>>(value);
  const { _id, ...rest } = plain;
  return { ...rest, id: String(_id) } as T;
}
const oid = (id: string) => new Types.ObjectId(id);
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export class MongoGraduationRepository implements GraduationRepository {
  constructor(private readonly session: ClientSession | null = null) {}

  async planningTerms() {
    await connectToDatabase();
    const terms = await Term.find().select("academicYear season termStart termEnd advisingDeadline").session(this.session).lean();
    return terms.map(term => ({ id: String(term._id), academicYear: term.academicYear, season: term.season,
      termStart: term.termStart.toISOString().slice(0, 10), termEnd: term.termEnd.toISOString().slice(0, 10), advisingDeadline: term.advisingDeadline.toISOString().slice(0, 10) }));
  }
  async exitCandidates(query: Pick<GraduationQuery, "page" | "search">, termId: string) {
    await connectToDatabase();
    const search = query.search;
    const [result] = await User.aggregate<{ entries: ExitExamCandidate[]; total: { count: number }[] }>([
      { $match: { role: "advisingStudent", accountStatus: "active", currentSemester: { $type: "number", $gte: 1 }, gpa: { $type: "number" },
        ...(search ? { $or: ["studentId", "fullName", "email"].map(field => ({ [field]: new RegExp(escapeRegex(search), "i") })) } : {}) } },
      { $set: { failedCodes: { $setUnion: [{ $ifNull: ["$academicRecord.failed", []] }, []] } } },
      { $match: { $expr: { $and: [{ $eq: [{ $size: "$failedCodes" }, 1] }, { $eq: [{ $mod: ["$currentSemester", 1] }, 0] }] } } },
      { $lookup: { from: "courses", localField: "failedCodes", foreignField: "code", as: "failedCourse" } },
      { $match: { "failedCourse.0": { $exists: true } } },
      { $lookup: { from: "exit_exam_requests", let: { student: "$studentId", course: { $arrayElemAt: ["$failedCodes", 0] } }, pipeline: [
        { $match: { term: oid(termId), status: { $in: ["pending", "approved"] }, $expr: { $and: [{ $eq: ["$studentId", "$$student"] }, { $eq: ["$courseCode", "$$course"] }] } } },
        { $limit: 1 }, { $project: { _id: 1 } },
      ], as: "existingExit" } },
      { $match: { "existingExit.0": { $exists: false } } },
      { $facet: {
        entries: [{ $sort: { fullName: 1, studentId: 1 } }, { $skip: (query.page - 1) * GRADUATION_PAGE_SIZE }, { $limit: GRADUATION_PAGE_SIZE },
          { $project: { _id: 0, studentId: 1, fullName: 1, email: 1, major: 1, courseCode: { $arrayElemAt: ["$failedCodes", 0] } } }],
        total: [{ $count: "count" }],
      } },
    ]).session(this.session);
    return { entries: result?.entries ?? [], total: result?.total[0]?.count ?? 0 };
  }

  async transaction<T>(work: (store: MongoGraduationRepository) => Promise<T>): Promise<T> {
    await connectToDatabase();
    await coordinatorNotificationRepository.prepare();
    return mongoose.connection.transaction(session => work(new MongoGraduationRepository(session)));
  }

  async account(id: string): Promise<GraduationPerson | null> {
    await connectToDatabase();
    const user = await User.findById(id).select("_id role accountStatus inAdvisingSystem studentId fullName email").session(this.session).lean();
    return user ? { userId: String(user._id), role: user.role, accountStatus: user.accountStatus,
      inAdvisingSystem: user.inAdvisingSystem, studentId: user.studentId, fullName: user.fullName, email: user.email } : null;
  }

  async snapshot(studentId: string): Promise<GraduationSnapshot> {
    const database = await getDatabase();
    // Transactional reads stay sequential: the MongoDB driver does not support parallel work on one session.
    const student = await User.findOne({ studentId, role: "advisingStudent", accountStatus: "active" })
      .select("studentId fullName currentSemester gpa academicStanding academicRecord").session(this.session).lean();
    const terms = await Term.find().select("academicYear season termStart termEnd advisingDeadline").session(this.session).lean();
    const codes = [...new Set([...(student?.academicRecord?.remaining ?? []), ...(student?.academicRecord?.failed ?? []), ...(student?.academicRecord?.unattended ?? [])])];
    const courses = await Course.find({ code: { $in: codes } }).select("code title creditHours prerequisites offeringSeasons").session(this.session).lean();
    const published = await CourseOffering.find({ courseCode: { $in: codes }, isPublished: true })
      .select("term courseCode").session(this.session).lean();
    const approvals = await database.collection("extra_hours_requests").find({ studentId, coordinatorDecision: "approved", settlementStatus: { $nin: ["refunded", "cancelled"] } },
      { projection: { term: 1, requestedHours: 1, "courses.code": 1 }, session: this.session ?? undefined }).toArray();
    const exits = await ExitExamRequestModel.find({ studentId }).session(this.session).lean();
    return {
      student: student?.academicRecord ? serialize<GraduationSnapshot["student"]>(student) : null,
      terms: terms.map(term => ({ id: String(term._id), academicYear: term.academicYear, season: term.season,
        termStart: term.termStart.toISOString().slice(0, 10), termEnd: term.termEnd.toISOString().slice(0, 10), advisingDeadline: term.advisingDeadline.toISOString().slice(0, 10) })),
      courses: serialize(courses), published: published.map(item => ({ term: String(item.term), courseCode: item.courseCode })),
      approvals: approvals.filter(item => Number.isFinite(item.requestedHours) && item.requestedHours > 0).map(item => ({ term: String(item.term), requestedHours: item.requestedHours, courses: (item.courses ?? []).map((course: { code: string }) => course.code) })),
      exits: exits.map(item => record<ExitExamRequest>(item)),
    };
  }

  async plan(id: string): Promise<GraduationPlan | null> {
    await connectToDatabase();
    const row = await GraduationPlanModel.findById(id).session(this.session).lean();
    return row ? (await this.summaries([record<GraduationPlan>(row)]))[0] : null;
  }
  async exit(id: string): Promise<ExitExamRequest | null> {
    await connectToDatabase();
    const row = await ExitExamRequestModel.findById(id).session(this.session).lean();
    return row ? (await this.summaries([record<ExitExamRequest>(row)]))[0] : null;
  }
  async planForStudent(studentId: string): Promise<GraduationPlan | null> {
    await connectToDatabase();
    const row = await GraduationPlanModel.findOne({ studentId }).session(this.session).lean();
    return row ? record<GraduationPlan>(row) : null;
  }
  private async summaries<T extends { studentId: string; advisorId: string }>(rows: T[]): Promise<T[]> {
    if (!rows.length) return rows;
    const people = await User.find({ $or: [{ studentId: { $in: rows.map(row => row.studentId) } }, { _id: { $in: rows.map(row => oid(row.advisorId)) } }] })
      .select("studentId fullName email").session(this.session).lean();
    return rows.map(row => ({ ...row, studentName: people.find(person => person.studentId === row.studentId)?.fullName ?? row.studentId,
      advisorName: people.find(person => String(person._id) === row.advisorId)?.fullName ?? "Previous advisor",
      advisorEmail: people.find(person => String(person._id) === row.advisorId)?.email ?? "" }));
  }

  private async filter(scope: GraduationScope, query: GraduationQuery, studentSearch = false, includeAdvisorName = false) {
    const conditions: Record<string, unknown>[] = [];
    if (scope.advisorId) conditions.push({ advisorId: oid(scope.advisorId) });
    if (scope.studentId) conditions.push({ studentId: scope.studentId });
    if (scope.submittedOnly) conditions.push({ status: { $in: ["submitted", "accepted"] } });
    if (scope.acceptedOnly) conditions.push({ status: "accepted" });
    if (query.status) conditions.push({ status: query.status });
    if (query.studentId) conditions.push({ studentId: query.studentId });
    if (query.advisorId) conditions.push({ advisorId: oid(query.advisorId) });
    const submittedAt = cairoDateRange(query.fromDate, query.toDate);
    if (submittedAt) conditions.push({ submittedAt });
    if (includeAdvisorName && query.advisorName) {
      const advisors = await User.find({ role: "advisor", fullName: new RegExp(escapeRegex(query.advisorName), "i") }).select("_id").session(this.session).lean();
      conditions.push({ advisorId: { $in: advisors.map(advisor => advisor._id) } });
    }
    if (query.search) {
      const literal = new RegExp(escapeRegex(query.search ?? ""), "i");
      if (studentSearch) {
        const students = await User.find({ role: { $in: ["advisingStudent", "normalStudent"] }, $or: [{ fullName: literal }, { email: literal }] }).select("studentId").session(this.session).lean();
        const matches: Record<string, unknown>[] = [{ studentId: literal }, { studentId: { $in: students.map(student => student.studentId).filter(Boolean) } }];
        conditions.push({ $or: matches });
      } else {
        const advisors = await User.find({ role: "advisor", $or: [{ fullName: literal }, { email: literal }] }).select("_id").session(this.session).lean();
        conditions.push({ $or: [{ studentId: literal }, { advisorId: { $in: advisors.map(advisor => advisor._id) } }] });
      }
    }
    return conditions.length ? { $and: conditions } : {};
  }
  async plans(scope: GraduationScope, query: GraduationQuery) {
    await connectToDatabase();
    const filter = await this.filter(scope, query, Boolean(scope.advisorId));
    const total = await GraduationPlanModel.countDocuments(filter).session(this.session);
    const rows = await GraduationPlanModel.find(filter).sort({ submittedAt: -1, _id: -1 }).skip((query.page - 1) * GRADUATION_PAGE_SIZE).limit(GRADUATION_PAGE_SIZE).session(this.session).lean();
    return { total, entries: await this.summaries(rows.map(row => record<GraduationPlan>(row))) };
  }
  async exits(scope: GraduationScope, query: GraduationQuery) {
    await connectToDatabase();
    const filter = await this.filter(scope, query, true, !scope.advisorId && !scope.studentId);
    const total = await ExitExamRequestModel.countDocuments(filter).session(this.session);
    const rows = await ExitExamRequestModel.find(filter).sort({ submittedAt: -1, _id: -1 }).skip((query.page - 1) * GRADUATION_PAGE_SIZE).limit(GRADUATION_PAGE_SIZE).session(this.session).lean();
    return { total, entries: await this.summaries(rows.map(row => record<ExitExamRequest>(row))) };
  }
  async insertPlan(plan: Omit<GraduationPlan, "id">) {
    await connectToDatabase();
    const [row] = await GraduationPlanModel.create([plan], { session: this.session });
    return record<GraduationPlan>(row.toObject());
  }
  async updatePlan(plan: GraduationPlan, status: GraduationPlan["status"], version: number) {
    await connectToDatabase();
    const { id, studentName: _s, advisorName: _a, advisorEmail: _e, ...fields } = plan;
    void _s; void _a; void _e;
    const row = await GraduationPlanModel.findOneAndUpdate({ _id: id, status, version }, { $set: { ...fields, version: version + 1 } }, { returnDocument: "after", runValidators: true, session: this.session }).lean();
    if (row && status !== row.status) {
      if (!this.session) throw new Error("Graduation notification requires the domain transaction.");
      if (row.status === "submitted") await coordinatorNotificationRepository.publish({ event: "graduationPlanSubmitted", studentId: row.studentId, entityId: String(row._id), revision: row.version }, this.session);
      if (status === "submitted" && (row.status === "accepted" || row.status === "privateDraft")) {
        await studentNotificationRepository.publish({ event: row.status === "accepted" ? "graduationPlanAccepted" : "graduationPlanRejected", studentId: row.studentId, entityId: String(row._id), revision: row.version }, this.session);
      }
    }
    return row ? record<GraduationPlan>(row) : null;
  }
  async deletePlan(id: string, advisorId: string, version: number) {
    await connectToDatabase();
    const result = await GraduationPlanModel.deleteOne({ _id: id, advisorId: oid(advisorId), status: "privateDraft", version }).session(this.session);
    return result.deletedCount === 1;
  }
  async insertExit(request: Omit<ExitExamRequest, "id">) {
    await connectToDatabase();
    const [row] = await ExitExamRequestModel.create([request], { session: this.session });
    if (!this.session) throw new Error("Exit-exam notification requires the domain transaction.");
    await coordinatorNotificationRepository.publish({ event: "exitExamRequested", studentId: row.studentId, entityId: String(row._id), revision: row.version }, this.session);
    return record<ExitExamRequest>(row.toObject());
  }
  async updateExit(request: ExitExamRequest, version: number) {
    await connectToDatabase();
    const row = await ExitExamRequestModel.findOneAndUpdate({ _id: request.id, status: "pending", version }, { $set: { status: request.status, coordinatorNote: request.coordinatorNote,
      resolvedBy: request.resolvedBy, resolvedAt: request.resolvedAt, version: version + 1 } }, { returnDocument: "after", runValidators: true, session: this.session }).lean();
    if (row && (row.status === "approved" || row.status === "rejected")) {
      if (!this.session) throw new Error("Exit-exam notification requires the domain transaction.");
      await studentNotificationRepository.publish({ event: row.status === "approved" ? "exitExamApproved" : "exitExamRejected", studentId: row.studentId, entityId: String(row._id), revision: row.version }, this.session);
    }
    return row ? record<ExitExamRequest>(row) : null;
  }
}
