import "server-only";
import mongoose, { type ClientSession, Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { MultiWaySwapProposal } from "@/models/MultiWaySwapProposal";
import { ScheduleSwapRequest } from "@/models/ScheduleSwapRequest";
import { SlotChangeRequest } from "@/models/SlotChangeRequest";
import { User } from "@/models/User";
import { Schedule } from "@/models/Schedule";
import { Term } from "@/models/Term";
import { ScheduleRequestError } from "@/services/scheduleRequest.errors";
import type { MultiWayProposal, MultiWaySwapStore } from "@/types/multiWaySwap.types";
import type { RequestTerm, ScheduleRequestStore } from "@/types/scheduleRequest.types";
import { notificationPublishSchema } from "@/validators/notification.validator";
import { notificationRepository } from "./notification.repository";
import { ScheduleRequestRepository } from "./scheduleRequest.repository";

function plain(value: unknown): MultiWayProposal {
  const row = JSON.parse(JSON.stringify(value));
  row.id = row._id; delete row._id; delete row.__v;
  return row;
}

export class MultiWaySwapRepository extends ScheduleRequestRepository implements MultiWaySwapStore {
  constructor(private readonly cycleSession: ClientSession | null = null) { super(cycleSession); }
  private sessionForWrite() {
    if (!this.cycleSession?.inTransaction()) throw new Error("Three-way swaps require a transaction.");
    return this.cycleSession;
  }
  override async transaction<T>(work: (store: ScheduleRequestStore) => Promise<T>): Promise<T> {
    return this.multiTransaction(work);
  }
  async multiTransaction<T>(work: (store: MultiWaySwapStore) => Promise<T>): Promise<T> {
    await connectToDatabase();
    await Promise.all([MultiWaySwapProposal.init(), ScheduleSwapRequest.init(), SlotChangeRequest.init(), notificationRepository.preparePublication()]);
    const session = await mongoose.startSession();
    try { return await session.withTransaction(() => work(new MultiWaySwapRepository(session))); }
    finally { await session.endSession(); }
  }
  async proposals(term: string) {
    await connectToDatabase();
    return (await MultiWaySwapProposal.find({ term }).session(this.cycleSession).lean().exec()).map(plain);
  }
  async swapTerms(studentId: string): Promise<RequestTerm[]> {
    await connectToDatabase();
    const schedules = await Schedule.find({ studentId, studentType: "normalStudent", status: "processed" })
      .select("term").session(this.cycleSession).lean().exec();
    const terms = await Term.find({ _id: { $in: schedules.map(schedule => schedule.term) } })
      .select("academicYear season swapDeadline advisingDeadline").sort({ swapDeadline: -1, _id: -1 })
      .session(this.cycleSession).lean().exec();
    return terms.map(term => ({ id: String(term._id), academicYear: term.academicYear, season: term.season,
      swapDeadline: new Date(term.swapDeadline).toISOString(), advisingDeadline: new Date(term.advisingDeadline).toISOString() }));
  }
  async ownProposals(studentId: string, term: string | undefined, page: number) {
    await connectToDatabase();
    return (await MultiWaySwapProposal.find({ "participants.studentId": studentId, ...(term ? { term } : {}) })
      .sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(21).session(this.cycleSession).lean().exec()).map(plain);
  }
  async proposal(id: string) {
    await connectToDatabase();
    const row = await MultiWaySwapProposal.findById(id).session(this.cycleSession).lean().exec();
    return row ? plain(row) : null;
  }
  async insertProposal(record: MultiWayProposal) {
    const { id, ...fields } = record;
    await MultiWaySwapProposal.create([{ _id: new Types.ObjectId(id), ...fields }], { session: this.sessionForWrite() });
    await this.notify(record);
  }
  async saveProposal(record: MultiWayProposal, expectedVersion: number) {
    const { id, ...fields } = record;
    const result = await MultiWaySwapProposal.updateOne({ _id: id, status: "pending", version: expectedVersion },
      { $set: { ...fields, version: expectedVersion + 1 } }, { session: this.sessionForWrite(), runValidators: true });
    if (result.matchedCount !== 1) throw new ScheduleRequestError("This proposal changed. Refresh and try again.", 409);
    if (record.status !== "pending") await this.notify(record);
  }
  private async notify(record: MultiWayProposal) {
    const status = record.status;
    const title = status === "pending" ? "Three-way group swap found" : `Three-way group swap ${status}`;
    const message = status === "pending"
      ? "A compatible three-way group swap is ready. All three students must confirm before the swap deadline."
      : status === "completed" ? "All three students confirmed. Your complete timetable and group have been updated."
        : status === "declined" ? "A participant declined the proposal. Your schedule has not changed."
          : "This proposal is no longer eligible. Your schedule has not changed through this proposal.";
    for (const participant of record.participants) {
      const user = await User.findOne({ studentId: participant.studentId, role: "normalStudent", accountStatus: "active" })
        .select("_id email role").session(this.cycleSession).lean().exec();
      if (!user) continue;
      const recipient = { id: String(user._id), email: user.email, role: user.role };
      await notificationRepository.publishOnce(notificationPublishSchema.parse({
        recipientId: recipient.id, eventKey: `multi-way-swap:${record.id}:${status}`,
        title, message, category: "swap", actionUrl: `/student/swaps?term=${record.term}`,
        relatedEntity: { entityType: "multi_way_swap_proposal", entityId: record.id },
      }), recipient, this.sessionForWrite());
    }
  }
}
