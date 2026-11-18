import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";

const enabled = process.env.FINANCIAL_REVERSAL_QA === "isolated-database";
test("financial reversal requests: real transactions, notifications, authorization and competing decisions", { skip: !enabled }, async t => {
  assert.ok(process.env.MONGODB_URI);
  const original = new URL(process.env.MONGODB_URI);
  const target = new URL(original);
  const databaseName = `acl_rv_qa_${randomBytes(12).toString("hex")}`;
  target.pathname = `/${databaseName}`;
  assert.notEqual(target.pathname, original.pathname);
  process.env.MONGODB_URI = target.toString();
  const { default: mongoose } = await import("mongoose");
  const { connectToDatabase } = await import("@/lib/db");
  const { User } = await import("@/models/User");
  const { FinancialRecord } = await import("@/models/FinancialRecord");
  const { FinancialReversalRequest } = await import("@/models/FinancialReversalRequest");
  const { Notification } = await import("@/models/Notification");
  const { Schedule } = await import("@/models/Schedule");
  const { FinancialReversalRequestRepository } = await import("@/repositories/financialReversalRequest.repository");
  const { ExtraHoursFinancialReversalMongoRepository } = await import("@/repositories/extraHoursFinancialReversal.repository");
  const { notificationRepository } = await import("@/repositories/notification.repository");
  const { FinancialReversalRequestService } = await import("@/services/financialReversalRequest.service");
  const connection = await connectToDatabase();
  const db = connection.connection.db!;
  assert.equal(db.databaseName, databaseName);
  let owns = false;
  t.after(async () => { if (owns) { assert.equal(db.databaseName, databaseName); await db.dropDatabase(); } await mongoose.disconnect(); });
  for (const collection of await db.listCollections().toArray()) assert.equal(await db.collection(collection.name).countDocuments(), 0);
  owns = true;
  await Promise.all([User.init(), FinancialRecord.init(), FinancialReversalRequest.init(), Notification.init(), Schedule.init()]);
  const oid = () => new mongoose.Types.ObjectId();
  const advisor = await User.create({ fullName: "QA Advisor", email: "qa.advisor@guc.edu.eg", role: "advisor", passwordHash: "fixture", accountStatus: "active", inAdvisingSystem: true });
  const otherAdvisor = await User.create({ fullName: "QA Other Advisor", email: "qa.other@guc.edu.eg", role: "advisor", passwordHash: "fixture", accountStatus: "active", inAdvisingSystem: true });
  const coordinators = await User.insertMany([1, 2, 3].map(index => ({ fullName: `QA Coordinator ${index}`, email: `qa.co${index}@guc.edu.eg`, role: "coordinator", passwordHash: "fixture", accountStatus: index === 3 ? "inactive" : "active" })));
  const admin = await User.create({ fullName: "QA Admin", email: "qa.admin@guc.edu.eg", role: "administrator", passwordHash: "fixture", accountStatus: "active" });
  const student = await User.create({ fullName: "QA Student", studentId: "98-99101", email: "qa.student@student.guc.edu.eg", role: "advisingStudent", passwordHash: "fixture", accountStatus: "active", assignedAdvisorId: advisor._id, walletBalance: 100 });
  const foreignStudent = await User.create({ fullName: "QA Other Student", studentId: "98-99102", email: "qa.otherstudent@student.guc.edu.eg", role: "advisingStudent", passwordHash: "fixture", accountStatus: "active", assignedAdvisorId: otherAdvisor._id, walletBalance: 100 });
  const termId = oid();
  async function charge(deferred = false) {
    const requestId = oid();
    const record = await FinancialRecord.create({ studentId: student.studentId, extraHoursRequestId: requestId, term: termId,
      recordType: deferred ? "deferredCharge" : "payment", amount: 300, currency: "EGP", settlementOption: deferred ? "installment" : "wallet", status: deferred ? "deferred" : "paid", referenceNumber: `QA-${oid()}` });
    await db.collection("extra_hours_requests").insertOne({ _id: requestId, studentId: student.studentId, term: termId, financialRecordId: record._id,
      coordinatorDecision: "approved", requestedHours: 3, settlementOption: record.settlementOption, settlementStatus: deferred ? "deferredToNextInstallment" : "paid", totalCost: 300,
      courses: [{ code: "CSEN 901" }], updatedAt: new Date() });
    return record;
  }
  const repo = new FinancialReversalRequestRepository();
  const service = new FinancialReversalRequestService(repo);
  const query = { page: 1, chargePage: 1 };

  await t.test("ownership, assignment, duplicate submission and notifications to all active Coordinators", async () => {
    const record = await charge();
    await assert.rejects(service.submit(foreignStudent, { financialRecordId: String(record._id), reason: "Other student" }));
    await assert.rejects(service.submit(otherAdvisor, { financialRecordId: String(record._id), reason: "Unassigned student" }));
    const attempts = await Promise.allSettled([student, advisor].map(actor => service.submit(actor, { financialRecordId: String(record._id), reason: "QA refund" })));
    assert.equal(attempts.filter(attempt => attempt.status === "fulfilled").length, 1);
    const pending = await FinancialReversalRequest.findOne({ financialRecordId: record._id }).lean();
    assert.ok(pending);
    assert.equal(await Notification.countDocuments({ eventKey: `financial-reversal:${pending._id}:submitted:v1` }), 2);
    assert.equal(await Notification.countDocuments({ recipientId: coordinators[2]._id }), 0);
    assert.equal((await service.workspace(foreignStudent, query)).requests.length, 0);
    assert.equal((await service.workspace(otherAdvisor, query)).requests.length, 0);
    assert.equal((await User.findById(student._id).lean())?.walletBalance, 100);
    const decisions = await Promise.allSettled(coordinators.slice(0, 2).map(actor => service.decide(actor, String(pending._id), { decision: "approved", note: "QA approval" })));
    assert.equal(decisions.filter(decision => decision.status === "fulfilled").length, 1);
    assert.equal((await FinancialReversalRequest.findById(pending._id).lean())?.status, "approved");
    assert.equal((await User.findById(student._id).lean())?.walletBalance, 400);
    assert.equal(await Notification.countDocuments({ recipientId: student._id, eventKey: `student:paymentRefunded:${record._id}:1` }), 1);
    assert.equal(await FinancialRecord.countDocuments({ extraHoursRequestId: record.extraHoursRequestId, recordType: "refund" }), 1);
  });

  await t.test("rejection preserves charge and approval cancels a deferred charge without wallet credit", async () => {
    const record = await charge(true);
    const first = await service.submit(advisor, { financialRecordId: String(record._id), reason: "QA cancellation" });
    await service.decide(coordinators[0], first!.id, { decision: "rejected", note: "QA reject" });
    assert.equal((await FinancialRecord.findById(record._id).lean())?.status, "deferred");
    const second = await service.submit(student, { financialRecordId: String(record._id), reason: "QA resubmit" });
    await service.decide(coordinators[1], second!.id, { decision: "approved", note: "QA cancel" });
    assert.equal((await FinancialRecord.findById(record._id).lean())?.status, "cancelled");
    assert.equal((await User.findById(student._id).lean())?.walletBalance, 400);
  });

  await t.test("direct staff reversal fulfills a pending request in the same transaction", async () => {
    const record = await charge();
    const pending = await service.submit(student, { financialRecordId: String(record._id), reason: "QA request" });
    await new ExtraHoursFinancialReversalMongoRepository().reverseRecord({ financialRecordId: String(record._id), actorId: String(admin._id), reason: "QA direct refund", refundReference: `QA-REF-${oid()}`, now: new Date() });
    const resolved = await FinancialReversalRequest.findById(pending!.id).lean();
    assert.equal(resolved?.status, "fulfilled");
    assert.equal(String(resolved?.resolvedBy), String(admin._id));
    await assert.rejects(service.decide(coordinators[0], pending!.id, { decision: "approved", note: "Duplicate" }));
    assert.equal(await FinancialRecord.countDocuments({ extraHoursRequestId: record.extraHoursRequestId, recordType: "refund" }), 1);
  });

  await t.test("failed reversal rolls the decision back to pending", async () => {
    const record = await charge();
    await Schedule.create({ studentId: student.studentId, term: termId, academicYear: "2026/2027", studentType: "advisingStudent", status: "draft", selectedCourses: ["CSEN 901"], assignedSlots: [] });
    const pending = await service.submit(student, { financialRecordId: String(record._id), reason: "QA ambiguous attribution" });
    const balance = (await User.findById(student._id).lean())!.walletBalance;
    await assert.rejects(service.decide(coordinators[0], pending!.id, { decision: "approved", note: "QA should fail" }), /attribution/);
    assert.equal((await FinancialReversalRequest.findById(pending!.id).lean())?.status, "pending");
    assert.equal((await FinancialRecord.findById(record._id).lean())?.status, "paid");
    assert.equal((await User.findById(student._id).lean())?.walletBalance, balance);
    await Schedule.deleteMany({ studentId: student.studentId });
  });

  await t.test("notification failure rolls submission back", async () => {
    const record = await charge();
    const originalPublish = notificationRepository.publishOnce;
    notificationRepository.publishOnce = async () => { throw new Error("QA notification failure"); };
    try { await assert.rejects(service.submit(student, { financialRecordId: String(record._id), reason: "QA rollback" }), /notification failure/); }
    finally { notificationRepository.publishOnce = originalPublish; }
    assert.equal(await FinancialReversalRequest.countDocuments({ financialRecordId: record._id }), 0);
  });

  await t.test("approval releases attributed seats and preserves unrelated selected-course metadata and hours", async () => {
    const { Course } = await import("@/models/Course");
    const { CourseOffering } = await import("@/models/CourseOffering");
    const record = await charge();
    const courses = await Course.create([
      { code: "CSEN 901", title: "QA Extra course", lectureHours: 3, tutorialHours: 0, labHours: 0, totalHours: 3, courseType: "core", faculty: "MET", placements: [{ major: "CS", semester: 7 }], offeringSeasons: ["Winter"] },
      { code: "CSEN 902", title: "QA Regular course", lectureHours: 2, tutorialHours: 0, labHours: 0, totalHours: 2, courseType: "core", faculty: "MET", placements: [{ major: "CS", semester: 7 }], offeringSeasons: ["Winter"] },
    ]);
    const slot = { slotId: "QA-REVERSAL-L", type: "lecture", groupNumber: 1, day: "Saturday", startTime: "08:00", endTime: "09:00", room: "QA Room", maxCapacity: 10, assignedCount: 1, remainingCapacity: 9 } as const;
    await CourseOffering.create({ term: termId, academicYear: "2026/2027", season: "Winter", courseId: courses[0]._id, courseCode: "CSEN 901", isPublished: true, slots: [slot] });
    const retained = { courseCode: "CSEN 902", inclusion: "bachelorCompanion", metadata: "preserve" };
    await Schedule.create({ studentId: student.studentId, term: termId, academicYear: "2026/2027", studentType: "advisingStudent", status: "draft", totalCreditHours: 5,
      selectedCourses: [{ courseCode: "CSEN 901", extraHoursRequestId: String(record.extraHoursRequestId) }, retained],
      assignedSlots: [{ courseCode: "CSEN 901", slotId: slot.slotId, type: slot.type, day: slot.day, startTime: slot.startTime, endTime: slot.endTime, room: slot.room, extraHoursRequestId: record.extraHoursRequestId }],
    });
    // The upstream advising-rules workspace must accept builder strings and preserve object attribution.
    await Schedule.updateOne({ studentId: student.studentId }, { $push: { selectedCourses: "CSEN 903" } });
    const { AdvisingRulesRepository } = await import("@/repositories/advisingRules.repository");
    const rules = new AdvisingRulesRepository();
    const ruleSnapshot = await rules.findSchedule(student.studentId!, String(termId));
    assert.equal(ruleSnapshot?.selectedCourses.find(course => course.courseCode === "CSEN 903")?.inclusion, "eligible");
    const ruleSession = await connection.startSession();
    try {
      await ruleSession.withTransaction(async () => {
        await rules.writeSchedule(ruleSnapshot!.id, {
          selectedCourses: ruleSnapshot!.selectedCourses.filter(course => course.courseCode !== "CSEN 903").map(course => ({ courseCode: course.courseCode, inclusion: course.inclusion })),
          assignedSlots: ruleSnapshot!.assignedSlots, totalCreditHours: 5, validationStatus: { isValid: false, issues: [] },
        }, ruleSession);
      });
    } finally { await ruleSession.endSession(); }
    const attributed = await Schedule.findOne({ studentId: student.studentId }).lean();
    assert.equal(attributed?.selectedCourses?.find(course => course.courseCode === "CSEN 901").extraHoursRequestId, String(record.extraHoursRequestId));
    assert.equal(attributed?.selectedCourses?.find(course => course.courseCode === "CSEN 902").metadata, "preserve");
    const pending = await service.submit(student, { financialRecordId: String(record._id), reason: "QA remove extra course" });
    await service.decide(coordinators[0], pending!.id, { decision: "approved", note: "QA approved" });
    const schedule = await Schedule.findOne({ studentId: student.studentId }).lean();
    assert.deepEqual(schedule?.selectedCourses, [retained]);
    assert.equal(schedule?.assignedSlots.length, 0);
    assert.equal(schedule?.totalCreditHours, 2);
    const offering = await CourseOffering.findOne({ courseCode: "CSEN 901" }).lean();
    assert.equal(offering?.slots[0].assignedCount, 0);
    assert.equal(offering?.slots[0].remainingCapacity, 10);
    await Schedule.deleteMany({ studentId: student.studentId });
  });

  if (process.env.FINANCIAL_REVERSAL_BROWSER === "enabled") {
    await t.test("production browser submission, review, refund, cancellation and direct fulfillment", async () => {
      const { hash } = await import("bcryptjs");
      const password = `QA-${randomBytes(12).toString("hex")}`;
      await User.updateMany({}, { $set: { passwordHash: await hash(password, 4) } });
      const paid = await charge(), deferred = await charge(true), direct = await charge();
      const { verifyFinancialReversalBrowser } = await import("./support/financialReversalBrowser");
      await verifyFinancialReversalBrowser({ password, studentId: student.studentId!,
        paid: { id: String(paid._id), reference: paid.referenceNumber },
        deferred: { id: String(deferred._id), reference: deferred.referenceNumber },
        direct: { id: String(direct._id), reference: direct.referenceNumber },
      });
      assert.equal((await FinancialRecord.findById(paid._id).lean())?.status, "refunded");
      assert.equal((await FinancialRecord.findById(deferred._id).lean())?.status, "cancelled");
      assert.equal((await FinancialReversalRequest.findOne({ financialRecordId: direct._id }).lean())?.status, "fulfilled");
    });
  }
});

