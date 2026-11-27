import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import type { AdvisingStudentQuery } from "@/validators/advisor.validator";
import type { AdvisorActor, AdvisingWorkflowSnapshot } from "@/types/advisor.types";
import { AdvisorEmail } from "@/models/AdvisorEmail";
import { AdvisorError } from "@/services/advisor.errors";
import type { WorkflowEvent } from "@/services/student-workflow";
import { assignmentNotifications, membershipNotification } from "@/utils/advisingNotification.utils";

// Explicit projections prevent exposing credentials and private preferences.
const directoryFields = "fullName email studentId major currentSemester assignedAdvisorId workflowStatus blockingStep workflowUpdatedAt advisingReason accountStatus";
const advisorFields = "fullName email inAdvisingSystem accountStatus";

export class AdvisorRepository {
  async studentWorkflowHistory(studentId: string, selectedTermId?: string): Promise<AdvisingWorkflowSnapshot[]> {
    const connection = await connectToDatabase();
    const references = await Promise.all([
      ...["schedules", "slot_change_requests", "mandatory_course_removal_requests", "extra_hours_requests", "exit_exam_requests"].map(collection =>
        connection.connection.collection(collection).distinct("term", { studentId })),
      connection.connection.collection("graduation_plans").distinct("terms.term", { studentId }),
    ]);
    const ids = new Set(references.flat().filter(Boolean).map(id => String(id)));
    if (selectedTermId) ids.add(selectedTermId);
    if (!ids.size) {
      const current = await this.currentTerm();
      if (current) ids.add(String(current._id));
    }
    const terms = await connection.connection.collection("terms")
      .find({ _id: { $in: [...ids].map(id => new Types.ObjectId(id)) } }).toArray();
    terms.sort((a, b) => new Date(b.termStart).getTime() - new Date(a.termStart).getTime());
    const snapshots = await Promise.all(terms.map(async term =>
      (await this.workflowSnapshots([studentId], String(term._id))).get(studentId)));
    return snapshots.filter((snapshot): snapshot is AdvisingWorkflowSnapshot => !!snapshot);
  }
  async currentTerm() {
    const connection = await connectToDatabase();
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    return connection.connection.collection("terms").findOne({ $or: [
        { termStart: { $lte: now }, termEnd: { $gte: now } },
        { termStart: { $lte: today }, termEnd: { $gte: today } },
      ] }, { sort: { termStart: -1 } });
  }

  async workflowSnapshots(studentIds: string[], termId?: string): Promise<Map<string, AdvisingWorkflowSnapshot>> {
    const connection = await connectToDatabase();
    const snapshots = new Map(studentIds.map(id => [id, { studentType: "advisingStudent" as const }]));
    if (!studentIds.length) return snapshots;
    const term = termId ? await connection.connection.collection("terms").findOne({ _id: new Types.ObjectId(termId) }) : await this.currentTerm();
    if (!term) return snapshots;
    const query = { studentId: { $in: studentIds }, term: term._id };
    const [schedules, slots, removals, extraHours, exitExams, plans] = await Promise.all([
      connection.connection.collection("schedules").find(query).sort({ updatedAt: -1 }).toArray(),
      connection.connection.collection("slot_change_requests").find(query).toArray(),
      connection.connection.collection("mandatory_course_removal_requests").find(query).toArray(),
      connection.connection.collection("extra_hours_requests").find(query).toArray(),
      connection.connection.collection("exit_exam_requests").find(query).toArray(),
      connection.connection.collection("graduation_plans").find({ studentId: { $in: studentIds }, "terms.term": term._id }).toArray(),
    ]);
    const result = new Map<string, AdvisingWorkflowSnapshot>();
    for (const id of studentIds) {
      const schedule = schedules.find(record => record.studentId === id);
      const extra = extraHours.filter(record => record.studentId === id).map(record => ({ ...record, status: record.coordinatorDecision === "pending" ? "pending" : record.settlementStatus })) as WorkflowEvent[];
      result.set(id, {
        studentType: "advisingStudent",
        academicTerm: { id: String(term._id), academicYear: String(term.academicYear), season: String(term.season) },
        pendingRequestTypes: [
          ...(slots.some(record => record.studentId === id && record.status === "pending") ? ["slotChange"] : []),
          ...(removals.some(record => record.studentId === id && record.status === "pending") ? ["mandatoryCourseRemoval"] : []),
          ...(extraHours.some(record => record.studentId === id && record.coordinatorDecision === "pending") ? ["extraHours"] : []),
          ...(exitExams.some(record => record.studentId === id && record.status === "pending") ? ["exitExam"] : []),
          ...(plans.some(record => record.studentId === id && record.status === "submitted") ? ["graduationPlan"] : []),
        ],
        schedule: schedule ? { status: String(schedule.status), updatedAt: schedule.updatedAt } : null,
        slotChangeRequests: slots.filter(record => record.studentId === id).map(record => ({ ...record, status: String(record.status) })),
        approvalRequests: [...removals.filter(record => record.studentId === id).map(record => ({ ...record, status: String(record.status) })), ...extra],
        extraHoursRequests: extra,
      });
    }
    return result;
  }
  async findWorkspaceUser(role: AdvisorActor["role"]) {
    await connectToDatabase();
    return User.findOne({ role, accountStatus: "active", ...(role === "advisor" ? { inAdvisingSystem: true } : {}) })
      .select("fullName email role").sort({ fullName: 1, _id: 1 }).lean().exec();
  }

  async listTerms() {
    const connection = await connectToDatabase();
    return connection.connection.collection("terms").find({}, {
      projection: { academicYear: 1, season: 1 },
    }).sort({ termStart: -1, _id: -1 }).toArray();
  }

  async findStudent(studentId: string) {
    await connectToDatabase();
    const student = await User.findOne({ role: "advisingStudent", studentId })
      .select(`${directoryFields} academicStanding gpa academicRecord advisorHistory`)
      .populate({ path: "assignedAdvisorId", select: advisorFields })
      .populate({ path: "advisorHistory.advisorId", select: advisorFields }).lean().exec();
    return student ? { ...student, advisorHistory: student.advisorHistory ?? [] } : null;
  }

  async setMembership(email: string, added: boolean, actor: AdvisorActor) {
    const connection = await connectToDatabase();
    const { notificationRepository } = await import("@/repositories/notification.repository");
    await notificationRepository.preparePublication();
    const session = await connection.startSession();
    try {
      return await session.withTransaction(async () => {
        const advisor = await User.findOne({ role: "advisor", email }).session(session).exec();
        if (!advisor) throw new AdvisorError("No existing advisor has this GUC email", 404);
        if (advisor.inAdvisingSystem === added) throw new AdvisorError(added ? "Advisor is already in the advising system" : "Advisor is already outside the advising system", 409);
        if (added && advisor.accountStatus !== "active") throw new AdvisorError("Activate the advisor account before adding it", 409);
        advisor.inAdvisingSystem = added;
        advisor.advisorRevision += 1;
        await advisor.save({ session });
        const [event] = await AdvisorEmail.create([{
          advisorId: advisor._id, recipientEmail: advisor.email,
          recipientName: advisor.fullName, added, staffId: actor._id,
        }], { session });
        const notification = membershipNotification(String(event._id), {
          id: String(advisor._id), email: advisor.email, fullName: advisor.fullName, role: "advisor",
        }, added);
        await notificationRepository.publishOnce(notification.input, notification.recipient, session);
        // Existing assignments remain visible for deliberate coordinator reassignment.
        // Historical schedule, request and audit documents are never deleted.
        if (!added) {
          const students = await User.find({ assignedAdvisorId: advisor._id, role: "advisingStudent" })
            .select("studentId").session(session).lean().exec();
          if (students.length) await connection.connection.collection("schedule_activity").insertMany(students.map(student => ({
            studentId: student.studentId, scheduleId: null, action: "removeAdvisor",
            advisorId: advisor._id, staffId: new Types.ObjectId(actor._id),
            staffName: actor.fullName, staffEmail: actor.email, staffRole: actor.role,
            timestamp: new Date(),
          })), { session });
        }
        return { advisor: { _id: advisor._id, fullName: advisor.fullName, email: advisor.email, inAdvisingSystem: added, accountStatus: advisor.accountStatus }, emailId: String(event._id) };
      });
    } finally { await session.endSession(); }
  }

  async assignAdvisor(studentId: string, advisorId: string, actor: AdvisorActor) {
    const connection = await connectToDatabase();
    const { notificationRepository } = await import("@/repositories/notification.repository");
    await notificationRepository.preparePublication();
    const session = await connection.startSession();
    try {
      return await session.withTransaction(async () => {
        // A write to the advisor serializes assignment with concurrent removal.
        const advisor = await User.findOneAndUpdate({
          _id: advisorId, role: "advisor", accountStatus: "active", inAdvisingSystem: true,
        }, { $inc: { advisorRevision: 1 } }, { session, new: true }).exec();
        if (!advisor) throw new AdvisorError("Choose an active advisor in the advising system", 409);
        const student = await User.findOne({ studentId, role: "advisingStudent" }).session(session).exec();
        if (!student) throw new AdvisorError("Advising student not found", 404);
        if (String(student.assignedAdvisorId) === advisorId) throw new AdvisorError("Student is already assigned to this advisor", 409);
        const now = new Date();
        const previousAdvisorId = student.assignedAdvisorId;
        student.advisorHistory ??= [];
        const openHistory = student.advisorHistory.filter(entry => !entry.unassignedAt);
        for (const entry of openHistory) entry.unassignedAt = now;
        student.advisorHistory.push({ advisorId: advisor._id, assignedAt: now, unassignedAt: null });
        student.assignedAdvisorId = advisor._id;
        await student.save({ session });
        const activity = await connection.connection.collection("schedule_activity").insertOne({
          studentId, scheduleId: null, action: "assignAdvisor", previousAdvisorId,
          advisorId: advisor._id, staffId: new Types.ObjectId(actor._id),
          staffName: actor.fullName, staffEmail: actor.email, staffRole: actor.role, timestamp: now,
        }, { session });
        const previousAdvisor = previousAdvisorId ? await User.findOne({ _id: previousAdvisorId, role: "advisor" })
          .select("_id fullName email").session(session).lean().exec() : null;
        const notifications = assignmentNotifications(String(activity.insertedId), {
          id: String(student._id), email: student.email, fullName: student.fullName, role: "advisingStudent", studentId,
        }, {
          id: String(advisor._id), email: advisor.email, fullName: advisor.fullName, role: "advisor",
        }, previousAdvisor ? {
          id: String(previousAdvisor._id), email: previousAdvisor.email, fullName: previousAdvisor.fullName, role: "advisor",
        } : null);
        // Sequential writes join the assignment/history transaction; none survive a rollback.
        for (const notification of notifications) {
          await notificationRepository.publishOnce(notification.input, notification.recipient, session);
        }
        return { studentId, advisor: { _id: advisor._id, fullName: advisor.fullName, email: advisor.email } };
      });
    } finally { await session.endSession(); }
  }

  async listEmails() {
    await connectToDatabase();
    return AdvisorEmail.find().sort({ createdAt: -1 }).limit(50).lean().exec();
  }

  async claimEmail(id: string) {
    await connectToDatabase();
    return AdvisorEmail.findOneAndUpdate({ _id: id, $or: [
      { status: "pending" }, { status: "sending", lockedAt: { $lt: new Date(Date.now() - 60000) } },
    ] }, { $set: { status: "sending", lockedAt: new Date() }, $inc: { attempts: 1 } }, { new: true }).lean().exec();
  }

  async finishEmail(id: string, providerId: string | null, error: string | null) {
    await connectToDatabase();
    await AdvisorEmail.updateOne({ _id: id, status: "sending" }, {
      $set: { status: error ? "pending" : "sent", providerId, lastError: error, lockedAt: null },
    }).exec();
  }
  async findAdvisorByEmail(email: string) {
    await connectToDatabase();
    return User.findOne({ role: "advisor", email }).select(advisorFields).lean().exec();
  }

  async listAdvisors() {
    await connectToDatabase();
    return User.find({ role: "advisor" }).select(advisorFields).sort({ fullName: 1, _id: 1 }).lean().exec();
  }

  async listAdvisingStudents(input: AdvisingStudentQuery) {
    const connection = await connectToDatabase();
    const filter: Record<string, unknown> = { role: "advisingStudent" };
    if (input.search) {
      const escaped = input.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = ["studentId", "fullName", "email"].map(field => ({ [field]: { $regex: escaped, $options: "i" } }));
    }
    if (input.advisorId) filter.assignedAdvisorId = new Types.ObjectId(input.advisorId);
    if (input.major) filter.major = input.major;
    if (input.advisingReason) filter.advisingReason = input.advisingReason;
    const constraints: string[][] = [];
    if (input.term) {
      const schedules = await connection.connection.collection("schedules")
        .find({ ...(input.scheduleStatus ? { status: input.scheduleStatus } : {}), term: new Types.ObjectId(input.term) }, { projection: { studentId: 1 } }).toArray();
      constraints.push(schedules.map(record => String(record.studentId)));
    }
    if (input.pendingRequestType) {
      const collections = {
        slotChange: "slot_change_requests", mandatoryCourseRemoval: "mandatory_course_removal_requests",
        extraHours: "extra_hours_requests", exitExam: "exit_exam_requests", graduationPlan: "graduation_plans",
      };
      const requests = await connection.connection.collection(collections[input.pendingRequestType])
        .find({
          [input.pendingRequestType === "extraHours" ? "coordinatorDecision" : "status"]: input.pendingRequestType === "graduationPlan" ? "submitted" : "pending",
          [input.pendingRequestType === "graduationPlan" ? "terms.term" : "term"]: new Types.ObjectId(input.term),
        }, { projection: { studentId: 1 } }).toArray();
      constraints.push(requests.map(record => String(record.studentId)));
    }
    if (constraints.length) {
      filter.studentId = { $in: constraints[0].filter(id => constraints.every(ids => ids.includes(id))) };
    }
    const [students, total] = await Promise.all([
      User.find(filter).select(directoryFields)
        .populate({ path: "assignedAdvisorId", select: advisorFields })
        .sort({ fullName: 1, _id: 1 }).skip((input.page - 1) * input.pageSize).limit(input.pageSize).lean().exec(),
      User.countDocuments(filter).exec(),
    ]);
    return { students, total, page: input.page, pageSize: input.pageSize };
  }
}

export interface AdvisorRepositoryPort {
  studentWorkflowHistory?(studentId: string, selectedTermId?: string): Promise<AdvisingWorkflowSnapshot[]>;
  workflowSnapshots?(studentIds: string[], termId?: string): Promise<Map<string, AdvisingWorkflowSnapshot>>;
  currentTerm?(): Promise<{ _id: { toString(): string } } | null>;
  findWorkspaceUser(role: AdvisorActor["role"]): Promise<{ _id: { toString(): string } | string; fullName: string; email: string } | null>;
  listTerms(): Promise<unknown[]>;
  findStudent(studentId: string): Promise<unknown | null>;
  setMembership(email: string, added: boolean, actor: AdvisorActor): Promise<{ advisor: unknown; emailId: string } | null>;
  assignAdvisor(studentId: string, advisorId: string, actor: AdvisorActor): Promise<unknown>;
  listEmails(): Promise<unknown[]>;
  claimEmail(id: string): Promise<{ recipientEmail: string; recipientName: string; added: boolean } | null>;
  finishEmail(id: string, providerId: string | null, error: string | null): Promise<void>;
  findAdvisorByEmail(email: string): Promise<unknown | null>;
  listAdvisors(): Promise<unknown[]>;
  listAdvisingStudents(input: AdvisingStudentQuery): Promise<unknown>;
}

export const advisorRepository = new AdvisorRepository();
