import "server-only";
import { randomUUID } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User, type IUserDocument } from "@/models/User";
import { FinancialRecord } from "@/models/FinancialRecord";
import { FinancialReversalRequest } from "@/models/FinancialReversalRequest";
import { notificationRepository } from "@/repositories/notification.repository";
import { extraHoursFinancialReversalRepository } from "@/repositories/extraHoursFinancialReversal.repository";
import { FinancialReversalRequestError } from "@/services/financialReversalRequest.errors";
import { FINANCIAL_REVERSAL_PAGE_SIZE } from "@/constants/financialReversals";
import type { FinancialReversalQuery } from "@/validators/financialReversalRequest.validator";
import type { ReversalCharge, FinancialReversalWorkspace } from "@/types/financialReversalRequest.types";
import { normalizeWalletAmount } from "@/utils/wallet.utils";

const eligibleChargeFilter = { $or: [
  { recordType: "payment" as const, status: "paid" as const, settlementOption: { $in: ["wallet" as const, "gateway" as const] } },
  { recordType: "deferredCharge" as const, status: "deferred" as const, settlementOption: "installment" as const },
] };

function chargeDto(record: { _id: unknown; studentId: string; extraHoursRequestId?: unknown; amount: number; referenceNumber: string; settlementOption?: string | null; recordType: string }): ReversalCharge {
  return {
    id: String(record._id), studentId: record.studentId, extraHoursRequestId: String(record.extraHoursRequestId),
    action: record.recordType === "payment" ? "refund" : "cancel", amount: record.amount,
    referenceNumber: record.referenceNumber, settlementOption: record.settlementOption ?? "",
  };
}

/** Actor and ownership checks are repeated inside the mutation transaction. */
export class FinancialReversalRequestRepository {
  async findActor(id: string) {
    await connectToDatabase();
    return User.findById(id).exec();
  }

  private async scope(actor: IUserDocument, studentId: string | undefined, session?: ClientSession) {
    if (actor.role === "coordinator") return studentId ? { studentId } : {};
    if (actor.role === "advisingStudent") {
      if (!actor.studentId || (studentId && studentId !== actor.studentId)) {
        throw new FinancialReversalRequestError("You can access only your own reversal requests.", 403);
      }
      return { studentId: actor.studentId };
    }
    const students = await User.find({
      role: "advisingStudent", accountStatus: "active", assignedAdvisorId: actor._id,
      ...(studentId ? { studentId } : {}),
    }).select("studentId").session(session ?? null).lean().exec();
    if (studentId && students.length === 0) throw new FinancialReversalRequestError("This student is not assigned to you.", 403);
    return { studentId: { $in: students.map(student => student.studentId!) } };
  }

  async workspace(actor: IUserDocument, query: FinancialReversalQuery): Promise<FinancialReversalWorkspace> {
    await connectToDatabase();
    const scope = await this.scope(actor, query.studentId);
    const filter = { ...scope, ...(query.status ? { status: query.status } : {}) };
    const chargeFilter = { ...scope, ...eligibleChargeFilter, extraHoursRequestId: { $type: "objectId" as const }, reversalReason: null };
    const size = FINANCIAL_REVERSAL_PAGE_SIZE;
    const [requests, count, charges, chargeCount] = await Promise.all([
      FinancialReversalRequest.find(filter).sort({ createdAt: -1, _id: -1 }).skip((query.page - 1) * size).limit(size).lean().exec(),
      FinancialReversalRequest.countDocuments(filter).exec(),
      actor.role === "coordinator" ? Promise.resolve([]) : FinancialRecord.find(chargeFilter).sort({ createdAt: -1, _id: -1 }).skip((query.chargePage - 1) * size).limit(size).lean().exec(),
      actor.role === "coordinator" ? Promise.resolve(0) : FinancialRecord.countDocuments(chargeFilter).exec(),
    ]);
    const pending = await FinancialReversalRequest.find({ financialRecordId: { $in: charges.map(charge => charge._id) }, status: "pending" })
      .select("_id financialRecordId").lean().exec();
    const pendingByCharge = new Map(pending.map(request => [String(request.financialRecordId), String(request._id)]));
    return {
      requests: requests.map(request => ({
        id: String(request._id), financialRecordId: String(request.financialRecordId),
        studentId: request.studentId, extraHoursRequestId: String(request.extraHoursRequestId),
        action: request.action, amount: request.amount, referenceNumber: request.referenceNumber,
        settlementOption: request.settlementOption, reason: request.reason, status: request.status,
        requestedByName: request.requestedByName, requestedByRole: request.requestedByRole,
        submittedAt: request.createdAt.toISOString(), responseNote: request.responseNote ?? null,
        resolvedByName: request.resolvedByName ?? null, resolvedAt: request.resolvedAt?.toISOString() ?? null,
      })),
      charges: charges.map(charge => ({ ...chargeDto(charge), pendingRequestId: pendingByCharge.get(String(charge._id)) })), page: query.page, totalPages: Math.max(1, Math.ceil(count / size)),
      chargePage: query.chargePage, chargeTotalPages: Math.max(1, Math.ceil(chargeCount / size)),
      canSubmit: actor.role !== "coordinator", canReview: actor.role === "coordinator",
      canFilterStudents: actor.role !== "advisingStudent",
    };
  }

  async submit(actor: IUserDocument, financialRecordId: string, reason: string) {
    const connection = await connectToDatabase();
    await FinancialReversalRequest.init();
    await notificationRepository.preparePublication();
    const session = await connection.startSession();
    try {
      return await session.withTransaction(async () => {
        const current = await this.activeActor(actor, session);
        const scope = await this.scope(current, undefined, session);
        const record = await FinancialRecord.findOne({ _id: new Types.ObjectId(financialRecordId), ...scope, ...eligibleChargeFilter, reversalReason: null }).session(session).lean().exec();
        if (!record || !record.extraHoursRequestId || !record.term) throw new FinancialReversalRequestError("An eligible extra-hours charge was not found.", 404);
        const student = await User.findOne({ studentId: record.studentId, role: "advisingStudent", accountStatus: "active" }).session(session).lean().exec();
        if (!student) throw new FinancialReversalRequestError("An active advising student was not found.", 404);
        const linked = await connection.connection.db!.collection("extra_hours_requests").findOne({
          _id: record.extraHoursRequestId, financialRecordId: record._id, studentId: record.studentId,
          coordinatorDecision: "approved",
        }, { session });
        const expectedStatus = record.recordType === "payment" ? "paid" : "deferredToNextInstallment";
        const amount = normalizeWalletAmount(record.amount);
        if (!linked || String(linked.term) !== String(record.term) || linked.settlementStatus !== expectedStatus || linked.settlementOption !== record.settlementOption
          || amount === null || amount <= 0 || record.currency !== "EGP" || normalizeWalletAmount(linked.totalCost) !== amount) {
          throw new FinancialReversalRequestError("The charge and extra-hours request are inconsistent or no longer eligible.", 409);
        }
        if (await FinancialReversalRequest.exists({ financialRecordId: record._id, status: "pending" }).session(session)) {
          throw new FinancialReversalRequestError("A request for this charge is already pending.", 409);
        }
        // Serialize submission with direct reversal and another submission for this charge.
        const touched = await FinancialRecord.updateOne({ _id: record._id, status: record.status }, { $set: { updatedAt: new Date() } }, { session }).exec();
        if (!touched.matchedCount) throw new FinancialReversalRequestError("This charge changed. Refresh and try again.", 409);
        const request = new FinancialReversalRequest({
          financialRecordId: record._id, extraHoursRequestId: record.extraHoursRequestId,
          studentId: record.studentId, term: record.term, action: record.recordType === "payment" ? "refund" : "cancel",
          amount, referenceNumber: record.referenceNumber, settlementOption: record.settlementOption,
          reason, requestedBy: current._id, requestedByName: current.fullName, requestedByRole: current.role,
        });
        await request.save({ session });
        const coordinators = await User.find({ role: "coordinator", accountStatus: "active" }).select("_id email role").session(session).lean().exec();
        for (const coordinator of coordinators) {
          const recipient = { id: String(coordinator._id), email: coordinator.email, role: coordinator.role };
          await notificationRepository.publishOnce({
            recipientId: recipient.id, eventKey: `financial-reversal:${request._id}:submitted:v1`, category: "financial",
            title: "Refund or cancellation request awaiting review",
            message: `${current.fullName} requested a ${request.action === "refund" ? "refund" : "deferred-charge cancellation"} for student ${record.studentId}.`,
            actionUrl: "/coordinator/financial-reversals", relatedEntity: { entityType: "financial_reversal_request", entityId: String(request._id) },
          }, recipient, session);
        }
        return { id: String(request._id), status: "pending" as const };
      });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === 11000) {
        throw new FinancialReversalRequestError("A request for this charge is already pending.", 409);
      }
      throw error;
    } finally { await session.endSession(); }
  }

  private async activeActor(actor: IUserDocument, session: ClientSession) {
    const current = await User.findOne({ _id: actor._id, accountStatus: "active", role: actor.role }).session(session).exec();
    if (!current || (current.role === "advisor" && current.inAdvisingSystem !== true)) {
      throw new FinancialReversalRequestError("Your access changed. Sign in again.", 403);
    }
    return current;
  }

  async decide(actor: IUserDocument, requestId: string, decision: "approved" | "rejected", note: string) {
    const connection = await connectToDatabase();
    await notificationRepository.preparePublication();
    const session = await connection.startSession();
    try {
      return await session.withTransaction(async () => {
        const current = await this.activeActor(actor, session);
        const request = await FinancialReversalRequest.findOneAndUpdate({ _id: requestId, status: "pending" }, {
          $set: { status: decision, responseNote: note, resolvedBy: current._id, resolvedByName: current.fullName, resolvedAt: new Date() },
        }, { returnDocument: "after", runValidators: true, session }).exec();
        if (!request) throw new FinancialReversalRequestError("This request was already resolved or was not found. Refresh to see the latest decision.", 409);
        if (decision === "approved") {
          const charge = await FinancialRecord.findById(request.financialRecordId).session(session).lean().exec();
          if (!charge || charge.amount !== request.amount || String(charge.extraHoursRequestId) !== String(request.extraHoursRequestId)
            || charge.studentId !== request.studentId || String(charge.term) !== String(request.term)
            || charge.settlementOption !== request.settlementOption) {
            throw new FinancialReversalRequestError("The charge changed after this request was submitted. No reversal was executed.", 409);
          }
        }
        const result = decision === "approved" ? await extraHoursFinancialReversalRepository.reverseRecord({
          financialRecordId: String(request.financialRecordId), actorId: String(current._id),
          reason: `${request.reason}\nCoordinator response: ${note}`, refundReference: `REF-${randomUUID()}`, now: new Date(),
        }, session) : null;
        return { id: String(request._id), status: decision, result };
      });
    } finally { await session.endSession(); }
  }
}

export const financialReversalRequestRepository = new FinancialReversalRequestRepository();

