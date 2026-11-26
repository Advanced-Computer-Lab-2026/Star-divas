import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { createServer } from "node:net";
import type { PaymentRepository, PaymentStore, PaymobPort, PaymobTransaction } from "@/types/extraHoursPayment.types";

const executable = process.env.EXTRA_HOURS_PAYMENT_TEST_MONGOD;
test("wallet/Paymob settlement, attribution and refund on a disposable local replica set", { skip: !executable, timeout: 180000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), "acl-extra-hours-payment-"));
  const port = await new Promise<number>((accept, reject) => {
    const server = createServer(); server.on("error", reject); server.listen(0, "127.0.0.1", () => {
      const address = server.address(); if (!address || typeof address === "string") return reject(new Error("No fixture port"));
      server.close(() => accept(address.port));
    });
  });
  const mongod = spawn(executable!, ["--dbpath", directory, "--bind_ip", "127.0.0.1", "--port", String(port), "--replSet", "extraHoursPayments", "--quiet"], { windowsHide: true, stdio: "ignore" });
  let startError: Error | undefined; mongod.on("error", error => { startError = error; });
  const uri = `mongodb://127.0.0.1:${port}/acl_extra_hours_payment_test?directConnection=true`;
  process.env.MONGODB_URI = uri;
  const { MongoClient, ObjectId } = await import("mongodb");
  const { default: mongoose } = await import("mongoose");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 500 });
  t.after(async () => {
    await mongoose.disconnect(); await client.close();
    if (mongod.exitCode === null && mongod.signalCode === null && !startError) {
      const stopped = new Promise<void>(accept => mongod.once("exit", () => accept())); mongod.kill(); await stopped;
    }
    const target = resolve(directory);
    assert.ok(target.startsWith(resolve(tmpdir()) + sep) && target.split(sep).at(-1)?.startsWith("acl-extra-hours-payment-"));
    await rm(target, { recursive: true, force: true });
  });
  for (let attempt = 0; ; attempt++) {
    if (startError) throw startError;
    try { await client.connect(); break; } catch (error) { if (attempt >= 40) throw error; await new Promise(accept => setTimeout(accept, 250)); }
  }
  await client.db("admin").command({ replSetInitiate: { _id: "extraHoursPayments", members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
  for (let attempt = 0; ; attempt++) {
    if ((await client.db("admin").command({ hello: 1 })).isWritablePrimary) break;
    assert.ok(attempt < 80); await new Promise(accept => setTimeout(accept, 250));
  }
  const db = client.db();
  const { FinancialRecord } = await import("@/models/FinancialRecord");
  const { Schedule } = await import("@/models/Schedule");
  const { connectToDatabase } = await import("@/lib/db");
  const { ExtraHoursPaymentRepository } = await import("@/repositories/extraHoursPayment.repository");
  const { ExtraHoursPaymentService } = await import("@/services/extraHoursPayment.service");
  const { ScheduleSlotAssignmentRepository } = await import("@/repositories/scheduleSlotAssignment.repository");
  const { ExtraHoursFinancialReversalMongoRepository } = await import("@/repositories/extraHoursFinancialReversal.repository");
  await connectToDatabase(); await FinancialRecord.createIndexes(); await Schedule.init();
  await db.collection("extra_hours_payment_attempts").createIndex({ orderId: 1 }, { unique: true, partialFilterExpression: { orderId: { $type: "number" } } });
  const owner = new ObjectId(), term = new ObjectId(), course = new ObjectId();
  const studentId = "98-90401";
  await db.collection("users").insertOne({ _id: owner, studentId, role: "advisingStudent", accountStatus: "active", walletBalance: 5000,
    fullName: "Payment Fixture", email: "payment.fixture@student.guc.edu.eg", passwordHash: "not-a-password" });
  await db.collection("terms").insertOne({ _id: term, academicYear: "2026/2027", season: "Winter" });
  await db.collection("courses").insertOne({ _id: course, code: "CSEN 901", title: "Payment fixture course", creditHours: 2 });
  const base = { studentId, term, academicYear: "2026/2027", season: "Winter", requestedHours: 2,
    courses: [{ courseId: course, code: "CSEN 901", creditHours: 2, isRepeat: false, pricePerHour: 800, subtotal: 1600 }], totalCost: 1600,
    coordinatorDecision: "approved", paymentChoice: "payNow", paymentChoiceVersion: 1, settlementStatus: "awaitingPaymentChoice",
    submittedAt: new Date(), resolvedAt: new Date() };
  const requests = db.collection("extra_hours_requests");
  async function newRequest() { const _id = new ObjectId(); await requests.insertOne({ ...base, _id }); return String(_id); }
  const actor = { userId: String(owner), role: "advisingStudent" as const, accountStatus: "active" as const };
  let orderId = 1000;
  const provider: PaymobPort = { assertConfigured() {}, async create() { return { orderId: ++orderId, checkoutUrl: "https://accept.paymob.com/unifiedcheckout/?fixture" }; } };
  const repository = new ExtraHoursPaymentRepository();
  const service = new ExtraHoursPaymentService(repository, provider);
  const id = await newRequest();
  const blockedAssignment = new ScheduleSlotAssignmentRepository();
  await assert.rejects(blockedAssignment.commitAssignSlots({ studentId, termId: String(term), academicYear: "2026/2027", season: "Winter",
    courseCode: "CSEN 901", courseCreditHours: 2, newSlots: [{ courseCode: "CSEN 901", slotId: "UNPAID", type: "lecture", day: "Saturday", startTime: "09:00", endTime: "10:00", room: "Test" }] }));
  const replayed = await Promise.all([service.wallet(actor, id, 1), service.wallet(actor, id, 1)]);
  assert.equal(replayed[0].reference, replayed[1].reference);
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 3400);
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(id) }), 1);
  const paid = await requests.findOne({ _id: new ObjectId(id) });
  assert.ok(paid?.activatedAt instanceof Date); assert.equal(paid?.settlementStatus, "paid");
  const notices = db.collection("notifications");
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Payment confirmed" }), 1, "Concurrent replay publishes one notice");
  const notice = await notices.findOne({ recipientId: owner, title: "Payment confirmed" });
  await notices.updateOne({ _id: notice!._id }, { $set: { isRead: true, readAt: new Date() } });
  await service.wallet(actor, id, 1);
  assert.equal((await notices.findOne({ _id: notice!._id }))?.isRead, true);
  const paidReceipt = await service.receipt(actor, id);
  const { ExtraHoursHistoryRepository } = await import("@/repositories/extraHoursHistory.repository");
  const { ExtraHoursHistoryService } = await import("@/services/extraHoursHistory.service");
  const decisionHistory = new ExtraHoursHistoryService(new ExtraHoursHistoryRepository());
  const paidHistory = await decisionHistory.detail(actor, id, { limit: 10 });
  assert.equal(paidHistory.request.settlementStatus, "paid"); assert.equal(paidHistory.records[0].reference, replayed[0].reference);
  assert.equal(paidReceipt.kind, "paid"); assert.equal(paidReceipt.reference, replayed[0].reference);
  assert.equal(paidReceipt.method, "wallet"); assert.equal(paidReceipt.amount, 1600);
  const storedPayment = await db.collection("financial_records").findOne({ extraHoursRequestId: new ObjectId(id) });
  assert.equal(paidReceipt.confirmedAt, storedPayment!.createdAt.toISOString());
  const poisoned: PaymentRepository = { bindOrder: (...args) => repository.bindOrder(...args), transaction: work => repository.transaction(store => {
    const failing = Object.create(store) as PaymentStore;
    failing.settle = async () => { throw new Error("Injected transaction failure after debit and insert"); };
    return work(failing);
  }) };
  const failingId = await newRequest();
  await assert.rejects(new ExtraHoursPaymentService(poisoned, provider).wallet(actor, failingId, 1));
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 3400);
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(failingId) }), 0);
  assert.equal(await notices.countDocuments({ recipientId: owner }), 1, "Rolled-back payment leaves no notice");
  const first = await newRequest(), second = await newRequest();
  await db.collection("users").updateOne({ _id: owner }, { $set: { walletBalance: 2000 } }); // Explicit synthetic concurrency balance.
  const raced = await Promise.allSettled([service.wallet(actor, first, 1), service.wallet(actor, second, 1)]);
  assert.equal(raced.filter(result => result.status === "fulfilled").length, 1);
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 400);
  // Gateway claim excludes wallet and cannot activate before verified confirmation.
  const gatewayId = await newRequest();
  await service.checkout(actor, gatewayId, 1, "+201000000000");
  await assert.rejects(service.wallet(actor, gatewayId, 1));
  const transaction: PaymobTransaction = { id: 8001, order: { id: orderId }, amount_cents: 160000, currency: "EGP", integration_id: 42,
    success: true, pending: false, is_auth: false, is_capture: false, is_refunded: false, is_voided: false, is_standalone_payment: true,
    error_occured: false, has_parent_transaction: false };
  await assert.rejects(service.processVerifiedTransaction({ ...transaction, amount_cents: 1 }));
  await service.processVerifiedTransaction(transaction); await service.processVerifiedTransaction(transaction);
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(gatewayId) }), 1);
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 400);
  // Keep just one active request for the course so assignment attribution is unambiguous.
  await requests.updateMany({ _id: { $nin: [new ObjectId(gatewayId)] } }, { $set: { coordinatorDecision: "withdrawn" } });
  const offering = new ObjectId();
  const slot = { courseCode: "CSEN 901", slotId: "PAYMENT-L-1", type: "lecture" as const, day: "Saturday" as const, startTime: "09:00", endTime: "10:00", room: "Test" };
  await db.collection("course_offerings").insertOne({ _id: offering, term, courseCode: slot.courseCode, isPublished: true,
    slots: [{ ...slot, groupNumber: 1, maxCapacity: 5, assignedCount: 0, remainingCapacity: 5 },
      { ...slot, slotId: "PAYMENT-L-2", groupNumber: 2, maxCapacity: 5, assignedCount: 0, remainingCapacity: 5 }] });
  const assignment = new ScheduleSlotAssignmentRepository();
  await assignment.commitAssignSlots({ studentId, termId: String(term), academicYear: "2026/2027", season: "Winter", courseCode: slot.courseCode, courseCreditHours: 2, newSlots: [slot] });
  const schedule = await db.collection("schedules").findOne({ studentId, term });
  assert.equal(String(schedule?.assignedSlots[0].extraHoursRequestId), gatewayId);
  await assignment.commitChangeSlot({ studentId, termId: String(term), courseCode: slot.courseCode, oldSlotId: slot.slotId,
    newSlot: { ...slot, slotId: "PAYMENT-L-2" } });
  assert.equal(String((await db.collection("schedules").findOne({ studentId, term }))?.assignedSlots[0].extraHoursRequestId), gatewayId);
  const gatewayRequest = await requests.findOne({ _id: new ObjectId(gatewayId) });
  const reversal = new ExtraHoursFinancialReversalMongoRepository();
  await reversal.reverseRecord({ financialRecordId: String(gatewayRequest!.financialRecordId), actorId: new ObjectId().toHexString(),
    reason: "Isolated fixture refund", refundReference: "TEST-REFUND-" + gatewayId, now: new Date() });
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 2000);
  assert.equal((await db.collection("schedules").findOne({ studentId, term }))?.assignedSlots.length, 0);
  const refundedHistory = await decisionHistory.detail(actor, gatewayId, { limit: 10 });
  assert.equal(refundedHistory.request.settlementStatus, "refunded");
  assert.ok(refundedHistory.records.some(record => record.recordType === "refund"));
  await service.processVerifiedTransaction(transaction);
  assert.equal((await requests.findOne({ _id: new ObjectId(gatewayId) }))?.settlementStatus, "refunded");
  await assert.rejects(assignment.commitAssignSlots({ studentId, termId: String(term), academicYear: "2026/2027", season: "Winter", courseCode: slot.courseCode, courseCreditHours: 2, newSlots: [slot] }));
  // Requirement 92: explicit configured installment, immutable snapshot and no wallet movement.
  const deferredCourse = new ObjectId();
  await db.collection("courses").insertOne({ _id: deferredCourse, code: "CSEN 902", title: "Deferred fixture course", creditHours: 2 });
  async function newDeferredRequest() {
    const _id = new ObjectId();
    await requests.insertOne({ ...base, _id, paymentChoice: "nextInstallment",
      courses: [{ ...base.courses[0], courseId: deferredCourse, code: "CSEN 902" }] });
    return String(_id);
  }
  const deferredId = await newDeferredRequest();
  assert.equal((await service.installmentPreview(actor, deferredId)).state, "unavailable");
  const installmentId = new ObjectId(), dueAt = new Date(Date.now() + 30 * 86400000);
  await db.collection("university_installments").createIndex({ studentIds: 1, active: 1, dueAt: 1, _id: 1 });
  await db.collection("university_installments").insertMany([
    { _id: installmentId, studentIds: [studentId], active: true, dueAt, label: "Fixture next installment", version: 0 },
    { studentIds: ["98-99999"], active: true, dueAt: new Date(Date.now() + 86400000), label: "Other student", version: 0 },
    { studentIds: [studentId], active: true, dueAt: new Date("2000-01-01"), label: "Expired", version: 0 },
    { studentIds: [studentId], active: false, dueAt: new Date(Date.now() + 86400000), label: "Inactive", version: 0 },
  ]);
  const preview = await service.installmentPreview(actor, deferredId);
  assert.ok(preview.state === "available"); assert.equal(preview.installment.id, String(installmentId));
  const confirmationInput = { expectedVersion: 1, installmentId: String(installmentId), installmentVersion: 0 };
  await db.collection("university_installments").updateOne({ _id: installmentId }, { $inc: { version: 1 } });
  await assert.rejects(service.confirmInstallment(actor, deferredId, confirmationInput));
  const confirmed = await Promise.all([
    service.confirmInstallment(actor, deferredId, { ...confirmationInput, installmentVersion: 1 }),
    service.confirmInstallment(actor, deferredId, { ...confirmationInput, installmentVersion: 1 }),
  ]);
  assert.equal(confirmed[0].reference, confirmed[1].reference);
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(deferredId) }), 1);
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 2000);
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Charge deferred to next installment" }), 1);
  const deferredRequest = await requests.findOne({ _id: new ObjectId(deferredId) });
  assert.equal(deferredRequest?.settlementStatus, "deferredToNextInstallment");
  assert.ok(deferredRequest?.activatedAt instanceof Date);
  const deferredRecord = await db.collection("financial_records").findOne({ extraHoursRequestId: new ObjectId(deferredId) });
  assert.equal(deferredRecord?.status, "deferred"); assert.equal(deferredRecord?.recordType, "deferredCharge");
  assert.equal(deferredRecord?.installmentDueAt.toISOString(), dueAt.toISOString()); assert.equal(deferredRecord?.resultingWalletBalance, null);
  await db.collection("university_installments").updateOne({ _id: installmentId }, { $set: { label: "Updated fixture installment" }, $inc: { version: 1 } });
  const historical = await service.installmentPreview(actor, deferredId);
  assert.ok(historical.state === "confirmed"); assert.equal(historical.confirmation.installment.label, "Fixture next installment");
  const deferredDocument = await service.receipt(actor, deferredId);
  const deferredHistory = await decisionHistory.detail(actor, deferredId, { limit: 10 });
  assert.equal(deferredHistory.request.settlementStatus, "deferredToNextInstallment");
  assert.equal(deferredHistory.records[0].recordType, "deferredCharge"); assert.equal(deferredHistory.records[0].installment, "Fixture next installment");
  assert.equal(deferredDocument.kind, "deferred"); assert.equal(deferredDocument.installment!.label, "Fixture next installment");
  assert.equal(deferredDocument.confirmedAt, deferredRecord!.confirmedAt.toISOString());
  await assert.rejects(service.wallet(actor, deferredId, 1));
  const rollbackId = await newDeferredRequest();
  const currentInstallment = await service.installmentPreview(actor, rollbackId); assert.ok(currentInstallment.state === "available");
  const failDeferred: PaymentRepository = { bindOrder: (...args) => repository.bindOrder(...args), transaction: work => repository.transaction(store => {
    const failing = Object.create(store) as PaymentStore; failing.defer = async () => { throw new Error("Injected deferred failure after charge insert"); }; return work(failing);
  }) };
  await assert.rejects(new ExtraHoursPaymentService(failDeferred, provider).confirmInstallment(actor, rollbackId,
    { expectedVersion: 1, installmentId: String(installmentId), installmentVersion: currentInstallment.installment.version }));
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(rollbackId) }), 0);
  assert.equal((await db.collection("university_installments").findOne({ _id: installmentId }))?.version, currentInstallment.installment.version);
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Charge deferred to next installment" }), 1, "Rollback leaves no deferred notice");
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Payment refunded to wallet" }), 1);
  const deferredSlot = { ...slot, courseCode: "CSEN 902", slotId: "INSTALLMENT-L-1" };
  await db.collection("course_offerings").insertOne({ term, courseCode: deferredSlot.courseCode, isPublished: true,
    slots: [{ ...deferredSlot, groupNumber: 1, maxCapacity: 5, assignedCount: 0, remainingCapacity: 5 }] });
  await assignment.commitAssignSlots({ studentId, termId: String(term), academicYear: "2026/2027", season: "Winter", courseCode: deferredSlot.courseCode, courseCreditHours: 2, newSlots: [deferredSlot] });
  await reversal.reverseRecord({ financialRecordId: String(deferredRequest!.financialRecordId), actorId: new ObjectId().toHexString(),
    reason: "Isolated deferred cancellation", refundReference: "UNUSED-REFUND", now: new Date() });
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 2000);
  assert.equal((await db.collection("schedules").findOne({ studentId, term }))?.assignedSlots.length, 0);
  assert.equal((await requests.findOne({ _id: new ObjectId(deferredId) }))?.settlementStatus, "cancelled");
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Deferred charge cancelled" }), 1);
  // Requirement 93: append retry attempts without clearing prior terminal evidence.
  let retryTransaction = 9100;
  async function failedPayment(cancelled = false) {
    const requestId = await newRequest();
    await service.checkout(actor, requestId, 1, "+201000000000");
    const oldOrder = orderId, transactionId = ++retryTransaction;
    await service.processVerifiedTransaction({ ...transaction, id: transactionId, order: { id: oldOrder }, success: false, is_voided: cancelled });
    const stored = await requests.findOne({ _id: new ObjectId(requestId) });
    return { requestId, oldOrder, transactionId, input: { expectedVersion: 1, attemptId: String(stored!.gatewayAttemptId), phone: "+201000000000" } };
  }
  const failed = await failedPayment();
  const retried = await Promise.allSettled([service.retry(actor, failed.requestId, failed.input), service.retry(actor, failed.requestId, failed.input)]);
  assert.equal(retried.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(await db.collection("extra_hours_payment_attempts").countDocuments({ requestId: new ObjectId(failed.requestId) }), 2);
  const currentRetry = await requests.findOne({ _id: new ObjectId(failed.requestId) });
  assert.equal(currentRetry?.paymentChoiceVersion, 2);
  const oldAttempt = await db.collection("extra_hours_payment_attempts").findOne({ _id: new ObjectId(failed.input.attemptId) });
  assert.equal(oldAttempt?.status, "failed"); assert.ok(oldAttempt?.terminalVerifiedAt instanceof Date);
  assert.equal(String(oldAttempt?.supersededBy), String(currentRetry!.gatewayAttemptId));
  const newAttempt = await db.collection("extra_hours_payment_attempts").findOne({ _id: currentRetry!.gatewayAttemptId });
  assert.equal(String(newAttempt?.previousAttemptId), failed.input.attemptId);
  await service.processVerifiedTransaction({ ...transaction, id: ++retryTransaction, order: { id: newAttempt!.orderId } });
  const retriedHistory = await decisionHistory.detail(actor, failed.requestId, { limit: 1 });
  assert.ok(retriedHistory.timeline.some(event => event.title === "Gateway retry started"));
  assert.ok(retriedHistory.timeline.some(event => event.title === "Payment confirmed; hours activated"));
  assert.deepEqual(retriedHistory.timeline.map(event => event.at), retriedHistory.timeline.map(event => event.at).sort());
  assert.equal(retriedHistory.request.settlementStatus, "paid"); assert.ok(retriedHistory.nextCursor);
  const { extraHoursHistoryRecordsQuerySchema } = await import("@/validators/extraHoursHistory.validator");
  const previousOutcome = await decisionHistory.detail(actor, failed.requestId, extraHoursHistoryRecordsQuerySchema.parse({ limit: "1", cursor: retriedHistory.nextCursor }));
  assert.deepEqual([retriedHistory.records[0].status, previousOutcome.records[0].status], ["paid", "failed"]);
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(failed.requestId) }), 2);
  assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 2000);
  const cancelled = await failedPayment(true);
  assert.equal((await requests.findOne({ _id: new ObjectId(cancelled.requestId) }))?.settlementStatus, "cancelled");
  await service.retry(actor, cancelled.requestId, cancelled.input);
  const late = await failedPayment();
  await service.retry(actor, late.requestId, late.input);
  const pendingRetry = await requests.findOne({ _id: new ObjectId(late.requestId) });
  const lateResult = await service.processVerifiedTransaction({ ...transaction, id: late.transactionId, order: { id: late.oldOrder } });
  assert.equal(lateResult.reconciliationRequired, true);
  assert.equal((await requests.findOne({ _id: new ObjectId(late.requestId) }))?.paymentReconciliationRequired, true);
  const evidence = await db.collection("extra_hours_payment_attempts").findOne({ _id: new ObjectId(late.input.attemptId) });
  assert.deepEqual(evidence?.reconciliationTransactionIds, [late.transactionId]);
  const pendingAttempt = await db.collection("extra_hours_payment_attempts").findOne({ _id: pendingRetry!.gatewayAttemptId });
  await service.processVerifiedTransaction({ ...transaction, id: ++retryTransaction, order: { id: pendingAttempt!.orderId } });
  assert.equal(await db.collection("financial_records").countDocuments({ extraHoursRequestId: new ObjectId(late.requestId), status: "paid" }), 0);
  assert.equal((await requests.findOne({ _id: new ObjectId(late.requestId) }))?.financialRecordId, undefined);
  const rollbackRetry = await failedPayment();
  const failRetry: PaymentRepository = { bindOrder: (...args) => repository.bindOrder(...args), transaction: work => repository.transaction(store => {
    const failing = Object.create(store) as PaymentStore;
    failing.claimRetry = async (...args) => { await store.claimRetry(...args); throw new Error("Injected retry claim failure"); };
    return work(failing);
  }) };
  await assert.rejects(new ExtraHoursPaymentService(failRetry, provider).retry(actor, rollbackRetry.requestId, rollbackRetry.input));
  assert.equal(await db.collection("extra_hours_payment_attempts").countDocuments({ requestId: new ObjectId(rollbackRetry.requestId) }), 1);
  assert.equal((await db.collection("extra_hours_payment_attempts").findOne({ _id: new ObjectId(rollbackRetry.input.attemptId) }))?.supersededBy, undefined);
  // Real adapter contract tested with a stubbed HTTP transport; no external payment is sent.
  const { PaymobClient } = await import("@/lib/paymobClient");
  Object.assign(process.env, { PAYMOB_SECRET_KEY: "sk_test_fixture", PAYMOB_PUBLIC_KEY: "pk_test_fixture", PAYMOB_INTEGRATION_ID: "42",
    PAYMOB_HMAC_SECRET: "fixture-hmac", PAYMOB_APP_ORIGIN: "https://fixture.example.test" });
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "https://accept.paymob.com/v1/intention/");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.amount, 160000); assert.equal(body.currency, "EGP"); assert.equal(body.billing_data.phone_number, "+201000000000");
      assert.equal(body.notification_url, "https://fixture.example.test/api/payments/paymob/callback");
      return new Response(JSON.stringify({ intention_order_id: 9900, client_secret: "fixture-client-secret" }), { status: 201 });
    };
    const checkout = await new PaymobClient().create({ attemptId: gatewayId, amount: 1600, fullName: "Fixture Student", email: "fixture@student.guc.edu.eg", phone: "+201000000000" });
    assert.equal(checkout.orderId, 9900); assert.equal(new URL(checkout.checkoutUrl).origin, "https://accept.paymob.com");
  } finally { globalThis.fetch = originalFetch; }
  // Requirement 97: owner-only cross-request financial history, including tied dates and broken-link guards.
  const { StudentPaymentsRepository } = await import("@/repositories/studentPayments.repository");
  const { StudentPaymentsService } = await import("@/services/studentPayments.service");
  const { studentPaymentsQuerySchema } = await import("@/validators/studentPayments.validator");
  const payments = new StudentPaymentsService(new StudentPaymentsRepository());
  const fixtureRequest = await newRequest(), tiedAt = new Date("2026-11-01T10:00:00.000Z");
  await db.collection("financial_records").insertMany(Array.from({ length: 12 }, (_, index) => ({
    _id: new ObjectId(), studentId, extraHoursRequestId: new ObjectId(fixtureRequest), term, recordType: "payment", amount: 1600,
    currency: "EGP", settlementOption: "gateway", status: "failed", referenceNumber: `ISOLATED-HISTORY-${index}`, createdAt: tiedAt, updatedAt: tiedAt,
  })));
  const unrelatedId = new ObjectId(), foreignRequestId = new ObjectId(), foreignRecordId = new ObjectId();
  await requests.insertOne({ ...base, _id: foreignRequestId, studentId: "98-90402" });
  await db.collection("financial_records").insertMany([
    { _id: unrelatedId, studentId, recordType: "walletCredit", amount: 1000, currency: "EGP", settlementOption: "wallet", status: "paid", referenceNumber: "ISOLATED-OPENING", createdAt: new Date() },
    { _id: foreignRecordId, studentId: "98-90402", extraHoursRequestId: foreignRequestId, recordType: "payment", amount: 1600, currency: "EGP", settlementOption: "gateway", status: "paid", referenceNumber: "ISOLATED-FOREIGN", createdAt: new Date() },
  ]);
  const financialBefore = await db.collection("financial_records").find().toArray();
  const expectedRecords = await db.collection("financial_records").find({ studentId, extraHoursRequestId: { $type: "objectId" } }).sort({ createdAt: -1, _id: -1 }).toArray();
  const paymentIds: string[] = [];
  let paymentsCursor: string | null = null;
  do {
    const result = await payments.list(actor, studentPaymentsQuerySchema.parse({ limit: "5", ...(paymentsCursor ? { cursor: paymentsCursor } : {}) }));
    paymentIds.push(...result.items.map(record => record.id)); paymentsCursor = result.nextCursor;
    assert.ok(!JSON.stringify(result).includes("linkedStudentId")); assert.ok(!JSON.stringify(result).includes("receiptUrl"));
  } while (paymentsCursor);
  assert.deepEqual(paymentIds, expectedRecords.map(row => String(row._id))); assert.equal(new Set(paymentIds).size, paymentIds.length);
  assert.ok(!paymentIds.includes(String(unrelatedId))); assert.ok(!paymentIds.includes(String(foreignRecordId)));
  const deferredPayments = await payments.list(actor, { limit: 50, method: "installment" });
  assert.ok(deferredPayments.items.every(item => item.method === "installment"));
  assert.ok(deferredPayments.items.some(item => item.status === "cancelled"));
  assert.ok((await payments.list(actor, { limit: 50, status: "refunded" })).items.some(item => item.recordType === "payment"));
  assert.ok((await payments.list(actor, { limit: 50, status: "paid" })).items.some(item => item.recordType === "refund"));
  assert.deepEqual(await db.collection("financial_records").find().toArray(), financialBefore);
  const brokenId = new ObjectId();
  await db.collection("financial_records").insertOne({ _id: brokenId, studentId, extraHoursRequestId: foreignRequestId, recordType: "payment",
    amount: 1600, currency: "EGP", settlementOption: "wallet", status: "paid", referenceNumber: "ISOLATED-BROKEN", createdAt: new Date(Date.now() + 1000) });
  await assert.rejects(payments.list(actor, { limit: 10 }));
  await db.collection("financial_records").deleteOne({ _id: brokenId });
  // Requirement 117: transaction-level producers, isolation, repeated transitions and rollback.
  const { studentNotificationRepository: studentNotices } = await import("@/repositories/studentNotification.repository");
  const { notificationRepository } = await import("@/repositories/notification.repository");
  const { ScheduleRequestRepository } = await import("@/repositories/scheduleRequest.repository");
  const normalA = new ObjectId(), normalB = new ObjectId(), unrelated = new ObjectId();
  await db.collection("users").insertMany([
    { _id: normalA, studentId: "98-90501", email: "normal.a@student.guc.edu.eg", role: "normalStudent", accountStatus: "active" },
    { _id: normalB, studentId: "98-90502", email: "normal.b@student.guc.edu.eg", role: "normalStudent", accountStatus: "active" },
    { _id: unrelated, studentId: "98-90503", email: "unrelated@student.guc.edu.eg", role: "advisingStudent", accountStatus: "active" },
  ]);
  const requestStore = new ScheduleRequestRepository();
  const swap = { id: new ObjectId().toHexString(), requesterStudentId: "98-90501", requesterScheduleId: new ObjectId().toHexString(),
    academicYear: "2026/2027", term: String(term), season: "Winter" as const, currentGroup: 1, desiredGroups: [2], registeredCourseCodes: ["CSEN 901"],
    status: "open" as const, matchedWithStudentId: null, matchedScheduleId: null, matchedGroup: null, completedAt: null, submittedAt: new Date().toISOString() };
  await requestStore.transaction(store => store.insertSwap(swap));
  await requestStore.transaction(store => store.updateSwap({ ...swap, status: "completed", matchedWithStudentId: "98-90502", matchedGroup: 2,
    matchedScheduleId: new ObjectId().toHexString(), completedAt: new Date().toISOString() }, "open"));
  assert.equal(await notices.countDocuments({ recipientId: normalA, title: "Group swap opened" }), 1);
  assert.equal(await notices.countDocuments({ recipientId: { $in: [normalA, normalB] }, title: "Group swap completed" }), 2);
  assert.equal(await notices.countDocuments({ recipientId: unrelated }), 0);
  const slotRequest = { id: new ObjectId().toHexString(), studentId, advisorId: new ObjectId().toHexString(), academicYear: "2026/2027",
    term: String(term), season: "Winter" as const, courseOfferingId: new ObjectId().toHexString(), courseId: String(course), courseCode: "CSEN 901",
    componentType: "tutorial" as const, currentSlotId: "TEST", preferenceNote: "Test", status: "pending" as const, approvedSlotId: null,
    responseNote: null, resolvedBy: null, submittedAt: new Date().toISOString(), resolvedAt: null };
  await requestStore.transaction(store => store.insertSlotChange(slotRequest));
  await requestStore.transaction(store => store.updateSlotChange({ ...slotRequest, status: "rejected", resolvedAt: new Date().toISOString(), resolvedBy: new ObjectId().toHexString() }));
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Slot change rejected" }), 1);
  await assignment.commitMarkReadyForReview({ studentId, termId: String(term), totalCreditHours: 0 });
  await assignment.commitProcessSchedule({ studentId, termId: String(term), totalCreditHours: 0 });
  await assignment.commitReopenSchedule({ studentId, termId: String(term), reason: "Isolated notification test" });
  await assignment.commitMarkReadyForReview({ studentId, termId: String(term), totalCreditHours: 0 });
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Schedule ready for review" }), 2);
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Schedule processed" }), 1);
  assert.equal(await notices.countDocuments({ recipientId: owner, title: "Schedule reopened" }), 1);
  const originalPublish = notificationRepository.publishOnce.bind(notificationRepository);
  const scheduleBeforeFailure = await db.collection("schedules").findOne({ studentId, term });
  notificationRepository.publishOnce = async () => { throw new Error("Injected notification storage failure"); };
  try { await assert.rejects(assignment.commitProcessSchedule({ studentId, termId: String(term), totalCreditHours: 0 })); }
  finally { notificationRepository.publishOnce = originalPublish; }
  assert.deepEqual(await db.collection("schedules").findOne({ studentId, term }), scheduleBeforeFailure);
  const session = await mongoose.startSession();
  try {
    await assert.rejects(studentNotices.publish({ studentId, entityId: String(term), event: "extraHoursApproved" }, session));
    await session.withTransaction(async () => {
      for (const target of ["98-90501", "98-90503"]) {
        await studentNotices.publish({ studentId: target, entityId: String(term), event: "extraHoursApproved" }, session);
      }
    });
    assert.equal(await notices.countDocuments({ recipientId: normalA, title: "Extra hours approved" }), 0);
    assert.equal(await notices.countDocuments({ recipientId: unrelated, title: "Extra hours approved" }), 1);
    await db.collection("users").updateOne({ _id: unrelated }, { $set: { accountStatus: "inactive" } });
    await session.withTransaction(() => studentNotices.publish({ studentId: "98-90503", entityId: String(term), event: "exitExamApproved" }, session));
    assert.equal(await notices.countDocuments({ recipientId: unrelated }), 1);
  } finally { await session.endSession(); }
  if (process.env.EXTRA_HOURS_PAYMENT_TEST_BROWSER === "1") {
    const { chromium } = await import("playwright");
    const { default: bcrypt } = await import("bcryptjs");
    const password = "Local-payment-fixture-only-123!";
    const email = "payment.fixture@student.guc.edu.eg";
    await db.collection("users").updateOne({ _id: owner }, { $set: { passwordHash: await bcrypt.hash(password, 4), walletBalance: 5000 } });
    const browserRequests = await Promise.all([newRequest(), newRequest(), newRequest()]);
    const appPort = await new Promise<number>((accept, reject) => {
      const server = createServer(); server.on("error", reject); server.listen(0, "127.0.0.1", () => {
        const address = server.address(); if (!address || typeof address === "string") return reject(new Error("No payment-browser port"));
        server.close(() => accept(address.port));
      });
    });
    const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], {
      windowsHide: true, stdio: "ignore", env: { ...process.env, MONGODB_URI: uri, SESSION_SECRET: "isolated-wallet-browser-session-secret",
        ADVISING_REMINDERS: "disabled", ADVISING_REMINDER_EMAILS: "disabled", PAYMOB_SECRET_KEY: "", PAYMOB_PUBLIC_KEY: "", PAYMOB_HMAC_SECRET: "", PAYMOB_INTEGRATION_ID: "", PAYMOB_APP_ORIGIN: "" },
    });
    t.after(async () => { if (app.exitCode === null && app.signalCode === null) {
      const stopped = new Promise<void>(accept => app.once("exit", () => accept())); app.kill(); await stopped;
    } });
    const origin = `http://127.0.0.1:${appPort}`;
    for (let attempt = 0; ; attempt++) {
      try { await fetch(origin + "/login"); break; } catch (error) { if (attempt >= 50) throw error; await new Promise(accept => setTimeout(accept, 250)); }
    }
    const browser = await chromium.launch({ channel: "msedge", headless: true });
    try {
      const context = await browser.newContext();
      assert.equal((await context.request.post(origin + "/api/auth/login", { data: { email, password } })).status(), 200);
      const page = await context.newPage();
      for (const [index, width] of [1280, 900, 390].entries()) {
        await page.setViewportSize({ width, height: 900 }); await page.goto(origin + "/student/extra-hours");
        const card = page.locator("article").filter({ hasText: browserRequests[index] });
        if (index === 0) {
          await card.getByRole("button", { name: "Paymob sandbox", exact: true }).click();
          await card.getByLabel("Billing phone number").fill("+201000000000");
          await card.getByRole("button", { name: "Continue to Paymob" }).click();
          await card.getByText("Paymob sandbox isn't configured.", { exact: false }).waitFor();
          await page.reload();
        }
        await card.getByRole("button", { name: "Wallet", exact: true }).click();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await card.getByRole("button", { name: "Confirm wallet payment", exact: true }).click();
        await card.getByText("Payment complete.", { exact: false }).waitFor();
        await card.getByRole("button", { name: "View payment receipt", exact: true }).click();
        await card.getByText("Payment receipt · Paid", { exact: true }).waitFor();
        const download = page.waitForEvent("download");
        await card.getByRole("button", { name: "Download payment receipt (PDF)", exact: true }).click();
        assert.match((await download).suggestedFilename(), /^extra-hours-receipt-.*\.pdf$/);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.equal(await card.getByRole("button", { name: "Confirm wallet payment" }).count(), 0);
      }
      for (const width of [1280, 900, 390]) {
        const browserDeferredId = await newDeferredRequest();
        await page.setViewportSize({ width, height: 900 }); await page.goto(origin + "/student/extra-hours");
        const card = page.locator("article").filter({ hasText: browserDeferredId });
        await card.getByRole("button", { name: "Confirm next installment", exact: true }).waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await card.getByRole("button", { name: "Confirm next installment", exact: true }).click();
        await card.getByText("Deferred to next installment. This is an outstanding charge", { exact: false }).waitFor();
        await page.reload();
        await card.getByText("Deferred to next installment. This is an outstanding charge", { exact: false }).waitFor();
        assert.equal(await card.getByRole("button", { name: "Confirm next installment" }).count(), 0);
        await card.getByRole("button", { name: "View deferred-payment confirmation", exact: true }).click();
        await card.getByText("Deferred-payment confirmation · Unpaid / outstanding", { exact: true }).waitFor();
        const download = page.waitForEvent("download");
        await card.getByRole("button", { name: "Download deferred-payment confirmation (PDF)", exact: true }).click();
        assert.match((await download).suggestedFilename(), /^extra-hours-confirmation-.*\.pdf$/);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      }
      for (const width of [1280, 900, 390]) {
        const browserFailure = await failedPayment(width === 390);
        await page.setViewportSize({ width, height: 900 }); await page.goto(origin + "/student/extra-hours");
        const card = page.locator("article").filter({ hasText: browserFailure.requestId });
        await card.getByRole("button", { name: "Retry Paymob payment", exact: true }).waitFor();
        await card.getByLabel("Billing phone number").fill("+201000000000");
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await card.getByRole("button", { name: "Retry Paymob payment", exact: true }).click();
        await card.getByText("Paymob sandbox isn't configured.", { exact: false }).waitFor();
        assert.equal(await db.collection("extra_hours_payment_attempts").countDocuments({ requestId: new ObjectId(browserFailure.requestId) }), 1);
      }
      for (const width of [1280, 900, 390]) {
        await page.setViewportSize({ width, height: 900 }); await page.goto(origin + "/student/payments");
        await page.locator("article").first().waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await page.getByRole("button", { name: "Next", exact: true }).click();
        await page.getByText("Page 2", { exact: true }).waitFor();
        await page.screenshot({ path: join(tmpdir(), `profile-template-payments-${width}.png`), fullPage: true });
        await page.getByRole("button", { name: /^Filters/ }).click();
        await page.getByRole("combobox", { name: "Settlement option", exact: true }).click();
        await page.getByRole("option", { name: "Installment", exact: true }).click();
        await page.locator("article").first().waitFor();
        assert.equal(await page.getByText("Page 2", { exact: true }).count(), 0);
        await page.getByText("Unpaid / outstanding; this is not a paid receipt.", { exact: false }).first().waitFor();
        await page.getByRole("combobox", { name: "Record status", exact: true }).click();
        await page.getByRole("option", { name: "Failed", exact: true }).click();
        await page.getByText("No matching payment or charge records", { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      }
      await page.route("**/api/extra-hours/payments/me?**", route => route.fulfill({ status: 503, json: { error: "Fixture storage unavailable" } }));
      await page.goto(origin + "/student/payments");
      await page.getByText("Fixture storage unavailable", { exact: true }).waitFor();
      await page.unroute("**/api/extra-hours/payments/me?**");
      await page.getByRole("button", { name: "Retry", exact: true }).click(); await page.locator("article").first().waitFor();
      for (const width of [1280, 900, 390]) {
        await page.setViewportSize({ width, height: 900 }); await page.goto(origin + "/notifications");
        await page.getByText("Payment confirmed", { exact: true }).first().waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.equal(await page.getByText("Group swap completed", { exact: true }).count(), 0);
      }
      await context.close();
    } finally { await browser.close(); }
    assert.equal((await db.collection("users").findOne({ _id: owner }))?.walletBalance, 200);
  }
});
