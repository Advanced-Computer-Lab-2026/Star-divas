import mongoose, { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { ExtraHoursRequest, type IExtraHoursRequestDocument } from "@/models/ExtraHoursRequest";
import { Course } from "@/models/Course";
import { Schedule } from "@/models/Schedule";
import { Term } from "@/models/Term";
import { User } from "@/models/User";
import type { ExtraHoursRequestQuery } from "@/types/extraHours.types";

export class ExtraHoursRequestRepository {
  async findStudent(studentId: string) {
    await connectToDatabase();
    return User.findOne({ studentId, role: "advisingStudent" }).exec();
  }

  async findTerm(termId: string) {
    await connectToDatabase();
    return Types.ObjectId.isValid(termId) ? Term.findById(termId).exec() : null;
  }

  async findSchedule(studentId: string, termId: string) {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return null;
    return Schedule.findOne({ studentId, term: new Types.ObjectId(termId) }).exec();
  }

  async findCourses(courseCodes: string[]) {
    await connectToDatabase();
    if (courseCodes.length === 0) return [];
    return Course.find({ code: { $in: courseCodes } })
      .select("code title creditHours")
      .lean()
      .exec();
  }

  async findOutstanding(studentId: string, termId: string, excludeId?: string) {
    await connectToDatabase();
    const filter: Record<string, unknown> = {
      studentId,
      term: { $in: [new Types.ObjectId(termId), termId] },
      $or: [
        { coordinatorDecision: "pending" },
        { coordinatorDecision: "approved", settlementStatus: { $in: [null, "awaitingPaymentChoice"] } },
      ],
    };
    if (excludeId && Types.ObjectId.isValid(excludeId)) {
      filter._id = { $ne: new Types.ObjectId(excludeId) };
    }
    return ExtraHoursRequest.find(filter).select("requestedHours").lean().exec();
  }

  async create(input: Partial<IExtraHoursRequestDocument>) {
    await connectToDatabase();
    const { coordinatorNotificationRepository } = await import("./coordinatorNotification.repository");
    await coordinatorNotificationRepository.prepare();
    await ExtraHoursRequest.init();
    return mongoose.connection.transaction(async session => {
      const [request] = await ExtraHoursRequest.create([input], { session });
      await coordinatorNotificationRepository.publish({ event: "extraHoursRequested", entityId: String(request._id), studentId: request.studentId, revision: 1 }, session);
      return request;
    });
  }

  async findById(id: string): Promise<IExtraHoursRequestDocument | null> {
    await connectToDatabase();
    return Types.ObjectId.isValid(id) ? ExtraHoursRequest.findById(id).exec() : null;
  }

  async decide(input: {
    requestId: string;
    decision: "approved" | "rejected";
    note: string;
    resolvedBy: Types.ObjectId;
    eligibilityChecks: IExtraHoursRequestDocument["eligibilityChecks"];
  }): Promise<IExtraHoursRequestDocument | null> {
    await connectToDatabase();
    const { studentNotificationRepository } = await import("./studentNotification.repository");
    await studentNotificationRepository.prepare();
    return mongoose.connection.transaction(async session => {
      const updated = await ExtraHoursRequest.findOneAndUpdate(
      { _id: new Types.ObjectId(input.requestId), coordinatorDecision: "pending" },
      {
        $set: {
          coordinatorDecision: input.decision,
          coordinatorNote: input.note,
          settlementStatus: input.decision === "approved" ? "awaitingPaymentChoice" : null,
          resolvedBy: input.resolvedBy,
          resolvedAt: new Date(),
          eligibilityChecks: input.eligibilityChecks,
        },
      },
      { new: true, runValidators: true, session },
    ).exec();
    if (updated) await studentNotificationRepository.publish({
      event: input.decision === "approved" ? "extraHoursApproved" : "extraHoursRejected",
      studentId: updated.studentId, entityId: String(updated._id),
      extraHoursDetails: { courses: updated.courses.map(course => course.code), requestedHours: updated.requestedHours, note: updated.coordinatorNote ?? "" },
    }, session);
    return updated;
    });
  }

  async withdraw(requestId: string, advisorId: Types.ObjectId): Promise<IExtraHoursRequestDocument | null> {
    await connectToDatabase();
    const now = new Date();
    return ExtraHoursRequest.findOneAndUpdate(
      { _id: new Types.ObjectId(requestId), advisorId, coordinatorDecision: "pending" },
      {
        $set: {
          coordinatorDecision: "withdrawn",
          withdrawnBy: advisorId,
          withdrawnAt: now,
          resolvedAt: now,
        },
      },
      { new: true, runValidators: true },
    ).exec();
  }

  async list(query: ExtraHoursRequestQuery) {
    await connectToDatabase();
    const filter: Record<string, unknown> = {};
    if (query.studentId) filter.studentId = query.studentId;
    if (query.termId) filter.term = { $in: [new Types.ObjectId(query.termId), query.termId] };
    const advisorConditions: Record<string, unknown>[] = [];
    if (query.advisorId) advisorConditions.push({ advisorId: new Types.ObjectId(query.advisorId) });
    if (query.advisorSearch) {
      const escaped = query.advisorSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const matchingAdvisors = await User.find({
        role: "advisor",
        $or: [
          { fullName: { $regex: escaped, $options: "i" } },
          { email: { $regex: escaped, $options: "i" } },
        ],
      }).select("_id").lean().exec();
      advisorConditions.push({ advisorId: { $in: matchingAdvisors.map((advisor) => advisor._id) } });
    }
    if (advisorConditions.length === 1) Object.assign(filter, advisorConditions[0]);
    if (advisorConditions.length > 1) filter.$and = advisorConditions;
    if (query.decision) filter.coordinatorDecision = query.decision;
    if (query.settlementOption) {
      filter.settlementOption = query.settlementOption === "none" ? null : query.settlementOption;
    }
    if (query.settlementStatus) {
      filter.settlementStatus = query.settlementStatus === "none" ? null : query.settlementStatus;
    }

    const [totalItems, requests] = await Promise.all([
      ExtraHoursRequest.countDocuments(filter).exec(),
      ExtraHoursRequest.find(filter)
        .sort({ submittedAt: -1, _id: -1 })
        .skip((query.page - 1) * query.pageSize)
        .limit(query.pageSize)
        .lean()
        .exec(),
    ]);
    const studentIds = [...new Set(requests.map((request) => request.studentId))];
    const userIds = [...new Set(requests.flatMap((request) => [
      request.advisorId.toString(),
      ...(request.resolvedBy ? [request.resolvedBy.toString()] : []),
    ]))];
    const [students, staff] = await Promise.all([
      User.find({ studentId: { $in: studentIds } }).select("studentId fullName").lean().exec(),
      userIds.length
        ? User.find({ _id: { $in: userIds.map((id) => new Types.ObjectId(id)) } })
          .select("fullName email").lean().exec()
        : Promise.resolve([]),
    ]);
    const studentById = new Map(students.map((student) => [student.studentId, student]));
    const staffById = new Map(staff.map((user) => [user._id.toString(), user]));
    const items = requests.map((request) => {
      const student = studentById.get(request.studentId);
      const advisor = staffById.get(request.advisorId.toString());
      if (!student || !advisor) {
        throw new Error(`Extra-hours request ${request._id.toString()} has a missing student or Advisor reference.`);
      }
      return {
        ...request,
        eligibilityChecks: request.eligibilityChecks ?? null,
        studentName: student.fullName,
        advisorName: advisor.fullName,
        advisorEmail: advisor.email,
        coordinatorName: request.resolvedBy
          ? staffById.get(request.resolvedBy.toString())?.fullName ?? null
          : null,
      };
    });
    return {
      items,
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / query.pageSize)),
    };
  }
}

export const extraHoursRequestRepository = new ExtraHoursRequestRepository();
