import assert from "node:assert/strict";
import test from "node:test";

const uri = process.env.EXTRA_HOURS_REVERSAL_TEST_MONGODB_URI;

test("extra-hours reversals persist atomically on an isolated local replica set", { skip: !uri }, async t => {
  const target = new URL(uri!);
  assert.equal(target.protocol, "mongodb:");
  assert.ok(["127.0.0.1", "localhost"].includes(target.hostname));
  assert.match(target.pathname, /^\/acl_extra_hours_reversal_integration_[a-z0-9_-]+$/);
  assert.equal(target.username, "");
  process.env.MONGODB_URI = uri!;

  const { default: mongoose } = await import("mongoose");
  const { connectToDatabase } = await import("@/lib/db");
  const { Course } = await import("@/models/Course");
  const { CourseOffering } = await import("@/models/CourseOffering");
  const { FinancialRecord } = await import("@/models/FinancialRecord");
  const { Schedule } = await import("@/models/Schedule");
  const { Term } = await import("@/models/Term");
  const { User } = await import("@/models/User");
  const { ExtraHoursFinancialReversalMongoRepository } = await import("@/repositories/extraHoursFinancialReversal.repository");
  const connection = await connectToDatabase();
  const database = connection.connection.db!;
  const ids = Array.from({ length: 3 }, () => new mongoose.Types.ObjectId());
  const [paidStudentId, deferredStudentId, ambiguousStudentId] = ids;
  const studentNumbers = ["98-90301", "98-90302", "98-90303"];
  const termId = new mongoose.Types.ObjectId();
  const courseId = new mongoose.Types.ObjectId();
  const requestIds = Array.from({ length: 3 }, () => new mongoose.Types.ObjectId());
  const recordIds = Array.from({ length: 3 }, () => new mongoose.Types.ObjectId());
  const now = new Date("2026-11-03T18:00:00.000Z");
  const staffId = new mongoose.Types.ObjectId();
  const requestCollection = database.collection("extra_hours_requests");
  const repository = new ExtraHoursFinancialReversalMongoRepository();
  t.after(async () => {
    await requestCollection.deleteMany({ _id: { $in: requestIds } });
    await Promise.all([
      FinancialRecord.deleteMany({ _id: { $in: recordIds } }),
      Schedule.deleteMany({ studentId: { $in: studentNumbers } }),
      CourseOffering.deleteMany({ term: termId }),
      Course.deleteOne({ _id: courseId }),
      Term.deleteOne({ _id: termId }),
      User.deleteMany({ _id: { $in: [...ids, staffId] } }),
    ]);
    await mongoose.disconnect();
  });

  assert.ok((await database.admin().command({ hello: 1 })).setName, "Use a disposable replica set for transaction tests");
  assert.equal(await User.countDocuments({ studentId: { $in: studentNumbers } }), 0, "Fixture student IDs must be unused");
  assert.equal(await FinancialRecord.countDocuments({ _id: { $in: recordIds } }), 0, "Fixture record IDs must be unused");
  await Promise.all([
    User.init(), Term.init(), Course.init(), CourseOffering.init(), Schedule.init(),
    FinancialRecord.createIndexes(),
  ]);
  const slot = {
    slotId: "REVERSAL-L-1",
    type: "lecture",
    groupNumber: 71,
    day: "Saturday",
    startTime: "08:30",
    endTime: "10:00",
    room: "C6.201",
    maxCapacity: 30,
    assignedCount: 3,
    remainingCapacity: 27,
  } as const;

  try {
    await User.insertMany([
      {
        _id: staffId, fullName: "Reversal Fixture Coordinator", email: "reversal.coordinator@guc.edu.eg",
        passwordHash: "not-a-login-password", role: "coordinator", accountStatus: "active",
      },
      ...ids.map((id, index) => ({
        _id: id, fullName: `Reversal Fixture Student ${index + 1}`,
        email: `reversal.student.${index + 1}@student.guc.edu.eg`,
        passwordHash: "not-a-login-password", role: "advisingStudent", accountStatus: "active",
        studentId: studentNumbers[index], walletBalance: 1000,
      })),
    ]);
    await Term.create({
      _id: termId, academicYear: "2026/2027", season: "Winter",
      termStart: now, termEnd: new Date("2027-01-31T00:00:00.000Z"),
      teachingStart: now, teachingEnd: new Date("2027-01-20T00:00:00.000Z"),
      advisingDeadline: new Date("2026-12-01T00:00:00.000Z"),
      swapDeadline: new Date("2026-12-01T00:00:00.000Z"),
    });
    await Course.create({
      _id: courseId, code: "CSEN 901", title: "Reversal Test Course",
      lectureHours: 1, tutorialHours: 1, labHours: 1, totalHours: 3,
      creditHours: 3, courseType: "core", faculty: "MET",
      placements: [{ major: "CS", semester: 7 }], offeringSeasons: ["Winter"],
    });
    await CourseOffering.create({
      academicYear: "2026/2027", term: termId, season: "Winter", courseId,
      courseCode: "CSEN 901", isPublished: true, instructors: [],
      eligibleCohorts: [{ major: "CS", semester: 7 }], slots: [slot],
    });

    const settlementCases = [
      { index: 0, recordType: "payment", status: "paid", settlementOption: "gateway", settlementStatus: "paid" },
      { index: 1, recordType: "deferredCharge", status: "deferred", settlementOption: "installment", settlementStatus: "deferredToNextInstallment" },
      { index: 2, recordType: "payment", status: "paid", settlementOption: "wallet", settlementStatus: "paid" },
    ] as const;
    await Schedule.insertMany(settlementCases.map(({ index }) => ({
      studentId: studentNumbers[index], academicYear: "2026/2027", term: termId, season: "Winter",
      studentType: "advisingStudent", status: "processed", version: 1, totalCreditHours: 3,
      assignedSlots: [{
        courseCode: "CSEN 901", slotId: slot.slotId,
        ...(index === 2 ? {} : { extraHoursRequestId: requestIds[index] }),
        type: "lecture", day: "Saturday", startTime: "08:30", endTime: "10:00", room: "C6.201",
      }],
    })));
    await FinancialRecord.insertMany(settlementCases.map(({ index, recordType, status, settlementOption }) => ({
      _id: recordIds[index], studentId: studentNumbers[index], extraHoursRequestId: requestIds[index],
      term: termId, recordType, amount: 1200, currency: "EGP", settlementOption, status,
      referenceNumber: `REVERSAL-TEST-${index}`, installmentPeriod: index === 1 ? "Winter installment" : null,
      resultingWalletBalance: index === 1 ? null : 1000, createdAt: now,
    })));
    await requestCollection.insertMany(settlementCases.map(({ index, settlementStatus }) => ({
      _id: requestIds[index], studentId: studentNumbers[index], term: termId, financialRecordId: recordIds[index],
      coordinatorDecision: "approved", settlementStatus, totalCost: 1200,
      settlementOption: index === 1 ? "installment" : index === 0 ? "gateway" : "wallet",
      courses: [{ courseId, code: "CSEN 901" }],
      updatedAt: now,
    })));

    await t.test("paid refund credits wallet once and removes attributed schedule additions", async () => {
      const input = {
        financialRecordId: String(recordIds[0]), actorId: String(staffId), reason: "Approved request cancelled.",
        refundReference: "REVERSAL-TEST-REFUND-1", now,
      };
      const result = await repository.reverseRecord(input);
      assert.equal(result.action, "refund");
      assert.equal(result.walletBalance, 2200);
      await assert.rejects(repository.reverseRecord({ ...input, refundReference: "REVERSAL-TEST-REFUND-2" }));

      assert.equal((await User.findById(paidStudentId).lean())?.walletBalance, 2200);
      assert.equal((await FinancialRecord.findById(recordIds[0]).lean())?.status, "refunded");
      assert.equal(await FinancialRecord.countDocuments({
        extraHoursRequestId: requestIds[0], recordType: "refund", settlementOption: "wallet",
        resultingWalletBalance: 2200, referenceNumber: "REVERSAL-TEST-REFUND-1",
      }), 1);
      assert.equal((await requestCollection.findOne({ _id: requestIds[0] }))?.settlementStatus, "refunded");
      const schedule = await Schedule.findOne({ studentId: studentNumbers[0], term: termId }).lean();
      assert.equal(schedule?.assignedSlots.length, 0);
      assert.equal(schedule?.totalCreditHours, 0);
      assert.equal(schedule?.version, 2);
      const offering = await CourseOffering.findOne({ term: termId }).lean();
      assert.equal(offering?.slots[0].assignedCount, 2);
      assert.equal(offering?.slots[0].remainingCapacity, 28);
    });

    await t.test("deferred cancellation removes the charge without a wallet credit", async () => {
      const result = await repository.reverseRecord({
        financialRecordId: String(recordIds[1]), actorId: String(staffId), reason: "Deferred request cancelled.",
        refundReference: "REVERSAL-TEST-UNUSED", now,
      });
      assert.equal(result.action, "cancel");
      assert.equal(result.walletBalance, null);
      assert.equal((await User.findById(deferredStudentId).lean())?.walletBalance, 1000);
      assert.equal((await FinancialRecord.findById(recordIds[1]).lean())?.status, "cancelled");
      assert.equal(await FinancialRecord.countDocuments({ extraHoursRequestId: requestIds[1], recordType: "refund" }), 0);
      assert.equal((await requestCollection.findOne({ _id: requestIds[1] }))?.settlementStatus, "cancelled");
      const schedule = await Schedule.findOne({ studentId: studentNumbers[1], term: termId }).lean();
      assert.equal(schedule?.assignedSlots.length, 0);
      const offering = await CourseOffering.findOne({ term: termId }).lean();
      assert.equal(offering?.slots[0].assignedCount, 1);
      assert.equal(offering?.slots[0].remainingCapacity, 29);
    });

    await t.test("ambiguous untagged schedule slots abort every mutation", async () => {
      await assert.rejects(repository.reverseRecord({
        financialRecordId: String(recordIds[2]), actorId: String(staffId), reason: "Must not guess ownership.",
        refundReference: "REVERSAL-TEST-REFUND-3", now,
      }), /without request attribution/);
      assert.equal((await User.findById(ambiguousStudentId).lean())?.walletBalance, 1000);
      assert.equal((await FinancialRecord.findById(recordIds[2]).lean())?.status, "paid");
      assert.equal((await requestCollection.findOne({ _id: requestIds[2] }))?.settlementStatus, "paid");
      const offering = await CourseOffering.findOne({ term: termId }).lean();
      assert.equal(offering?.slots[0].assignedCount, 1);
    });
  } finally {
    await requestCollection.deleteMany({ _id: { $in: requestIds } });
    await Promise.all([
      FinancialRecord.deleteMany({ _id: { $in: recordIds } }),
      FinancialRecord.deleteMany({ referenceNumber: /^REVERSAL-TEST-REFUND-/ }),
      Schedule.deleteMany({ studentId: { $in: studentNumbers } }),
      CourseOffering.deleteMany({ term: termId }),
      Course.deleteOne({ _id: courseId }),
      Term.deleteOne({ _id: termId }),
      User.deleteMany({ _id: { $in: [...ids, staffId] } }),
    ]);
  }
});
