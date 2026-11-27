import "server-only";
import { studentNotificationRepository } from "./studentNotification.repository";
import { advisorSlotNotificationRepository } from "./advisorSlotNotification.repository";
import mongoose, { Types, type ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { Term } from "@/models/Term";
import { Course } from "@/models/Course";
import { Schedule } from "@/models/Schedule";
import { CourseOffering } from "@/models/CourseOffering";
import { ScheduleTemplate } from "@/models/ScheduleTemplate";
import { ScheduleSwapRequest } from "@/models/ScheduleSwapRequest";
import { SlotChangeRequest } from "@/models/SlotChangeRequest";
import { ScheduleRequestError } from "@/services/scheduleRequest.errors";
import { SLOT_TYPES, type SlotType } from "@/constants";
import type { ScheduleCourse, ScheduleRecord, ScheduleTemplateRecord } from "@/types/schedule.types";
import type { RequestOffering, RequestPerson, RequestTerm, ScheduleRequestStore, SlotChangeFilter, SlotChangeRecord, SwapRecord } from "@/types/scheduleRequest.types";

/** All returned values are detached data, with string IDs/dates. */
function plain<T>(value: unknown): T {
  const row = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  row.id = row._id; delete row._id; delete row.__v;
  return row as T;
}
/** Normalize detached reads only; legacy records and unrelated metadata stay untouched. */
function slotType(value: string): SlotType {
  const normalized = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!(SLOT_TYPES as readonly string[]).includes(normalized)) {
    throw new ScheduleRequestError("The stored meeting type is invalid.");
  }
  return normalized as SlotType;
}
function meeting<T extends { type: string }>(slot: T): T {
  return { ...slot, type: slotType(slot.type) };
}
function slotChange(value: unknown): SlotChangeRecord {
  const record = plain<SlotChangeRecord>(value);
  return { ...record, componentType: slotType(record.componentType) };
}
function stored(record: { id: string }) {
  const { id, ...fields } = record;
  return { _id: new Types.ObjectId(id), ...fields };
}
const literal = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const conflict = () => new ScheduleRequestError("This record changed. Refresh and try again.");
const swapFields = "requesterStudentId requesterScheduleId academicYear term season currentGroup desiredGroups registeredCourseCodes status matchedWithStudentId matchedScheduleId matchedGroup completedAt submittedAt";
const slotFields = "studentId advisorId academicYear term season courseOfferingId courseId courseCode componentType currentSlotId preferenceNote status approvedSlotId responseNote resolvedBy submittedAt resolvedAt";

export class ScheduleRequestRepository implements ScheduleRequestStore {
  constructor(private readonly session: ClientSession | null = null) {}
  private writeSession(): ClientSession {
    if (!this.session) throw new Error("Schedule request writes require a transaction.");
    return this.session;
  }
  newId() { return new Types.ObjectId().toHexString(); }
  async transaction<T>(work: (store: ScheduleRequestStore) => Promise<T>): Promise<T> {
    await connectToDatabase();
    // Index initialization must finish outside the transaction, including on an empty database.
    await ScheduleSwapRequest.init();
    await SlotChangeRequest.init();
    await studentNotificationRepository.prepare();
    const session = await mongoose.startSession();
    try { return await session.withTransaction(() => work(new ScheduleRequestRepository(session))); }
    finally { await session.endSession(); }
  }
  async person(id: string, byStudentId = false): Promise<RequestPerson | null> {
    await connectToDatabase();
    const row = await User.findOne(byStudentId ? { studentId: id } : { _id: id })
      .select("studentId fullName email role accountStatus inAdvisingSystem assignedAdvisorId")
      .session(this.session).lean().exec();
    return row ? plain<RequestPerson>(row) : null;
  }
  async term(id: string): Promise<RequestTerm | null> {
    await connectToDatabase();
    const row = await Term.findById(id).select("academicYear season swapDeadline advisingDeadline")
      .session(this.session).lean().exec();
    return row ? plain<RequestTerm>(row) : null;
  }
  async schedule(studentId: string, term: string): Promise<ScheduleRecord | null> {
    await connectToDatabase();
    const row = await Schedule.findOne({ studentId, term }).session(this.session).lean().exec();
    if (!row) return null;
    const record = plain<ScheduleRecord>(row);
    return { ...record, assignedSlots: record.assignedSlots.map(meeting) };
  }
  async templates(term: string): Promise<ScheduleTemplateRecord[]> {
    await connectToDatabase();
    return (await ScheduleTemplate.find({ term, isPublished: true }).session(this.session).lean().exec())
      .map(row => {
        const record = plain<ScheduleTemplateRecord>(row);
        return { ...record, slots: record.slots.map(meeting) };
      });
  }
  async offerings(term: string, codes: string[]): Promise<RequestOffering[]> {
    await connectToDatabase();
    return (await CourseOffering.find({ term, courseCode: { $in: codes }, isPublished: true })
      .session(this.session).lean().exec()).map(row => {
        const record = plain<RequestOffering>(row);
        return { ...record, slots: record.slots.map(meeting) };
      });
  }
  async courses(codes: string[]): Promise<ScheduleCourse[]> {
    await connectToDatabase();
    return (await Course.find({ code: { $in: codes } }).select("code title creditHours").session(this.session).lean().exec())
      .map(row => ({ code: row.code, title: row.title, creditHours: row.creditHours ?? null }));
  }
  async swaps(term: string, studentId?: string, desiredGroup?: number): Promise<SwapRecord[]> {
    await connectToDatabase();
    const query = studentId
      ? { term, $or: [{ requesterStudentId: studentId }, { matchedWithStudentId: studentId }] }
      : { term, status: "open", ...(desiredGroup ? { desiredGroups: desiredGroup } : {}) };
    return (await ScheduleSwapRequest.find(query).select(swapFields).sort({ submittedAt: -1, _id: -1 })
      .session(this.session).lean().exec()).map(row => plain<SwapRecord>(row));
  }
  async swap(id: string): Promise<SwapRecord | null> {
    await connectToDatabase();
    const row = await ScheduleSwapRequest.findById(id).select(swapFields).session(this.session).lean().exec();
    return row ? plain<SwapRecord>(row) : null;
  }
  async insertSwap(record: SwapRecord) {
    await ScheduleSwapRequest.create([stored(record)], { session: this.writeSession() });
    await studentNotificationRepository.publish({ studentId: record.requesterStudentId, event: "swapOpen", entityId: record.id }, this.writeSession());
  }
  async updateSwap(record: SwapRecord, expectedStatus: SwapRecord["status"]) {
    const { id, ...fields } = record;
    const result = await ScheduleSwapRequest.updateOne({ _id: id, status: expectedStatus },
      { $set: fields }, { session: this.writeSession() }).exec();
    if (result.matchedCount !== 1) throw conflict();
    if (record.status === "completed") {
      for (const studentId of new Set([record.requesterStudentId, record.matchedWithStudentId].filter((id): id is string => Boolean(id)))) {
        await studentNotificationRepository.publish({ studentId, event: "swapCompleted", entityId: record.id }, this.writeSession());
      }
    }
  }
  async saveSchedule(record: ScheduleRecord, expectedVersion: number) {
    const result = await Schedule.updateOne({ _id: record.id, version: expectedVersion, status: record.status }, {
      $set: { assignedSlots: record.assignedSlots, studyGroup: record.studyGroup }, $inc: { version: 1 },
    }, { session: this.writeSession() }).exec();
    if (result.modifiedCount !== 1) throw conflict();
  }
  async touchPerson(person: RequestPerson, studyGroup?: number) {
    const result = await User.updateOne({ _id: person.id, role: person.role, accountStatus: "active",
      assignedAdvisorId: person.assignedAdvisorId ?? null }, {
      $inc: { advisorRevision: 1 }, ...(studyGroup === undefined ? {} : { $set: { studyGroup } }),
    }, { session: this.writeSession() }).exec();
    if (result.modifiedCount !== 1) throw conflict();
  }
  async lockTerm(id: string) {
    await Term.collection.updateOne({ _id: new Types.ObjectId(id) }, { $inc: { __v: 1 } }, { session: this.writeSession() });
  }
  async lockOfferings(ids: string[]) {
    for (const id of [...new Set(ids)].sort()) {
      const result = await CourseOffering.updateOne({ _id: id, isPublished: true }, { $inc: { __v: 1 } }, { session: this.writeSession() });
      if (result.modifiedCount !== 1) throw conflict();
    }
  }
  async slotChanges(query: SlotChangeFilter): Promise<SlotChangeRecord[]> {
    await connectToDatabase();
    const filter: Record<string, unknown> = {};
    for (const field of ["term", "studentId", "status", "advisorId", "courseCode"] as const) {
      if (query[field]) filter[field] = query[field];
    }
    if (query.assignedAdvisorId) {
      const assigned = await User.find({ assignedAdvisorId: query.assignedAdvisorId, role: "advisingStudent" })
        .select("studentId").session(this.session).lean().exec();
      filter.studentId = { $in: assigned.map(row => row.studentId) };
    }
    if (query.search) {
      const match = { $regex: literal(query.search), $options: "i" };
      const students = await User.find({ role: "advisingStudent", fullName: match })
        .select("studentId").session(this.session).lean().exec();
      filter.$or = [{ studentId: match }, { courseCode: match }, { studentId: { $in: students.map(row => row.studentId) } }];
    }
    if (query.startDate || query.endDate) {
      // Cairo-calendar comparisons in MongoDB respect both +02 and +03 DST dates.
      filter.$expr = { $and: [
        ...(query.startDate ? [{ $gte: [{ $dateToString: { date: "$submittedAt", format: "%Y-%m-%d", timezone: "Africa/Cairo" } }, query.startDate] }] : []),
        ...(query.endDate ? [{ $lte: [{ $dateToString: { date: "$submittedAt", format: "%Y-%m-%d", timezone: "Africa/Cairo" } }, query.endDate] }] : []),
      ] };
    }
    return (await SlotChangeRequest.find(filter).select(slotFields).sort({ submittedAt: -1, _id: -1 })
      .skip((query.page - 1) * 20).limit(21).session(this.session).lean().exec()).map(slotChange);
  }
  async slotChange(id: string): Promise<SlotChangeRecord | null> {
    await connectToDatabase();
    const row = await SlotChangeRequest.findById(id).select(slotFields).session(this.session).lean().exec();
    return row ? slotChange(row) : null;
  }
  async insertSlotChange(record: SlotChangeRecord) {
    await SlotChangeRequest.create([stored(record)], { session: this.writeSession() });
    await advisorSlotNotificationRepository.publish(record, this.writeSession());
  }
  async updateSlotChange(record: SlotChangeRecord) {
    const { id, ...fields } = record;
    const result = await SlotChangeRequest.updateOne({ _id: id, status: "pending" },
      { $set: fields }, { session: this.writeSession() }).exec();
    if (result.modifiedCount !== 1) throw conflict();
    if (record.status === "withdrawn") {
      await advisorSlotNotificationRepository.publish(record, this.writeSession());
    }
    if (record.status === "approved" || record.status === "rejected") {
      await studentNotificationRepository.publish({ studentId: record.studentId,
        event: record.status === "approved" ? "slotApproved" : "slotRejected", entityId: record.id }, this.writeSession());
    }
  }
  async moveSeat(offeringId: string, oldSlotId: string, newSlotId: string) {
    const release = await CourseOffering.updateOne({ _id: offeringId, isPublished: true,
      slots: { $elemMatch: { slotId: oldSlotId, assignedCount: { $gt: 0 } } } },
    { $inc: { "slots.$.assignedCount": -1, "slots.$.remainingCapacity": 1 } }, { session: this.writeSession() });
    if (release.modifiedCount !== 1) throw conflict();
    const reserve = await CourseOffering.updateOne({ _id: offeringId, isPublished: true,
      slots: { $elemMatch: { slotId: newSlotId, remainingCapacity: { $gt: 0 } } } },
    { $inc: { "slots.$.assignedCount": 1, "slots.$.remainingCapacity": -1 } }, { session: this.writeSession() });
    if (reserve.modifiedCount !== 1) throw new ScheduleRequestError("The replacement slot has no seats left.");
  }
}
