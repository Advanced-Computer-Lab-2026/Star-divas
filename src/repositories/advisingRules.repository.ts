import { coordinatorNotificationRepository } from "./coordinatorNotification.repository";
import "server-only";
import mongoose, { Types, type ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { Course } from "@/models/Course";
import { CourseOffering } from "@/models/CourseOffering";
import { MandatoryCourseRemovalRequest } from "@/models/MandatoryCourseRemovalRequest";
import { Schedule } from "@/models/Schedule";
import { Term } from "@/models/Term";
import { User } from "@/models/User";
import type { WorkflowEvent } from "@/services/student-workflow";
import type { RulesCourse } from "@/utils/advisingRules.utils";
import { selectedCourseCode } from "@/utils/selectedCourses";
import { cairoDateRange } from "@/utils/extraHoursFinancialRecords.utils";

export interface RulesTerm {
  id: string;
  academicYear: string;
  season: "Winter" | "Spring" | "Summer";
  advisingDeadline: Date | null;
}

export interface RulesWorkflowEvents {
  slotChangeRequests: WorkflowEvent[];
  approvalRequests: WorkflowEvent[];
  extraHoursRequests: WorkflowEvent[];
}

export interface StoredSelection {
  [key: string]: unknown;
  courseCode: string;
  inclusion: "mandatory" | "eligible" | "bachelorCompanion";
}

export interface RulesSchedule {
  id: string;
  status: "draft" | "readyForStudentReview" | "processed" | "reopened";
  hasBachelorProject: boolean;
  bachelorProjectSeason: "Winter" | "Spring" | null;
  selectedCourses: StoredSelection[];
  assignedSlots: Array<{
    courseCode: string;
    slotId: string;
    type: string;
    day: string;
    startTime: string;
    endTime: string;
    room: string;
    extraHoursRequestId?: string | null;
  }>;
}

export interface OfferingSnapshot {
  courseCode: string;
  slots: Array<{
    slotId: string;
    type: string;
    maxCapacity: number;
    assignedCount: number;
    remainingCapacity: number;
  }>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export class AdvisingRulesRepository {
  prepareRemovalNotifications() { return coordinatorNotificationRepository.prepare(); }
  async loadCatalogue(): Promise<RulesCourse[]> {
    await connectToDatabase();
    const courses = await Course.find()
      .select("code title creditHours courseType lectureHours tutorialHours labHours prerequisites offeringSeasons placements")
      .lean()
      .exec();
    return courses.map((course) => ({
      code: course.code,
      title: course.title,
      creditHours: typeof course.creditHours === "number" ? course.creditHours : null,
      courseType: course.courseType,
      lectureHours: course.lectureHours ?? 0,
      tutorialHours: course.tutorialHours ?? 0,
      labHours: course.labHours ?? 0,
      prerequisites: course.prerequisites ?? [],
      offeringSeasons: course.offeringSeasons ?? [],
      placements: course.placements ?? [],
    }));
  }

  async listTerms(): Promise<RulesTerm[]> {
    await connectToDatabase();
    const terms = await Term.find().sort({ termStart: -1, academicYear: -1, season: 1 }).lean().exec();
    return terms.map((term) => ({
      id: term._id.toString(),
      academicYear: term.academicYear,
      season: term.season,
      advisingDeadline: term.advisingDeadline ?? null,
    }));
  }

  async findAppliedExtraHours(studentId: string, termId: string): Promise<number> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return 0;
    const term = new Types.ObjectId(termId);
    const requests = await mongoose.connection
      .collection<{ requestedHours?: number }>("extra_hours_requests")
      .find(
        {
          studentId,
          term: { $in: [term, termId] },
          coordinatorDecision: "approved",
          settlementStatus: { $in: ["paid", "deferredToNextInstallment"] },
        },
        { projection: { requestedHours: 1 } }
      )
      .toArray();
    return requests.reduce((sum, request) => sum + (request.requestedHours ?? 0), 0);
  }

  async workflowEvents(studentId: string, termId: string): Promise<RulesWorkflowEvents> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) {
      return { slotChangeRequests: [], approvalRequests: [], extraHoursRequests: [] };
    }
    const term = new Types.ObjectId(termId);
    const termFilter = { $in: [term, termId] };
    const [slotChangeRows, removalRows, extraHoursRows] = await Promise.all([
      mongoose.connection
        .collection<{ status?: string; submittedAt?: Date; resolvedAt?: Date; updatedAt?: Date }>("slot_change_requests")
        .find({ studentId, term: termFilter }, { projection: { status: 1, submittedAt: 1, resolvedAt: 1, updatedAt: 1 } })
        .toArray(),
      MandatoryCourseRemovalRequest.find({ studentId, term })
        .select("status submittedAt resolvedAt updatedAt")
        .lean()
        .exec(),
      mongoose.connection
        .collection<{
          coordinatorDecision?: string;
          settlementStatus?: string;
          submittedAt?: Date;
          resolvedAt?: Date;
          updatedAt?: Date;
        }>("extra_hours_requests")
        .find(
          { studentId, term: termFilter },
          { projection: { coordinatorDecision: 1, settlementStatus: 1, submittedAt: 1, resolvedAt: 1, updatedAt: 1 } }
        )
        .toArray(),
    ]);
    return {
      slotChangeRequests: slotChangeRows
        .filter((row): row is typeof row & { status: string } => typeof row.status === "string")
        .map((row) => ({
          status: row.status,
          submittedAt: row.submittedAt ?? null,
          resolvedAt: row.resolvedAt ?? null,
          updatedAt: row.updatedAt ?? null,
        })),
      approvalRequests: removalRows.map((row) => ({
        status: row.status,
        submittedAt: row.submittedAt ?? null,
        resolvedAt: row.resolvedAt ?? null,
      })),
      extraHoursRequests: extraHoursRows.map((row) => ({
        status:
          row.coordinatorDecision === "pending"
            ? "pending"
            : row.coordinatorDecision === "approved" && row.settlementStatus
              ? row.settlementStatus
              : row.coordinatorDecision ?? "pending",
        submittedAt: row.submittedAt ?? null,
        resolvedAt: row.resolvedAt ?? null,
        updatedAt: row.updatedAt ?? null,
      })),
    };
  }

  async releaseSlots(
    termId: string,
    slots: Array<{ courseCode: string; slotId: string }>,
    session: ClientSession
  ): Promise<void> {
    if (slots.length === 0 || !Types.ObjectId.isValid(termId)) return;
    const term = new Types.ObjectId(termId);
    for (const slot of slots) {
      await CourseOffering.updateOne(
        {
          term,
          courseCode: slot.courseCode,
          slots: { $elemMatch: { slotId: slot.slotId, assignedCount: { $gt: 0 } } },
        },
        { $inc: { "slots.$[slot].assignedCount": -1, "slots.$[slot].remainingCapacity": 1 } },
        { session, arrayFilters: [{ "slot.slotId": slot.slotId }] }
      ).exec();
    }
  }

  async publishedOfferings(termId: string): Promise<OfferingSnapshot[]> {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(termId)) return [];
    const offerings = await CourseOffering.find({ term: new Types.ObjectId(termId), isPublished: true })
      .select("courseCode slots")
      .lean()
      .exec();
    return offerings.map((offering) => ({
      courseCode: offering.courseCode,
      slots: (offering.slots ?? []).map((slot) => ({
        slotId: slot.slotId,
        type: slot.type,
        maxCapacity: slot.maxCapacity,
        assignedCount: slot.assignedCount,
        remainingCapacity: slot.remainingCapacity,
      })),
    }));
  }

  async findSchedule(studentId: string, termId: string, session?: ClientSession): Promise<RulesSchedule | null> {
    await connectToDatabase();
    const schedule = await Schedule.findOne({ studentId, term: new Types.ObjectId(termId) })
      .session(session ?? null)
      .lean()
      .exec();
    if (!schedule) return null;
    return {
      id: schedule._id.toString(),
      status: schedule.status,
      hasBachelorProject: schedule.hasBachelorProject === true,
      bachelorProjectSeason: schedule.bachelorProjectSeason ?? null,
      // Builder string entries are non-mandatory eligible courses; object entries retain their rule metadata.
      selectedCourses: (schedule.selectedCourses ?? []).map((course) => ({
        ...(typeof course === "object" ? course : {}),
        courseCode: selectedCourseCode(course),
        inclusion: typeof course === "string" ? "eligible" : course.inclusion ?? "eligible",
      })),
      assignedSlots: (schedule.assignedSlots ?? []).map((slot) => ({
        courseCode: slot.courseCode,
        slotId: slot.slotId,
        type: slot.type,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
        extraHoursRequestId: slot.extraHoursRequestId ? slot.extraHoursRequestId.toString() : null,
      })),
    };
  }

  async ensureDraft(
    input: { studentId: string; term: RulesTerm },
    session: ClientSession
  ): Promise<RulesSchedule> {
    const existing = await this.findSchedule(input.studentId, input.term.id, session);
    if (existing) return existing;
    const created = await Schedule.create(
      [{
        studentId: input.studentId,
        academicYear: input.term.academicYear,
        term: new Types.ObjectId(input.term.id),
        season: input.term.season,
        studentType: "advisingStudent",
        studyGroup: null,
        status: "draft",
        version: 1,
        totalCreditHours: 0,
        hasBachelorProject: false,
        bachelorProjectSeason: null,
        selectedCourses: [],
        validationStatus: { isValid: false, issues: [] },
        assignedSlots: [],
      }],
      { session }
    );
    const schedule = created[0];
    return {
      id: schedule._id.toString(),
      status: "draft",
      hasBachelorProject: false,
      bachelorProjectSeason: null,
      selectedCourses: [],
      assignedSlots: [],
    };
  }

  async writeSchedule(
    scheduleId: string,
    update: {
      hasBachelorProject?: boolean;
      bachelorProjectSeason?: "Winter" | "Spring" | null;
      selectedCourses: StoredSelection[];
      assignedSlots: RulesSchedule["assignedSlots"];
      totalCreditHours: number;
      validationStatus: { isValid: boolean; issues: Array<{ code: string; message: string }> };
    },
    session: ClientSession
  ): Promise<void> {
    const current = await Schedule.findById(scheduleId).session(session).lean().exec();
    const existing = new Map((current?.selectedCourses ?? []).map(course => [selectedCourseCode(course), course]));
    const selectedCourses = update.selectedCourses.map(course => {
      const previous = existing.get(course.courseCode);
      return { ...(previous && typeof previous === "object" ? previous : {}), ...course };
    });
    await Schedule.updateOne(
      { _id: new Types.ObjectId(scheduleId) },
      {
        $set: { ...update, selectedCourses },
        $inc: { version: 1 },
      },
      { session }
    ).exec();
  }

  async removeCourseFromDrafts(
    studentId: string,
    termId: string,
    courseCode: string,
    session: ClientSession
  ): Promise<void> {
    const drafts = await Schedule.find({
      studentId,
      term: new Types.ObjectId(termId),
      status: { $in: ["draft", "reopened"] },
    })
      .session(session)
      .exec();

    for (const draft of drafts) {
      const slotsToRelease = (draft.assignedSlots ?? []).filter((slot) => slot.courseCode === courseCode);
      if (slotsToRelease.length > 0) {
        await this.releaseSlots(termId, slotsToRelease, session);
      }
      const nextSelected = (draft.selectedCourses ?? []).filter(
        (entry) => selectedCourseCode(entry) !== courseCode
      );
      const nextSlots = (draft.assignedSlots ?? []).filter((slot) => slot.courseCode !== courseCode);
      const remainingCodes = [...new Set(nextSelected.map((entry) => selectedCourseCode(entry)))];
      const courses = remainingCodes.length
        ? await Course.find({ code: { $in: remainingCodes } })
            .select("creditHours")
            .session(session)
            .lean()
            .exec()
        : [];
      const totalCreditHours = courses.reduce(
        (sum, course) => sum + (typeof course.creditHours === "number" ? course.creditHours : 0),
        0
      );
      await Schedule.updateOne(
        { _id: draft._id },
        {
          $set: {
            selectedCourses: nextSelected,
            assignedSlots: nextSlots,
            totalCreditHours,
          },
          $inc: { version: 1 },
        },
        { session }
      ).exec();
    }
  }

  async listActiveAdvisors(): Promise<Array<{ id: string; fullName: string; email: string }>> {
    await connectToDatabase();
    const advisors = await User.find({ role: "advisor", accountStatus: "active" })
      .select("fullName email")
      .sort({ fullName: 1 })
      .lean()
      .exec();
    return advisors.map((advisor) => ({
      id: advisor._id.toString(),
      fullName: advisor.fullName,
      email: advisor.email,
    }));
  }

  async pendingRemovalCodes(studentId: string, termId: string): Promise<string[]> {
    await connectToDatabase();
    const rows = await MandatoryCourseRemovalRequest.find({
      studentId,
      term: new Types.ObjectId(termId),
      status: "pending",
    })
      .select("courseCode")
      .lean()
      .exec();
    return rows.map((row) => row.courseCode);
  }

  async findCourseDocument(code: string, session?: ClientSession) {
    await connectToDatabase();
    return Course.findOne({ code }).session(session ?? null).exec();
  }

  async createRemoval(
    input: {
      studentId: string;
      advisorId: string;
      term: RulesTerm;
      courseId: string;
      courseCode: string;
      reason: "firstMakeup" | "secondMakeup" | "completed157Hours" | "restrictedCoursePair";
      explanation: string;
    },
    session: ClientSession
  ) {
    const pending = await MandatoryCourseRemovalRequest.findOne({
      studentId: input.studentId,
      term: new Types.ObjectId(input.term.id),
      courseCode: input.courseCode,
      status: "pending",
    })
      .session(session)
      .lean()
      .exec();
    if (pending) return null;
    const created = await MandatoryCourseRemovalRequest.create(
      [{
        studentId: input.studentId,
        advisorId: new Types.ObjectId(input.advisorId),
        academicYear: input.term.academicYear,
        term: new Types.ObjectId(input.term.id),
        season: input.term.season,
        courseId: new Types.ObjectId(input.courseId),
        courseCode: input.courseCode,
        reason: input.reason,
        explanation: input.explanation,
        status: "pending",
        coordinatorNote: null,
        resolvedBy: null,
        submittedAt: new Date(),
        resolvedAt: null,
      }],
      { session }
    );
    await coordinatorNotificationRepository.publish({ event: "mandatoryRemovalRequested", entityId: String(created[0]._id),
      studentId: input.studentId, revision: 1 }, session);
    return created[0];
  }

  async listRemovals(input: {
    search?: string;
    advisorId?: string;
    status?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    await connectToDatabase();
    const filter: Record<string, unknown> = {};
    if (input.advisorId && Types.ObjectId.isValid(input.advisorId)) {
      filter.advisorId = new Types.ObjectId(input.advisorId);
    }
    if (input.status) filter.status = input.status;
    const submittedAt = cairoDateRange(input.fromDate, input.toDate);
    if (submittedAt) filter.submittedAt = submittedAt;

    const search = input.search?.trim();
    if (search) {
      const pattern = new RegExp(escapeRegex(search), "i");
      const advisors = await User.find({
        role: "advisor",
        $or: [{ fullName: pattern }, { email: pattern }],
      })
        .select("_id")
        .lean()
        .exec();
      filter.$or = [
        { studentId: pattern },
        { courseCode: pattern },
        { advisorId: { $in: advisors.map((advisor) => advisor._id) } },
      ];
    }

    const rows = await MandatoryCourseRemovalRequest.find(filter)
      .sort({ submittedAt: -1, _id: -1 })
      .limit(100)
      .lean()
      .exec();
    return this.hydrateRemovals(rows);
  }

  async findRemoval(id: string) {
    await connectToDatabase();
    if (!Types.ObjectId.isValid(id)) return null;
    const row = await MandatoryCourseRemovalRequest.findById(id).lean().exec();
    if (!row) return null;
    const [hydrated] = await this.hydrateRemovals([row]);
    return hydrated ?? null;
  }

  async decideRemoval(
    input: { id: string; status: "approved" | "rejected"; note: string; coordinatorId: string },
    session: ClientSession
  ) {
    const current = await MandatoryCourseRemovalRequest.findOne({
      _id: new Types.ObjectId(input.id),
      status: "pending",
    })
      .session(session)
      .exec();
    if (!current) return null;
    current.status = input.status;
    current.coordinatorNote = input.note;
    current.resolvedBy = new Types.ObjectId(input.coordinatorId);
    current.resolvedAt = new Date();
    await current.save({ session });
    if (input.status === "approved") {
      await this.removeCourseFromDrafts(current.studentId, current.term.toString(), current.courseCode, session);
    }
    return current;
  }

  private async hydrateRemovals(
    rows: Array<{
      _id: Types.ObjectId;
      studentId: string;
      courseCode: string;
      advisorId: Types.ObjectId;
      reason: string;
      explanation: string;
      status: string;
      coordinatorNote: string | null;
      submittedAt: Date;
      resolvedAt: Date | null;
      academicYear: string;
      season: string;
    }>
  ) {
    const studentIds = [...new Set(rows.map((row) => row.studentId))];
    const advisorIds = [...new Set(rows.map((row) => row.advisorId.toString()))];
    const codes = [...new Set(rows.map((row) => row.courseCode))];
    const [students, advisors, courses] = await Promise.all([
      User.find({ studentId: { $in: studentIds } }).select("studentId fullName").lean().exec(),
      User.find({ _id: { $in: advisorIds } }).select("fullName email").lean().exec(),
      Course.find({ code: { $in: codes } }).select("code title").lean().exec(),
    ]);
    const studentNames = new Map(students.map((student) => [student.studentId, student.fullName]));
    const advisorNames = new Map(advisors.map((advisor) => [advisor._id.toString(), advisor]));
    const titles = new Map(courses.map((course) => [course.code, course.title]));
    return rows.map((row) => {
      const advisor = advisorNames.get(row.advisorId.toString());
      return {
        id: row._id.toString(),
        studentId: row.studentId,
        studentName: studentNames.get(row.studentId) ?? row.studentId,
        courseCode: row.courseCode,
        courseTitle: titles.get(row.courseCode) ?? row.courseCode,
        advisorId: row.advisorId.toString(),
        advisorName: advisor?.fullName ?? "Advisor",
        advisorEmail: advisor?.email ?? "",
        reason: row.reason,
        explanation: row.explanation,
        status: row.status,
        coordinatorNote: row.coordinatorNote,
        submittedAt: row.submittedAt.toISOString(),
        resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
        termLabel: `${row.season} ${row.academicYear}`,
      };
    });
  }
}

export const advisingRulesRepository = new AdvisingRulesRepository();
