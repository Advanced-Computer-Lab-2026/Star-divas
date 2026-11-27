import "server-only";
import { studentNotificationRepository } from "./studentNotification.repository";
import { Types, type ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { User } from "@/models/User";
import { FinancialRecord } from "@/models/FinancialRecord";
import { UniversityInstallment } from "@/models/UniversityInstallment";
import { extraHoursDetails } from "./studentExtraHours.repository";
import { ExtraHoursPaymentError } from "@/services/extraHoursPayment.errors";
import type { Installment, PaymentAttempt, PaymentRepository, PaymentStore } from "@/types/extraHoursPayment.types";

const attemptsCollection = "extra_hours_payment_attempts";
function conflict(): never { throw new ExtraHoursPaymentError("conflict", "The request or wallet changed. Refresh before continuing."); }
class MongoPaymentStore implements PaymentStore {
  constructor(private readonly session: ClientSession) {}
  private async database() {
    const db = (await connectToDatabase()).connection.db;
    if (!db) throw new Error("Database handle is unavailable.");
    return db;
  }
  newId() { return new Types.ObjectId().toHexString(); }
  async account(id: string) {
    const row = await User.findById(id).select("studentId role accountStatus walletBalance fullName email").session(this.session).lean().exec();
    return row ? { id: String(row._id), studentId: row.studentId, role: row.role, accountStatus: row.accountStatus,
      walletBalance: row.walletBalance, fullName: row.fullName, email: row.email } : null;
  }
  async request(id: string, studentId: string) {
    const row = await (await this.database()).collection("extra_hours_requests").findOne({ _id: new Types.ObjectId(id), studentId }, { session: this.session });
    return row ? { ...extraHoursDetails(row), studentId: row.studentId, term: row.term ? String(row.term) : null,
      coordinatorDecision: row.coordinatorDecision, financialRecordId: row.financialRecordId ? String(row.financialRecordId) : null,
      gatewayAttemptId: row.gatewayAttemptId ? String(row.gatewayAttemptId) : null, reversedAt: row.reversedAt ?? null } : null;
  }
  async paidRecord(id: string) {
    const row = await FinancialRecord.findById(id).select("referenceNumber amount settlementOption status extraHoursRequestId studentId term currency recordType createdAt").session(this.session).lean().exec();
    return row ? { reference: row.referenceNumber, amount: row.amount, method: row.settlementOption, status: row.status,
      requestId: String(row.extraHoursRequestId), studentId: row.studentId, term: String(row.term), currency: row.currency,
      recordType: row.recordType, confirmedAt: row.createdAt?.toISOString() } : null;
  }
  async references(term: string, courses: Array<{ code: string; creditHours: number }>) {
    const db = await this.database();
    const foundTerm = await db.collection("terms").findOne({ _id: new Types.ObjectId(term) }, { session: this.session, projection: { _id: 1 } });
    const foundCourses = await db.collection("courses").find({ code: { $in: courses.map(course => course.code) } },
      { session: this.session, projection: { code: 1, creditHours: 1 } }).toArray();
    return Boolean(foundTerm) && foundCourses.length === courses.length && courses.every(course => foundCourses.some(found => found.code === course.code && found.creditHours === course.creditHours));
  }
  async hasRecordReference(reference: string) {
    return Boolean(await FinancialRecord.exists({ referenceNumber: reference }).session(this.session).exec());
  }
  async debit(id: string, balance: number, nextBalance: number) {
    const result = await User.updateOne({ _id: id, role: "advisingStudent", accountStatus: "active", walletBalance: balance },
      { $set: { walletBalance: nextBalance } }, { session: this.session }).exec();
    if (result.modifiedCount !== 1) conflict();
  }
  async record(input: Parameters<PaymentStore["record"]>[0]) {
    await FinancialRecord.create([{ _id: new Types.ObjectId(input.id), studentId: input.studentId, extraHoursRequestId: new Types.ObjectId(input.requestId),
      term: new Types.ObjectId(input.term), recordType: "payment", amount: input.amount, currency: "EGP", settlementOption: input.method,
      status: input.status, referenceNumber: input.reference, resultingWalletBalance: input.resultingBalance, createdAt: input.now, updatedAt: input.now }], { session: this.session });
    await studentNotificationRepository.publish({ studentId: input.studentId, entityId: input.id,
      event: input.status === "paid" ? "paymentPaid" : input.status === "cancelled" ? "paymentCancelled" : "paymentFailed" }, this.session);
  }
  async settle(id: string, recordId: string, method: "wallet" | "gateway", now: Date) {
    const result = await (await this.database()).collection("extra_hours_requests").updateOne({ _id: new Types.ObjectId(id), coordinatorDecision: "approved",
      settlementStatus: { $in: ["awaitingPaymentChoice", "failed"] }, financialRecordId: null, reversedAt: null }, {
      $set: { settlementStatus: "paid", settlementOption: method, financialRecordId: new Types.ObjectId(recordId), activatedAt: now, updatedAt: now },
      $inc: { paymentChoiceVersion: 1 },
    }, { session: this.session });
    if (result.modifiedCount !== 1) conflict();
  }
  async claim(attempt: PaymentAttempt, version: number) {
    const db = await this.database();
    const account = await User.updateOne({ _id: attempt.userId, studentId: attempt.studentId, accountStatus: "active", role: "advisingStudent" },
      { $inc: { __v: 1 } }, { session: this.session }).exec();
    if (account.modifiedCount !== 1) conflict();
    const result = await db.collection("extra_hours_requests").updateOne({ _id: new Types.ObjectId(attempt.requestId), studentId: attempt.studentId,
      coordinatorDecision: "approved", paymentChoice: "payNow", paymentChoiceVersion: version, gatewayAttemptId: null,
      settlementStatus: "awaitingPaymentChoice", settlementOption: null, financialRecordId: null, reversedAt: null },
    { $set: { gatewayAttemptId: new Types.ObjectId(attempt.id), updatedAt: new Date() } }, { session: this.session });
    if (result.modifiedCount !== 1) conflict();
    const { id, ...stored } = attempt;
    await db.collection(attemptsCollection).insertOne({ _id: new Types.ObjectId(id), ...stored,
      requestId: new Types.ObjectId(stored.requestId), userId: new Types.ObjectId(stored.userId), createdAt: new Date(), updatedAt: new Date() }, { session: this.session });
  }
  async attemptByOrder(orderId: number): Promise<PaymentAttempt | null> {
    const row = await (await this.database()).collection(attemptsCollection).findOne({ orderId }, { session: this.session });
    return row ? { id: String(row._id), requestId: String(row.requestId), studentId: row.studentId, userId: String(row.userId),
      status: row.status, amount: row.amount, orderId: row.orderId, transactionId: row.transactionId,
      terminalVerifiedAt: row.terminalVerifiedAt instanceof Date ? row.terminalVerifiedAt.toISOString() : null,
      previousAttemptId: row.previousAttemptId ? String(row.previousAttemptId) : null, supersededBy: row.supersededBy ? String(row.supersededBy) : null } as PaymentAttempt : null;
  }
  async finishAttempt(id: string, status: "paid" | "failed" | "cancelled", transactionId: number) {
    const result = await (await this.database()).collection(attemptsCollection).updateOne({ _id: new Types.ObjectId(id), status: { $in: ["creating", "pending", "failed", "cancelled"] } },
      { $set: { status, transactionId, terminalVerifiedAt: new Date(), updatedAt: new Date() } }, { session: this.session });
    if (result.matchedCount !== 1) conflict();
  }
  async failRequest(id: string, status: "failed" | "cancelled" = "failed") {
    const result = await (await this.database()).collection("extra_hours_requests").updateOne({ _id: new Types.ObjectId(id), settlementStatus: { $in: ["awaitingPaymentChoice", "failed", "cancelled"] }, financialRecordId: null },
      { $set: { settlementStatus: status, updatedAt: new Date() } }, { session: this.session });
    if (result.modifiedCount !== 1) conflict();
  }
  async attemptById(id: string) {
    const row = await (await this.database()).collection(attemptsCollection).findOne({ _id: new Types.ObjectId(id) }, { session: this.session });
    return row ? { id: String(row._id), requestId: String(row.requestId), userId: String(row.userId), studentId: row.studentId, amount: row.amount,
      status: row.status, orderId: row.orderId, transactionId: row.transactionId,
      terminalVerifiedAt: row.terminalVerifiedAt instanceof Date ? row.terminalVerifiedAt.toISOString() : null,
      previousAttemptId: row.previousAttemptId ? String(row.previousAttemptId) : null, supersededBy: row.supersededBy ? String(row.supersededBy) : null } as PaymentAttempt : null;
  }
  async claimRetry(attempt: PaymentAttempt, previousId: string, version: number) {
    const db = await this.database();
    await this.touchAccount(attempt.userId, attempt.studentId);
    const prior = await db.collection(attemptsCollection).updateOne({ _id: new Types.ObjectId(previousId), requestId: new Types.ObjectId(attempt.requestId),
      userId: new Types.ObjectId(attempt.userId), status: { $in: ["failed", "cancelled"] }, terminalVerifiedAt: { $type: "date" }, supersededBy: null },
      { $set: { supersededBy: new Types.ObjectId(attempt.id), updatedAt: new Date() } }, { session: this.session });
    if (prior.modifiedCount !== 1) conflict();
    const claimed = await db.collection("extra_hours_requests").updateOne({ _id: new Types.ObjectId(attempt.requestId), studentId: attempt.studentId,
      coordinatorDecision: "approved", paymentChoice: "payNow", paymentChoiceVersion: version, gatewayAttemptId: new Types.ObjectId(previousId),
      settlementStatus: { $in: ["failed", "cancelled"] }, settlementOption: null, financialRecordId: null, reversedAt: null, paymentReconciliationRequired: { $ne: true } },
      { $set: { gatewayAttemptId: new Types.ObjectId(attempt.id), settlementStatus: "awaitingPaymentChoice", updatedAt: new Date() }, $inc: { paymentChoiceVersion: 1 } }, { session: this.session });
    if (claimed.modifiedCount !== 1) conflict();
    const { id, ...stored } = attempt;
    await db.collection(attemptsCollection).insertOne({ _id: new Types.ObjectId(id), ...stored, requestId: new Types.ObjectId(attempt.requestId),
      userId: new Types.ObjectId(attempt.userId), previousAttemptId: new Types.ObjectId(previousId), createdAt: new Date(), updatedAt: new Date() }, { session: this.session });
  }
  async reconcileAttempt(requestId: string, attemptId: string, transactionId: number) {
    const db = await this.database();
    await db.collection(attemptsCollection).updateOne({ _id: new Types.ObjectId(attemptId) },
      { $set: { status: "reconciliation", updatedAt: new Date() }, $addToSet: { reconciliationTransactionIds: transactionId } }, { session: this.session });
    await db.collection("extra_hours_requests").updateOne({ _id: new Types.ObjectId(requestId) },
      { $set: { paymentReconciliationRequired: true, paymentReconciliationAt: new Date() } }, { session: this.session });
  }
  async nextInstallment(studentId: string, now: Date) {
    const row = await UniversityInstallment.findOne({ active: true, studentIds: studentId, dueAt: { $gt: now } })
      .select("label dueAt version").sort({ dueAt: 1, _id: 1 }).session(this.session).lean().exec();
    return row ? { id: String(row._id), label: row.label, dueAt: row.dueAt instanceof Date ? row.dueAt.toISOString() : row.dueAt, version: row.version } : null;
  }
  async lockInstallment(installment: Installment, studentId: string) {
    const result = await UniversityInstallment.updateOne({ _id: new Types.ObjectId(installment.id), active: true,
      studentIds: studentId, dueAt: new Date(installment.dueAt), version: installment.version }, { $inc: { version: 1 } }, { session: this.session }).exec();
    if (result.modifiedCount !== 1) conflict();
  }
  async touchAccount(userId: string, studentId: string) {
    const result = await User.updateOne({ _id: userId, studentId, role: "advisingStudent", accountStatus: "active" },
      { $inc: { __v: 1 } }, { session: this.session }).exec();
    if (result.modifiedCount !== 1) conflict();
  }
  async recordDeferred(input: Parameters<PaymentStore["recordDeferred"]>[0]) {
    await FinancialRecord.create([{ _id: new Types.ObjectId(input.id), studentId: input.studentId, extraHoursRequestId: new Types.ObjectId(input.requestId),
      term: new Types.ObjectId(input.term), recordType: "deferredCharge", amount: input.amount, currency: "EGP", settlementOption: "installment", status: "deferred",
      referenceNumber: input.reference, installmentPeriod: input.installment.label, installmentId: new Types.ObjectId(input.installment.id),
      installmentDueAt: new Date(input.installment.dueAt), installmentVersion: input.installment.version, confirmedAt: input.now,
      resultingWalletBalance: null, createdAt: input.now, updatedAt: input.now }], { session: this.session });
    await studentNotificationRepository.publish({ studentId: input.studentId, entityId: input.id, event: "chargeDeferred" }, this.session);
  }
  async defer(requestId: string, recordId: string, version: number, now: Date) {
    const result = await (await this.database()).collection("extra_hours_requests").updateOne({ _id: new Types.ObjectId(requestId), coordinatorDecision: "approved",
      paymentChoice: "nextInstallment", paymentChoiceVersion: version, settlementStatus: "awaitingPaymentChoice", settlementOption: null,
      financialRecordId: null, gatewayAttemptId: null, reversedAt: null }, { $set: { settlementStatus: "deferredToNextInstallment", settlementOption: "installment",
      financialRecordId: new Types.ObjectId(recordId), activatedAt: now, updatedAt: now }, $inc: { paymentChoiceVersion: 1 } }, { session: this.session });
    if (result.modifiedCount !== 1) conflict();
  }
  async deferredRecord(id: string) {
    const row = await FinancialRecord.findById(id).select("extraHoursRequestId studentId term recordType amount currency settlementOption status referenceNumber installmentId installmentPeriod installmentDueAt installmentVersion confirmedAt")
      .session(this.session).lean().exec();
    return row ? { requestId: String(row.extraHoursRequestId), studentId: row.studentId, term: String(row.term), status: row.status, method: row.settlementOption,
      recordType: row.recordType, currency: row.currency, reference: row.referenceNumber, amount: row.amount,
      installment: { id: String(row.installmentId), label: row.installmentPeriod, dueAt: row.installmentDueAt?.toISOString(), version: row.installmentVersion },
      confirmedAt: row.confirmedAt?.toISOString() } : null;
  }
}
export class ExtraHoursPaymentRepository implements PaymentRepository {
  async transaction<T>(work: (store: PaymentStore) => Promise<T>): Promise<T> {
    const connection = await connectToDatabase();
    const db = connection.connection.db;
    if (!db) throw new Error("Database handle is unavailable.");
    // Writers depend on uniqueness; never provision indexes implicitly on shared data.
    try {
      const indexes = await db.collection("financial_records").listIndexes().toArray();
      const attemptIndexes = await db.collection(attemptsCollection).listIndexes().toArray();
      if (!indexes.some(index => index.unique && !index.partialFilterExpression && !index.sparse && index.key.referenceNumber === 1 && Object.keys(index.key).length === 1) ||
          !attemptIndexes.some(index => index.unique && index.key.orderId === 1 && index.partialFilterExpression)) throw new Error("Missing indexes.");
    } catch { throw new ExtraHoursPaymentError("unavailable", "Payment storage is not configured. Contact university administration."); }
    await studentNotificationRepository.prepare();
    const session = await connection.startSession();
    try { return await session.withTransaction(() => work(new MongoPaymentStore(session))); }
    finally { await session.endSession(); }
  }
  async bindOrder(attemptId: string, orderId: number) {
    const db = (await connectToDatabase()).connection.db!;
    const result = await db.collection(attemptsCollection).updateOne({ _id: new Types.ObjectId(attemptId), status: "creating", orderId: null },
      { $set: { orderId, status: "pending", updatedAt: new Date() } });
    if (result.modifiedCount !== 1) throw new ExtraHoursPaymentError("unavailable", "Checkout confirmation needs reconciliation. Do not start a second payment.");
  }
}
export const extraHoursPaymentRepository = new ExtraHoursPaymentRepository();
