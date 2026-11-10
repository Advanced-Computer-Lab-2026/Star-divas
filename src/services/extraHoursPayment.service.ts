import type { DeferredResult, InstallmentPreview, PaymentAccount, PaymentActor, PaymentRepository, PaymentResult, PaymentStore, PaymobPort, PaymobTransaction } from "@/types/extraHoursPayment.types";
import { deferredRecordSchema, installmentSchema, storedPaymentRequestSchema, paidReceiptRecordSchema } from "@/validators/extraHoursPayment.validator";
import type { ExtraHoursReceipt } from "@/types/extraHoursReceipt.types";
import { normalizeWalletAmount } from "@/utils/wallet.utils";
import { ExtraHoursPaymentError } from "./extraHoursPayment.errors";

function conflict(message = "This request changed or is no longer payable. Refresh before continuing."): never { throw new ExtraHoursPaymentError("conflict", message); }
function authorize(actor: PaymentActor | null) {
  if (!actor || actor.accountStatus !== "active" || !/^[a-f0-9]{24}$/i.test(actor.userId)) throw new ExtraHoursPaymentError("authentication", "Sign in to pay for extra hours.");
  if (actor.role !== "advisingStudent") throw new ExtraHoursPaymentError("access", "Only the owning Advising Student can pay.");
}
async function owner(store: PaymentStore, actor: PaymentActor | null): Promise<PaymentAccount & { studentId: string }> {
  if (!actor || actor.accountStatus !== "active") throw new ExtraHoursPaymentError("authentication", "Sign in to pay for extra hours.");
  if (actor.role !== "advisingStudent") throw new ExtraHoursPaymentError("access", "Only the owning Advising Student can pay.");
  const account = await store.account(actor.userId);
  if (!account || account.accountStatus !== "active") throw new ExtraHoursPaymentError("authentication", "Sign in to continue.");
  if (account.role !== "advisingStudent" || !account.studentId) throw new ExtraHoursPaymentError("access", "Your account cannot make this payment.");
  return account as PaymentAccount & { studentId: string };
}
async function readRequest(store: PaymentStore, id: string, studentId: string) {
  const row = await store.request(id, studentId);
  if (!row) throw new ExtraHoursPaymentError("notFound", "Extra-hours request not found.");
  const result = storedPaymentRequestSchema.safeParse(row);
  if (!result.success) throw new ExtraHoursPaymentError("unavailable", "The approved payment details are incomplete or inconsistent. Contact university administration.");
  if (!await store.references(result.data.term, result.data.courses)) throw new ExtraHoursPaymentError("unavailable", "The approved term or course references are unavailable. Contact university administration.");
  return result.data;
}
type PayRequest = Awaited<ReturnType<typeof readRequest>>;
function payable(request: PayRequest, version: number) {
  if (request.coordinatorDecision !== "approved" || request.paymentChoice !== "payNow" || request.paymentChoiceVersion !== version ||
      request.settlementStatus !== "awaitingPaymentChoice" || request.settlementOption !== null || request.financialRecordId || request.reversedAt != null || request.gatewayAttemptId || request.paymentReconciliationRequired) conflict();
}
async function paid(store: PaymentStore, request: PayRequest): Promise<PaymentResult> {
  if (!request.financialRecordId || request.settlementStatus !== "paid") conflict();
  const record = await store.paidRecord(request.financialRecordId);
  if (!record || record.status !== "paid" || record.amount !== request.totalCost || record.requestId !== request.id || record.studentId !== request.studentId ||
      (record.method !== "wallet" && record.method !== "gateway")) throw new ExtraHoursPaymentError("unavailable", "Payment record is unavailable.");
  return { status: "paid", reference: record.reference, amount: record.amount, method: record.method };
}
function deferrable(request: PayRequest) {
  if (request.coordinatorDecision !== "approved" || request.paymentChoice !== "nextInstallment" || request.settlementStatus !== "awaitingPaymentChoice" ||
    request.financialRecordId || request.settlementOption !== null || request.gatewayAttemptId || request.reversedAt != null || request.paymentReconciliationRequired) conflict();
}
async function deferred(store: PaymentStore, request: PayRequest): Promise<DeferredResult> {
  if (!request.financialRecordId || request.settlementOption !== "installment") conflict();
  const parsed = deferredRecordSchema.safeParse(await store.deferredRecord(request.financialRecordId));
  if (!parsed.success || parsed.data.requestId !== request.id || parsed.data.studentId !== request.studentId || parsed.data.term !== request.term || parsed.data.amount !== request.totalCost) {
    throw new ExtraHoursPaymentError("unavailable", "Your deferred confirmation is unavailable. Contact university administration.");
  }
  return { status: "deferredToNextInstallment", reference: parsed.data.reference, amount: parsed.data.amount, installment: parsed.data.installment, confirmedAt: parsed.data.confirmedAt };
}
export class ExtraHoursPaymentService {
  constructor(private readonly repository: PaymentRepository, private readonly paymob: PaymobPort) {}
  async receipt(actor: PaymentActor | null, id: string): Promise<ExtraHoursReceipt> {
    authorize(actor);
    return this.repository.transaction(async store => {
      const account = await owner(store, actor), request = await readRequest(store, id, account.studentId);
      if (request.coordinatorDecision !== "approved" || request.reversedAt != null || request.paymentReconciliationRequired ||
          !request.financialRecordId) conflict("A receipt or confirmation is only available for a current completed settlement.");
      const common = { requestId: request.id, studentId: account.studentId, academicYear: request.academicYear,
        season: request.season, courses: request.courses, amount: request.totalCost };
      if (request.settlementStatus === "deferredToNextInstallment") {
        const result = await deferred(store, request);
        return { ...common, kind: "deferred", reference: result.reference, method: "installment",
          confirmedAt: result.confirmedAt, installment: result.installment };
      }
      if (request.settlementStatus !== "paid") conflict("This request has no completed payment.");
      const parsed = paidReceiptRecordSchema.safeParse(await store.paidRecord(request.financialRecordId));
      if (!parsed.success || parsed.data.requestId !== request.id || parsed.data.studentId !== account.studentId ||
          parsed.data.term !== request.term || parsed.data.amount !== request.totalCost || parsed.data.method !== request.settlementOption) {
        throw new ExtraHoursPaymentError("unavailable", "Your payment receipt is unavailable. Contact university administration.");
      }
      return { ...common, kind: "paid", reference: parsed.data.reference, method: parsed.data.method,
        confirmedAt: parsed.data.confirmedAt, installment: null };
    });
  }
  async installmentPreview(actor: PaymentActor | null, id: string): Promise<InstallmentPreview> {
    authorize(actor);
    return this.repository.transaction(async store => {
      const account = await owner(store, actor), request = await readRequest(store, id, account.studentId);
      if (request.settlementStatus === "deferredToNextInstallment") return { state: "confirmed", confirmation: await deferred(store, request) };
      deferrable(request);
      const next = await store.nextInstallment(account.studentId, new Date());
      if (!next) return { state: "unavailable", message: "No upcoming university installment is configured for you. Choose Pay now or contact university administration." };
      const parsed = installmentSchema.safeParse(next);
      if (!parsed.success) throw new ExtraHoursPaymentError("unavailable", "Your next installment details are unavailable.");
      return { state: "available", amount: request.totalCost, installment: parsed.data };
    });
  }
  async confirmInstallment(actor: PaymentActor | null, id: string, input: { expectedVersion: number; installmentId: string; installmentVersion: number }): Promise<DeferredResult> {
    authorize(actor);
    return this.repository.transaction(async store => {
      const account = await owner(store, actor), request = await readRequest(store, id, account.studentId);
      if (request.settlementStatus === "deferredToNextInstallment") return deferred(store, request);
      deferrable(request);
      if (request.paymentChoiceVersion !== input.expectedVersion) conflict();
      const now = new Date();
      const parsed = installmentSchema.safeParse(await store.nextInstallment(account.studentId, now));
      if (!parsed.success) throw new ExtraHoursPaymentError("unavailable", "No valid upcoming installment is configured. No charge was created.");
      if (parsed.data.id !== input.installmentId || parsed.data.version !== input.installmentVersion || new Date(parsed.data.dueAt) <= now) conflict("Your next installment changed. Refresh its details before confirming.");
      await store.touchAccount(account.id, account.studentId);
      await store.lockInstallment(parsed.data, account.studentId);
      const recordId = store.newId(), reference = "EH-D-" + request.id;
      await store.recordDeferred({ id: recordId, requestId: request.id, studentId: account.studentId, term: request.term, amount: request.totalCost,
        reference, installment: parsed.data, now });
      await store.defer(request.id, recordId, input.expectedVersion, now);
      return { status: "deferredToNextInstallment", reference, amount: request.totalCost, installment: parsed.data, confirmedAt: now.toISOString() };
    });
  }
  async wallet(actor: PaymentActor | null, id: string, version: number): Promise<PaymentResult> {
    authorize(actor);
    return this.repository.transaction(async store => {
      const account = await owner(store, actor);
      const request = await readRequest(store, id, account.studentId);
      if (request.settlementStatus === "paid") return paid(store, request); // Safe replay after a lost response.
      payable(request, version);
      const balance = normalizeWalletAmount(account.walletBalance);
      if (balance === null) throw new ExtraHoursPaymentError("unavailable", "Your wallet balance is not recorded correctly. Contact university administration.");
      if (balance < request.totalCost) throw new ExtraHoursPaymentError("funds", "Your wallet has insufficient funds. No payment was made.");
      const nextBalance = normalizeWalletAmount((Math.round(balance * 100) - Math.round(request.totalCost * 100)) / 100);
      if (nextBalance === null) throw new ExtraHoursPaymentError("unavailable", "Your wallet balance cannot be updated safely.");
      const now = new Date(), recordId = store.newId(), reference = "EH-W-" + request.id;
      await store.debit(account.id, balance, nextBalance);
      await store.record({ id: recordId, requestId: id, studentId: account.studentId, term: request.term, amount: request.totalCost,
        method: "wallet", status: "paid", resultingBalance: nextBalance, reference, now });
      await store.settle(id, recordId, "wallet", now);
      return { status: "paid", reference, amount: request.totalCost, method: "wallet" };
    });
  }
  async checkout(actor: PaymentActor | null, id: string, version: number, phone: string) {
    authorize(actor);
    // Fail before claiming a request if no sandbox integration is configured.
    this.paymob.assertConfigured();
    const claim = await this.repository.transaction(async store => {
      const account = await owner(store, actor);
      const request = await readRequest(store, id, account.studentId);
      payable(request, version);
      const attemptId = store.newId();
      await store.claim({ id: attemptId, requestId: id, userId: account.id, studentId: account.studentId, amount: request.totalCost,
        status: "creating", orderId: null, transactionId: null }, version);
      return { attemptId, amount: request.totalCost, fullName: account.fullName, email: account.email };
    });
    // No database transaction spans the external network call. An uncertain result stays locked.
    const checkout = await this.paymob.create({ ...claim, phone });
    await this.repository.bindOrder(claim.attemptId, checkout.orderId);
    return { checkoutUrl: checkout.checkoutUrl };
  }
  async retry(actor: PaymentActor | null, id: string, input: { expectedVersion: number; attemptId: string; phone: string }) {
    authorize(actor); this.paymob.assertConfigured();
    const claim = await this.repository.transaction(async store => {
      const account = await owner(store, actor), request = await readRequest(store, id, account.studentId);
      if (request.coordinatorDecision !== "approved" || request.paymentChoice !== "payNow" || request.paymentChoiceVersion !== input.expectedVersion ||
          !["failed", "cancelled"].includes(request.settlementStatus) || request.financialRecordId || request.reversedAt != null ||
          request.settlementOption !== null || request.gatewayAttemptId !== input.attemptId || request.paymentReconciliationRequired) conflict();
      const previous = await store.attemptById(input.attemptId);
      if (!previous || previous.requestId !== request.id || previous.userId !== account.id || previous.studentId !== account.studentId || previous.amount !== request.totalCost ||
          previous.status !== request.settlementStatus || !previous.orderId || !previous.transactionId || !previous.terminalVerifiedAt ||
          !Number.isFinite(Date.parse(previous.terminalVerifiedAt)) || previous.supersededBy) conflict("A verified failed or cancelled gateway attempt is required before retrying.");
      const attemptId = store.newId();
      await store.claimRetry({ id: attemptId, requestId: id, userId: account.id, studentId: account.studentId, amount: request.totalCost,
        status: "creating", orderId: null, transactionId: null }, previous.id, input.expectedVersion);
      return { attemptId, amount: request.totalCost, fullName: account.fullName, email: account.email };
    });
    const checkout = await this.paymob.create({ ...claim, phone: input.phone });
    await this.repository.bindOrder(claim.attemptId, checkout.orderId);
    return this.repository.transaction(async store => {
      const account = await owner(store, actor), request = await readRequest(store, id, account.studentId);
      if (request.paymentReconciliationRequired) conflict("A late gateway confirmation needs university review. Do not make another payment.");
      if (request.settlementStatus === "paid") return paid(store, request);
      if (request.gatewayAttemptId !== claim.attemptId || request.settlementStatus !== "awaitingPaymentChoice") conflict();
      return { checkoutUrl: checkout.checkoutUrl };
    });
  }
  /** Caller must authenticate the Paymob signature before invoking this method. */
  async processVerifiedTransaction(transaction: PaymobTransaction) {
    return this.repository.transaction(async store => {
      const attempt = await store.attemptByOrder(transaction.order.id);
      if (!attempt) throw new ExtraHoursPaymentError("unavailable", "Payment order is not ready for confirmation. Retry the callback.");
      if (transaction.currency !== "EGP" || transaction.amount_cents !== Math.round(attempt.amount * 100)) conflict("Payment amount or currency mismatch.");
      if (transaction.pending || transaction.is_auth || transaction.is_refunded || (transaction.is_voided && transaction.success) || transaction.has_parent_transaction ||
          !transaction.is_standalone_payment) return { accepted: true, settled: false };
      const request = await readRequest(store, attempt.requestId, attempt.studentId);
      const success = transaction.success && !transaction.error_occured;
      if (attempt.status === "paid") {
        if (attempt.transactionId !== transaction.id && success) {
          await store.reconcileAttempt(request.id, attempt.id, transaction.id);
          return { accepted: true, settled: false, reconciliationRequired: true };
        }
        return { accepted: true, settled: request.settlementStatus === "paid" };
      }
      if (attempt.supersededBy || request.gatewayAttemptId !== attempt.id || request.paymentReconciliationRequired || attempt.status === "reconciliation") {
        if (success) await store.reconcileAttempt(request.id, attempt.id, transaction.id);
        return { accepted: true, settled: false, reconciliationRequired: success || request.paymentReconciliationRequired === true };
      }
      if (request.coordinatorDecision !== "approved" || request.gatewayAttemptId !== attempt.id || request.financialRecordId || request.reversedAt != null ||
          !["awaitingPaymentChoice", "failed", "cancelled"].includes(request.settlementStatus) || request.totalCost !== attempt.amount) conflict();
      const failedStatus = transaction.is_voided ? "cancelled" as const : "failed" as const;
      if (!success && attempt.status === failedStatus && attempt.transactionId === transaction.id) {
        await store.finishAttempt(attempt.id, failedStatus, transaction.id);
        return { accepted: true, settled: false };
      }
      const now = new Date();
      const reference = (success ? "PM-" : transaction.is_voided ? "PM-CANCEL-" : "PM-FAIL-") + transaction.id;
      if (await store.hasRecordReference(reference)) return { accepted: true, settled: false };
      const recordId = store.newId();
      await store.record({ id: recordId, requestId: request.id, studentId: attempt.studentId, term: request.term, amount: attempt.amount,
        method: "gateway", reference, status: success ? "paid" : failedStatus, resultingBalance: null, now });
      if (success) await store.settle(request.id, recordId, "gateway", now);
      else await store.failRequest(request.id, failedStatus);
      await store.finishAttempt(attempt.id, success ? "paid" : failedStatus, transaction.id);
      return { accepted: true, settled: success };
    });
  }
}
