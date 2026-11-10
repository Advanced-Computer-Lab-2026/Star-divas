import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { PDFDocument } from "pdf-lib";
import { createExtraHoursReceiptPdf } from "@/utils/extraHoursReceiptPdf.utils";
import { createExtraHoursReceiptHandler } from "@/lib/extraHoursPaymentApi";
import { ExtraHoursPaymentService } from "@/services/extraHoursPayment.service";
import { ExtraHoursPaymentError } from "@/services/extraHoursPayment.errors";
import { extraHoursPaySchema } from "@/validators/extraHoursPayment.validator";
import { verifyPaymobTransaction } from "@/utils/paymobHmac.utils";
import { createExtraHoursInstallmentHandler, createExtraHoursPaymentHandler, createExtraHoursRetryHandler, createPaymobCallbackHandler } from "@/lib/extraHoursPaymentApi";
import type { PaymentAccount, PaymentActor, PaymentAttempt, PaymentRepository, PaymentStore, PaymobPort, PaymobTransaction } from "@/types/extraHoursPayment.types";

const id = "000000000000000000000101", userId = "000000000000000000000001";
const actor: PaymentActor = { userId, role: "advisingStudent", accountStatus: "active" };
function request() { return { id, academicYear: "2026/2027", season: "Winter", studentId: "64-12345", term: "000000000000000000000201",
  requestedHours: 2, courses: [{ code: "CSEN 901", creditHours: 2, isRepeat: false, pricePerHour: 800, subtotal: 1600 }], totalCost: 1600,
  coordinatorNote: null, resolvedAt: null, submittedAt: "2026-11-08T10:00:00.000Z", coordinatorDecision: "approved", financialRecordId: null as string | null,
  reversedAt: null, gatewayAttemptId: null as string | null, paymentReconciliationRequired: false, paymentChoice: "payNow", paymentChoiceVersion: 1, settlementOption: null as string | null, settlementStatus: "awaitingPaymentChoice" }; }
function fixture() {
  let state = { account: { id: userId, studentId: "64-12345", role: "advisingStudent", accountStatus: "active", walletBalance: 5000,
    fullName: "Example Student", email: "example@student.guc.edu.eg" } as PaymentAccount | null,
    request: request() as ReturnType<typeof request> | null, records: [] as Parameters<PaymentStore["record"]>[0][], attempt: null as PaymentAttempt | null, previousAttempts: [] as PaymentAttempt[],
    installment: { id: "000000000000000000000401", label: "Fixture next installment", dueAt: "2099-12-01T10:00:00.000Z", version: 0 } as { id: string; label: string; dueAt: string; version: number } | null,
    deferred: [] as Parameters<PaymentStore["recordDeferred"]>[0][] };
  let failSettle = false, failProvider = false, calls = 0, config = true, nextId = 0x300;
  const store: PaymentStore = {
    newId: () => (++nextId).toString(16).padStart(24, "0"),
    async account() { return state.account; }, async request(_id, studentId) { return state.request?.studentId === studentId ? state.request : null; },
    async references() { return true; },
    async paidRecord(recordId) { const record = state.records.find(row => row.id === recordId); return record ? {
      reference: record.reference, amount: record.amount, method: record.method, status: record.status, requestId: record.requestId,
      studentId: record.studentId, term: record.term, currency: "EGP", recordType: "payment", confirmedAt: record.now.toISOString() } : null; },
    async hasRecordReference(reference) { return state.records.some(record => record.reference === reference); },
    async debit(_id, _balance, nextBalance) { state.account!.walletBalance = nextBalance; },
    async record(row) { state.records.push(row); },
    async settle(_id, recordId, method) { if (failSettle) throw new Error("Injected write failure"); Object.assign(state.request!, { financialRecordId: recordId, settlementStatus: "paid", settlementOption: method }); },
    async claim(attempt) { state.attempt = attempt; state.request!.gatewayAttemptId = attempt.id; },
    async attemptByOrder(orderId) { return state.attempt?.orderId === orderId ? state.attempt : state.previousAttempts.find(attempt => attempt.orderId === orderId) ?? null; },
    async attemptById(id) { return state.attempt?.id === id ? state.attempt : state.previousAttempts.find(attempt => attempt.id === id) ?? null; },
    async claimRetry(attempt) {
      state.attempt!.supersededBy = attempt.id; state.previousAttempts.push(state.attempt!); state.attempt = attempt;
      state.request!.gatewayAttemptId = attempt.id; state.request!.settlementStatus = "awaitingPaymentChoice"; state.request!.paymentChoiceVersion++;
    },
    async finishAttempt(id, status, transactionId) {
      const attempt = await store.attemptById(id); Object.assign(attempt!, { status, transactionId, terminalVerifiedAt: new Date().toISOString() });
    },
    async failRequest(_id, status = "failed") { state.request!.settlementStatus = status; },
    async reconcileAttempt(_id, attemptId) {
      const attempt = await store.attemptById(attemptId); attempt!.status = "reconciliation"; state.request!.paymentReconciliationRequired = true;
    },
    async nextInstallment() { return state.installment; },
    async lockInstallment() { state.installment!.version++; },
    async touchAccount() {},
    async recordDeferred(row) { state.deferred.push(row); },
    async defer(_id, recordId) {
      if (failSettle) throw new Error("Injected deferred write failure");
      Object.assign(state.request!, { financialRecordId: recordId, settlementStatus: "deferredToNextInstallment", settlementOption: "installment" });
      state.request!.paymentChoiceVersion++;
    },
    async deferredRecord(id) {
      const row = state.deferred.find(record => record.id === id);
      return row ? { requestId: row.requestId, studentId: row.studentId, term: row.term, status: "deferred", method: "installment", recordType: "deferredCharge", currency: "EGP",
        reference: row.reference, amount: row.amount, installment: row.installment, confirmedAt: row.now.toISOString() } : null;
    },
  };
  const repository: PaymentRepository = { async transaction(work) { const before = structuredClone(state); try { return await work(store); } catch (error) { state = before; throw error; } },
    async bindOrder(_id, orderId) { state.attempt!.orderId = orderId; state.attempt!.status = "pending"; } };
  const provider: PaymobPort = { assertConfigured() { if (!config) throw new ExtraHoursPaymentError("unavailable", "Unconfigured sandbox"); },
    async create() { calls++; if (failProvider) throw new ExtraHoursPaymentError("unavailable", "Uncertain result"); return { orderId: 122 + calls, checkoutUrl: "https://accept.paymob.com/unifiedcheckout/?publicKey=pk_test_example&clientSecret=example" }; } };
  return { service: new ExtraHoursPaymentService(repository, provider), state: () => state,
    failSettle: () => { failSettle = true; }, failProvider: () => { failProvider = true; }, unconfigure: () => { config = false; }, calls: () => calls };
}
function event(changes: Partial<PaymobTransaction> = {}): PaymobTransaction { return { id: 900, order: { id: 123 }, amount_cents: 160000, currency: "EGP", integration_id: 42,
  success: true, pending: false, is_auth: false, is_capture: false, is_refunded: false, is_voided: false, is_standalone_payment: true,
  error_occured: false, has_parent_transaction: false, ...changes }; }
test("wallet commits exact balance, immutable movement and activation once; replay does not charge again", async () => {
  const f = fixture(); const paid = await f.service.wallet(actor, id, 1);
  assert.equal(paid.amount, 1600); assert.equal(f.state().account!.walletBalance, 3400);
  assert.equal(f.state().records[0].resultingBalance, 3400); assert.equal(f.state().request!.settlementStatus, "paid");
  assert.deepEqual(await f.service.wallet(actor, id, 1), paid); assert.equal(f.state().records.length, 1);
});
test("wallet refuses insufficient, missing, negative and fractional balances", async () => {
  for (const walletBalance of [100, undefined, -1, 5000.001]) {
    const f = fixture(); f.state().account!.walletBalance = walletBalance;
    await assert.rejects(f.service.wallet(actor, id, 1), ExtraHoursPaymentError);
    assert.equal(f.state().records.length, 0); assert.equal(f.state().request!.settlementStatus, "awaitingPaymentChoice");
  }
});
test("settlement failure rolls back debit and financial insertion", async () => {
  const f = fixture(); f.failSettle(); await assert.rejects(f.service.wallet(actor, id, 1));
  assert.equal(f.state().account!.walletBalance, 5000); assert.equal(f.state().records.length, 0);
});
test("wrong role, deleted account, foreign request, stale choice and invalid prices cannot pay", async () => {
  const other = fixture(); await assert.rejects(other.service.wallet({ ...actor, role: "coordinator" }, id, 1));
  const deleted = fixture(); deleted.state().account = null; await assert.rejects(deleted.service.wallet(actor, id, 1));
  const foreign = fixture(); foreign.state().request!.studentId = "64-99999"; await assert.rejects(foreign.service.wallet(actor, id, 1));
  for (const patch of [{ paymentChoiceVersion: 2 }, { coordinatorDecision: "pending" }, { paymentChoice: "nextInstallment" },
    { totalCost: 1 }, { settlementStatus: "refunded" }, { gatewayAttemptId: id }]) {
    const f = fixture(); Object.assign(f.state().request!, patch); await assert.rejects(f.service.wallet(actor, id, 1)); assert.equal(f.state().records.length, 0);
  }
});
test("gateway claim blocks wallet/choice races and creates no entitlement before callback", async () => {
  const f = fixture(); await f.service.checkout(actor, id, 1, "+201000000000");
  assert.equal(f.state().account!.walletBalance, 5000); assert.equal(f.state().records.length, 0);
  assert.equal(f.state().request!.settlementStatus, "awaitingPaymentChoice");
  await assert.rejects(f.service.wallet(actor, id, 1)); await assert.rejects(f.service.checkout(actor, id, 1, "+201000000000"));
  assert.equal(f.calls(), 1);
});
test("unconfigured sandbox does not claim; uncertain provider call keeps its durable claim", async () => {
  const a = fixture(); a.unconfigure(); await assert.rejects(a.service.checkout(actor, id, 1, "+201000000000")); assert.equal(a.state().attempt, null);
  const b = fixture(); b.failProvider(); await assert.rejects(b.service.checkout(actor, id, 1, "+201000000000")); assert.equal(b.state().attempt?.status, "creating");
  await assert.rejects(b.service.wallet(actor, id, 1));
});
test("gateway success activates once without wallet mutation; duplicate callbacks are idempotent", async () => {
  const f = fixture(); await f.service.checkout(actor, id, 1, "+201000000000");
  assert.equal((await f.service.processVerifiedTransaction(event())).settled, true);
  assert.equal((await f.service.processVerifiedTransaction(event())).settled, true);
  assert.equal(f.state().records.length, 1); assert.equal(f.state().account!.walletBalance, 5000);
  assert.equal((await f.service.processVerifiedTransaction(event({ id: 901 }))).reconciliationRequired, true);
  assert.equal(f.state().records.length, 1);
});
test("failure/pending/auth/void callbacks never activate; failures remain visible", async () => {
  for (const change of [{ pending: true }, { is_auth: true }, { is_voided: true }, { success: false }]) {
    const f = fixture(); await f.service.checkout(actor, id, 1, "+201000000000");
    assert.equal((await f.service.processVerifiedTransaction(event(change))).settled, false);
    assert.notEqual(f.state().request!.settlementStatus, "paid");
    if (change.success === false) { await f.service.processVerifiedTransaction(event(change)); assert.equal(f.state().records.length, 1); assert.equal(f.state().records[0].status, "failed"); }
  }
});
test("wrong amounts/currencies/orders and a rollback cannot settle", async () => {
  const f = fixture(); await f.service.checkout(actor, id, 1, "+201000000000");
  for (const patch of [{ amount_cents: 1 }, { currency: "USD" }, { order: { id: 999 } }]) await assert.rejects(f.service.processVerifiedTransaction(event(patch)));
  f.failSettle(); await assert.rejects(f.service.processVerifiedTransaction(event())); assert.equal(f.state().records.length, 0);
});
test("a later verified success can settle a failed attempt without erasing its failed record", async () => {
  const f = fixture(); await f.service.checkout(actor, id, 1, "+201000000000");
  await f.service.processVerifiedTransaction(event({ success: false }));
  await f.service.processVerifiedTransaction(event());
  assert.deepEqual(f.state().records.map(record => record.status), ["failed", "paid"]);
  assert.equal(f.state().request!.settlementStatus, "paid");
});
test("strict payment input rejects card data, amount overrides and arbitrary methods", () => {
  for (const body of [{ method: "wallet", expectedVersion: 1, amount: 1 }, { method: "gateway", expectedVersion: 1, phone: "invalid" },
    { method: "gateway", expectedVersion: 1, phone: "+201000000000", cvv: "123" }, { method: "installment", expectedVersion: 1 }]) assert.equal(extraHoursPaySchema.safeParse(body).success, false);
});
test("Paymob signature is validated in documented order, with strict booleans and integration binding", () => {
  const obj = { ...event(), created_at: "2026-11-10T00:00:00", owner: 4, is_3d_secure: true, source_data: { pan: "2346", type: "card", sub_type: "MasterCard" } };
  // Deliberately independent of the implementation's field-array iteration.
  const content = "1600002026-11-10T00:00:00EGPfalsefalse90042truefalsefalsefalsetruefalse1234false2346MasterCardcardtrue";
  const signature = createHmac("sha512", "fixture-hmac").update(content).digest("hex");
  assert.equal(verifyPaymobTransaction({ type: "TRANSACTION", obj }, signature, { hmac: "fixture-hmac", integration: 42 }).id, 900);
  for (const patch of [{ amount_cents: 1 }, { success: "true" }, { order: { id: 456 } }]) assert.throws(() => verifyPaymobTransaction({ type: "TRANSACTION", obj: { ...obj, ...patch } }, signature, { hmac: "fixture-hmac", integration: 42 }));
  assert.throws(() => verifyPaymobTransaction({ type: "TRANSACTION", obj }, "bad", { hmac: "fixture-hmac", integration: 42 }));
  assert.throws(() => verifyPaymobTransaction({ type: "TRANSACTION", obj }, signature, { hmac: "fixture-hmac", integration: 43 }));
});
test("payment HTTP enforces origin/session/strict body, safe errors and private headers", async () => {
  const f = fixture(); const handler = createExtraHoursPaymentHandler(async () => actor, f.service);
  const context = { params: Promise.resolve({ id }) };
  const req = (origin = "https://example.test", body = '{"method":"wallet","expectedVersion":1}') => new Request("https://example.test/api/extra-hours/" + id + "/pay", { method: "POST", headers: { Origin: origin }, body });
  assert.equal((await handler(req("https://attacker.test"), context)).status, 403);
  assert.equal((await handler(req(undefined, "{"), context)).status, 400);
  const response = await handler(req(), context); assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "private, no-store");
  const callback = createPaymobCallbackHandler(f.service, () => { throw new ExtraHoursPaymentError("signature", "Invalid callback"); });
  assert.equal((await callback(new Request("https://example.test/api/payments/paymob/callback?hmac=bad", { method: "POST", body: "{}" }))).status, 403);
});

const installmentInput = { expectedVersion: 1, installmentId: "000000000000000000000401", installmentVersion: 0 };
test("installment preview is read-only and shows configured amount/date before confirmation", async () => {
  const f = fixture(); f.state().request!.paymentChoice = "nextInstallment";
  const quote = await f.service.installmentPreview(actor, id);
  assert.equal(quote.state, "available");
  assert.equal(f.state().deferred.length, 0); assert.equal(f.state().account!.walletBalance, 5000);
  assert.equal(f.state().request!.settlementStatus, "awaitingPaymentChoice");
});
test("deferred confirmation snapshots installment, activates once and never debits wallet", async () => {
  const f = fixture(); f.state().request!.paymentChoice = "nextInstallment";
  const result = await f.service.confirmInstallment(actor, id, installmentInput);
  assert.equal(result.status, "deferredToNextInstallment"); assert.equal(result.amount, 1600);
  assert.equal(result.installment.label, "Fixture next installment"); assert.equal(result.installment.version, 0);
  assert.equal(f.state().installment!.version, 1); assert.equal(f.state().account!.walletBalance, 5000);
  assert.equal(f.state().records.length, 0); assert.equal(f.state().deferred.length, 1);
  assert.deepEqual(await f.service.confirmInstallment(actor, id, installmentInput), result);
  f.state().installment!.label = "Changed configuration";
  const preview = await f.service.installmentPreview(actor, id);
  assert.equal(preview.state, "confirmed");
  if (preview.state === "confirmed") assert.equal(preview.confirmation.installment.label, "Fixture next installment");
  await assert.rejects(f.service.wallet(actor, id, 1));
});
test("unconfigured installment leaves choice/request/wallet untouched", async () => {
  const f = fixture(); f.state().request!.paymentChoice = "nextInstallment"; f.state().installment = null;
  assert.equal((await f.service.installmentPreview(actor, id)).state, "unavailable");
  await assert.rejects(f.service.confirmInstallment(actor, id, installmentInput));
  assert.equal(f.state().deferred.length, 0); assert.equal(f.state().account!.walletBalance, 5000);
});
test("changed, expired, malformed or stale installment confirmation is rejected", async () => {
  for (const patch of [{ id: "000000000000000000000402" }, { version: 1 }, { dueAt: "2000-01-01T10:00:00.000Z" }, { label: "" }]) {
    const f = fixture(); f.state().request!.paymentChoice = "nextInstallment"; Object.assign(f.state().installment!, patch);
    await assert.rejects(f.service.confirmInstallment(actor, id, installmentInput)); assert.equal(f.state().deferred.length, 0);
  }
  const stale = fixture(); stale.state().request!.paymentChoice = "nextInstallment";
  await assert.rejects(stale.service.confirmInstallment(actor, id, { ...installmentInput, expectedVersion: 0 }));
});
test("deferred transaction rollback removes charge and restores config version", async () => {
  const f = fixture(); f.state().request!.paymentChoice = "nextInstallment"; f.failSettle();
  await assert.rejects(f.service.confirmInstallment(actor, id, installmentInput));
  assert.equal(f.state().deferred.length, 0); assert.equal(f.state().installment!.version, 0);
  assert.equal(f.state().account!.walletBalance, 5000); assert.equal(f.state().request!.settlementStatus, "awaitingPaymentChoice");
});
test("wrong role, wrong saved choice, gateway claim and paid/refunded requests cannot defer", async () => {
  const denied = fixture(); await assert.rejects(denied.service.confirmInstallment({ ...actor, role: "coordinator" }, id, installmentInput));
  for (const patch of [{ paymentChoice: "payNow" }, { gatewayAttemptId: id }, { settlementStatus: "paid" }, { settlementStatus: "refunded" }, { coordinatorDecision: "rejected" }]) {
    const f = fixture(); f.state().request!.paymentChoice = "nextInstallment"; Object.assign(f.state().request!, patch);
    await assert.rejects(f.service.confirmInstallment(actor, id, installmentInput)); assert.equal(f.state().deferred.length, 0);
  }
});
test("installment HTTP preview is private and confirmation rejects foreign origin and client labels/amounts", async () => {
  const f = fixture(); f.state().request!.paymentChoice = "nextInstallment";
  const handler = createExtraHoursInstallmentHandler(async () => actor, f.service);
  const url = "https://example.test/api/extra-hours/" + id + "/installment", context = { params: Promise.resolve({ id }) };
  const preview = await handler(new Request(url), context);
  assert.equal(preview.status, 200); assert.equal(preview.headers.get("cache-control"), "private, no-store");
  const post = (body: unknown, origin = "https://example.test") => new Request(url, { method: "POST", headers: { Origin: origin }, body: JSON.stringify(body) });
  assert.equal((await handler(post(installmentInput, "https://attacker.test"), context)).status, 403);
  assert.equal((await handler(post({ ...installmentInput, amount: 1, label: "Fake period" }), context)).status, 400);
  assert.equal((await handler(post(installmentInput), context)).status, 200);
});

async function failedFixture(cancelled = false) {
  const f = fixture(); await f.service.checkout(actor, id, 1, "+201000000000");
  await f.service.processVerifiedTransaction(event({ success: false, is_voided: cancelled }));
  const input = { expectedVersion: 1, attemptId: f.state().attempt!.id, phone: "+201000000000" };
  return { ...f, input };
}
test("failed and cancelled retries create a new linked attempt, preserving failed records and wallet", async () => {
  for (const cancelled of [false, true]) {
    const f = await failedFixture(cancelled); const previous = f.state().attempt!.id;
    assert.equal(f.state().request!.settlementStatus, cancelled ? "cancelled" : "failed");
    assert.ok("checkoutUrl" in await f.service.retry(actor, id, f.input));
    assert.notEqual(f.state().attempt!.id, previous); assert.equal(f.state().previousAttempts[0].id, previous);
    assert.equal(f.state().previousAttempts[0].supersededBy, f.state().attempt!.id);
    assert.equal(f.state().records.length, 1); assert.equal(f.state().request!.settlementStatus, "awaitingPaymentChoice");
    assert.equal(f.state().account!.walletBalance, 5000);
    await f.service.processVerifiedTransaction(event({ id: 901, order: { id: 124 } }));
    await f.service.processVerifiedTransaction(event({ id: 901, order: { id: 124 } }));
    assert.deepEqual(f.state().records.map(record => record.status), [cancelled ? "cancelled" : "failed", "paid"]);
  }
});
test("pending/unverified, foreign, stale and reversed attempts cannot retry", async () => {
  const pending = fixture(); await pending.service.checkout(actor, id, 1, "+201000000000");
  await assert.rejects(pending.service.retry(actor, id, { expectedVersion: 1, attemptId: pending.state().attempt!.id, phone: "+201000000000" }));
  for (const kind of ["unverified", "foreign", "stale", "reversed", "reconciliation", "paid", "refunded"] as const) {
    const f = await failedFixture();
    if (kind === "unverified") f.state().attempt!.terminalVerifiedAt = null;
    if (kind === "foreign") f.state().attempt!.userId = id;
    if (kind === "stale") f.input.expectedVersion = 0;
    if (kind === "reversed") f.state().request!.financialRecordId = id;
    if (kind === "reconciliation") f.state().request!.paymentReconciliationRequired = true;
    if (kind === "paid" || kind === "refunded") f.state().request!.settlementStatus = kind;
    await assert.rejects(f.service.retry(actor, id, f.input)); assert.equal(f.calls(), 1);
  }
});
test("repeated stale retry submits only one new intention", async () => {
  const f = await failedFixture(); await f.service.retry(actor, id, f.input);
  await assert.rejects(f.service.retry(actor, id, f.input)); assert.equal(f.calls(), 2);
});
test("late failure from superseded order cannot fail the new checkout", async () => {
  const f = await failedFixture(); await f.service.retry(actor, id, f.input);
  await f.service.processVerifiedTransaction(event({ success: false }));
  assert.equal(f.state().request!.settlementStatus, "awaitingPaymentChoice"); assert.equal(f.state().records.length, 1);
});
test("out-of-order duplicate terminal callbacks keep their records once without regressing cancellation", async () => {
  const f = await failedFixture();
  await f.service.processVerifiedTransaction(event({ id: 901, success: false, is_voided: true }));
  await f.service.processVerifiedTransaction(event({ success: false }));
  assert.equal(f.state().request!.settlementStatus, "cancelled");
  assert.deepEqual(f.state().records.map(record => record.status), ["failed", "cancelled"]);
});
test("late success from superseded order is durably flagged without applying hours twice", async () => {
  const f = await failedFixture(); await f.service.retry(actor, id, f.input);
  const late = await f.service.processVerifiedTransaction(event());
  assert.equal(late.reconciliationRequired, true); assert.equal(f.state().request!.paymentReconciliationRequired, true);
  assert.equal(f.state().previousAttempts[0].status, "reconciliation");
  await f.service.processVerifiedTransaction(event({ id: 901, order: { id: 124 } }));
  assert.equal(f.state().records.length, 1); assert.equal(f.state().request!.financialRecordId, null);
  assert.equal(f.state().account!.walletBalance, 5000);
});
test("unconfigured retry preserves failure; uncertain retry preserves the new pending claim", async () => {
  const absent = await failedFixture(); absent.unconfigure(); await assert.rejects(absent.service.retry(actor, id, absent.input));
  assert.equal(absent.state().attempt!.status, "failed"); assert.equal(absent.state().previousAttempts.length, 0);
  const unknown = await failedFixture(); unknown.failProvider(); await assert.rejects(unknown.service.retry(actor, id, unknown.input));
  assert.equal(unknown.state().attempt!.status, "creating"); assert.equal(unknown.state().previousAttempts.length, 1);
  await assert.rejects(unknown.service.retry(actor, id, { ...unknown.input, expectedVersion: 2, attemptId: unknown.state().attempt!.id }));
  assert.equal(unknown.calls(), 2);
});
test("retry HTTP rejects cross-origin, unknown fields, malformed bodies and invalid sessions", async () => {
  const f = await failedFixture(); const handler = createExtraHoursRetryHandler(async () => actor, f.service);
  const url = "https://example.test/api/extra-hours/" + id + "/retry", context = { params: Promise.resolve({ id }) };
  const req = (body: string, origin = "https://example.test") => new Request(url, { method: "POST", headers: { Origin: origin }, body });
  assert.equal((await handler(req(JSON.stringify(f.input), "https://attacker.test"), context)).status, 403);
  assert.equal((await handler(req("{"), context)).status, 400);
  assert.equal((await handler(req(JSON.stringify({ ...f.input, amount: 1 })), context)).status, 400);
  const missing = createExtraHoursRetryHandler(async () => null, f.service);
  assert.equal((await missing(req(JSON.stringify(f.input)), context)).status, 401);
  const result = await handler(req(JSON.stringify(f.input)), context);
  assert.equal(result.status, 200); assert.equal(result.headers.get("cache-control"), "private, no-store");
});

test("receipts read authoritative wallet/gateway records without mutating settlement", async () => {
  for (const method of ["wallet", "gateway"] as const) {
    const f = fixture();
    if (method === "wallet") await f.service.wallet(actor, id, 1);
    else { await f.service.checkout(actor, id, 1, "+201000000000"); await f.service.processVerifiedTransaction(event()); }
    const before = structuredClone(f.state());
    const receipt = await f.service.receipt(actor, id);
    assert.equal(receipt.kind, "paid"); assert.equal(receipt.method, method); assert.equal(receipt.amount, 1600);
    assert.equal(receipt.reference, method === "wallet" ? "EH-W-" + id : "PM-900");
    assert.equal(receipt.confirmedAt, before.records[0].now.toISOString());
    assert.deepEqual(f.state(), before);
    const pdf = await PDFDocument.load(await createExtraHoursReceiptPdf(receipt));
    assert.equal(pdf.getTitle(), "Extra-hours payment receipt"); assert.equal(pdf.getPageCount(), 1);
  }
});
test("deferred document keeps recorded installment snapshot and explicit unpaid kind", async () => {
  const f = fixture(); f.state().request!.paymentChoice = "nextInstallment";
  await f.service.confirmInstallment(actor, id, installmentInput);
  f.state().installment!.label = "Changed configuration";
  const before = structuredClone(f.state()), receipt = await f.service.receipt(actor, id);
  assert.equal(receipt.kind, "deferred"); assert.equal(receipt.method, "installment");
  assert.equal(receipt.installment!.label, "Fixture next installment");
  assert.equal(receipt.confirmedAt, before.deferred[0].now.toISOString());
  assert.deepEqual(f.state(), before);
  const pdf = await PDFDocument.load(await createExtraHoursReceiptPdf(receipt));
  assert.equal(pdf.getTitle(), "Deferred-payment confirmation");
});
test("documents reject foreign, wrong-role, unsettled, reversed, review and inconsistent records", async () => {
  const f = fixture(); await assert.rejects(f.service.receipt(null, id));
  await assert.rejects(f.service.receipt({ ...actor, role: "coordinator" }, id));
  await assert.rejects(f.service.receipt(actor, id));
  await f.service.wallet(actor, id, 1);
  f.state().request!.studentId = "64-99999"; await assert.rejects(f.service.receipt(actor, id));
  f.state().request!.studentId = "64-12345";
  f.state().request!.paymentReconciliationRequired = true; await assert.rejects(f.service.receipt(actor, id));
  f.state().request!.paymentReconciliationRequired = false;
  f.state().records[0].amount = 1; await assert.rejects(f.service.receipt(actor, id));
  f.state().records[0].amount = 1600; f.state().request!.settlementStatus = "refunded";
  await assert.rejects(f.service.receipt(actor, id));
});
test("document HTTP enforces authentication, strict query, private PDF/JSON and safe failures", async () => {
  const f = fixture(); await f.service.wallet(actor, id, 1);
  const handler = createExtraHoursReceiptHandler(async () => actor, f.service);
  const context = { params: Promise.resolve({ id }) };
  const base = `http://localhost/api/extra-hours/${id}/receipt`;
  for (const query of ["?format=pdf&format=json", "?studentId=64-12345", "?format=html"]) {
    assert.equal((await handler(new Request(base + query), context)).status, 400);
  }
  const json = await handler(new Request(base), context);
  assert.equal(json.status, 200); assert.equal(json.headers.get("Cache-Control"), "private, no-store");
  assert.equal((await json.json()).data.kind, "paid");
  const response = await handler(new Request(base + "?format=pdf"), context);
  assert.equal(response.headers.get("Content-Type"), "application/pdf");
  assert.match(response.headers.get("Content-Disposition")!, /attachment; filename="extra-hours-receipt-/);
  assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  const anonymous = createExtraHoursReceiptHandler(async () => null, f.service);
  assert.equal((await anonymous(new Request(base), context)).status, 401);
});
test("PDF paginates long stored labels and courses without font errors", async () => {
  const f = fixture(); f.state().request!.paymentChoice = "nextInstallment";
  await f.service.confirmInstallment(actor, id, installmentInput);
  const receipt = await f.service.receipt(actor, id);
  receipt.installment!.label = "MEETING DEMO — installment ".repeat(20);
  receipt.courses = Array.from({ length: 34 }, () => receipt.courses[0]);
  const pdf = await PDFDocument.load(await createExtraHoursReceiptPdf(receipt));
  assert.ok(pdf.getPageCount() > 1);
});
