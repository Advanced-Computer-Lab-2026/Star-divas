import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import dns from "node:dns/promises";
import { randomUUID } from "node:crypto";

if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const apply = process.argv.includes("--apply");
const cleanup = process.argv.includes("--cleanup");
if (apply === cleanup || process.argv.length !== 3) {
  throw new Error("Choose exactly one of --apply or --cleanup");
}
if (process.env.EXTRA_HOURS_REFUND_FIXTURE_CONFIRM !== "extra-hours-refund") {
  throw new Error("Set EXTRA_HOURS_REFUND_FIXTURE_CONFIRM=extra-hours-refund to confirm the fixture operation");
}

const fixtureTag = "requirement-102-extra-hours-refund-test";
const openingBalance = 5000;
const fixturePrefix = `DEV102-${Date.now()}-${randomUUID()}`;
let summary;

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
const database = mongoose.connection.db;
const session = await mongoose.startSession();

try {
  await session.withTransaction(async () => {
    const users = database.collection("users");
    const requests = database.collection("extra_hours_requests");
    const records = database.collection("financial_records");
    const schedules = database.collection("schedules");

    if (cleanup) {
      const fixtureUsers = await users.find({ fixtureTag }, { session }).toArray();
      const fixtureRequests = await requests.find({ fixtureTag }, { session }).toArray();
      const fixtureRecords = await records.find({ fixtureTag }, { session }).toArray();
      if (fixtureUsers.length !== 1 || fixtureRequests.length !== 1 || fixtureRecords.length !== 2) {
        throw new Error("Expected one tagged student, request, and two original financial records; refusing cleanup");
      }

      const [student] = fixtureUsers;
      const [request] = fixtureRequests;
      const linkedRecords = await records.find({
        extraHoursRequestId: request._id,
      }, { session }).toArray();
      const sourcePayment = fixtureRecords.find(record =>
        record.recordType === "payment" && record.extraHoursRequestId?.equals(request._id));
      const openingCredit = fixtureRecords.find(record =>
        record.recordType === "walletCredit" && record.extraHoursRequestId == null);
      if (!sourcePayment || !openingCredit || sourcePayment.studentId !== student.studentId ||
        openingCredit.studentId !== student.studentId || request.studentId !== student.studentId) {
        throw new Error("Fixture records do not match the tagged student and request; refusing cleanup");
      }

      const refundRecords = linkedRecords.filter(record => record._id.toString() !== sourcePayment._id.toString());
      if (refundRecords.some(record =>
        record.recordType !== "refund" ||
        record.settlementOption !== "wallet" ||
        record.status !== "paid" ||
        record.studentId !== student.studentId ||
        record.amount !== sourcePayment.amount ||
        !record.referenceNumber.startsWith(`REF-${sourcePayment._id}-`) ||
        !record.reversalReason ||
        !record.reversedBy ||
        !record.reversedAt)) {
        throw new Error("A non-fixture financial record references the request; refusing cleanup");
      }
      if (refundRecords.length > 1) {
        throw new Error("Multiple refund records reference the fixture request; refusing cleanup");
      }
      if (await schedules.countDocuments({ studentId: student.studentId }, { session })) {
        throw new Error("The fixture student now has a schedule; refusing cleanup");
      }

      const expectedBalance = openingBalance + (refundRecords.length ? sourcePayment.amount : 0);
      const persistedStudent = await users.findOne({ _id: student._id }, { session });
      if (persistedStudent?.walletBalance !== expectedBalance) {
        throw new Error("The student's wallet balance changed beyond the fixture opening credit/refund; refusing cleanup");
      }
      if (sourcePayment.status !== (refundRecords.length ? "refunded" : "paid") ||
        request.settlementStatus !== (refundRecords.length ? "refunded" : "paid")) {
        throw new Error("Fixture request or payment state changed unexpectedly; refusing cleanup");
      }

      const deletedRecords = await records.deleteMany({
        _id: { $in: [...fixtureRecords, ...refundRecords].map(record => record._id) },
      }, { session });
      const deletedRequests = await requests.deleteMany({ _id: request._id, fixtureTag }, { session });
      const deletedUsers = await users.deleteMany({ _id: student._id, fixtureTag }, { session });
      summary = {
        operation: "cleanup",
        deletedRecords: deletedRecords.deletedCount,
        deletedRequests: deletedRequests.deletedCount,
        deletedStudents: deletedUsers.deletedCount,
      };
      return;
    }

    if (await users.findOne({ fixtureTag }, { session }) ||
      await requests.findOne({ fixtureTag }, { session }) ||
      await records.findOne({ fixtureTag }, { session })) {
      throw new Error("Requirement 102 refund fixture already exists; use --cleanup before reseeding");
    }

    const advisor = await users.findOne(
      { role: "advisor", accountStatus: "active", inAdvisingSystem: true },
      { session, projection: { _id: 1 } },
    );
    const coordinator = await users.findOne(
      { role: "coordinator", accountStatus: "active" },
      { session, projection: { _id: 1 } },
    );
    const term = await database.collection("terms").findOne({}, {
      session, projection: { _id: 1, academicYear: 1, season: 1 }, sort: { termStart: -1 },
    });
    const courses = await database.collection("courses").find({
      creditHours: { $gte: 1, $lte: 34 },
    }, {
      session,
      projection: { _id: 1, code: 1, creditHours: 1 },
      sort: { code: 1 },
    }).toArray();
    const course = courses.find(candidate => Number.isSafeInteger(candidate.creditHours));
    if (!advisor || !coordinator || !term || !course) {
      throw new Error("An active Advisor, Coordinator, academic term, and whole-credit-hour course are required");
    }

    let studentId;
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = `98-${String(10000 + Math.floor(Math.random() * 90000))}`;
      if (!await users.findOne({ studentId: candidate }, { session })) {
        studentId = candidate;
        break;
      }
    }
    if (!studentId) throw new Error("Could not allocate an unused fixture student ID");

    const id = randomUUID().replaceAll("-", "");
    const email = `refund.test.${id.slice(0, 20)}@student.guc.edu.eg`;
    const now = new Date();
    const amount = course.creditHours * 800;
    const studentObjectId = new mongoose.Types.ObjectId();
    const requestId = new mongoose.Types.ObjectId();
    const paymentId = new mongoose.Types.ObjectId();
    const walletCreditId = new mongoose.Types.ObjectId();
    const paymentReference = `${fixturePrefix}-PAID`;
    const openingReference = `${fixturePrefix}-OPENING-WALLET-CREDIT`;
    const student = {
      _id: studentObjectId,
      fullName: "Requirement 102 Refund Test Student",
      email,
      passwordHash: await bcrypt.hash(randomUUID(), 10),
      role: "advisingStudent",
      accountStatus: "active",
      studentId,
      faculty: "MET",
      major: "CS",
      currentSemester: 7,
      academicStanding: "good",
      gpa: 2,
      assignedAdvisorId: null,
      advisorHistory: [],
      advisorRevision: 0,
      workflowStatus: "notStarted",
      blockingStep: null,
      workflowUpdatedAt: now,
      advisingReason: "transfer",
      academicRecord: { completedHours: 0, completed: [], current: [], remaining: [], failed: [], unattended: [] },
      inAdvisingSystem: false,
      walletBalance: openingBalance,
      fixtureTag,
      createdAt: now,
      updatedAt: now,
    };
    const request = {
      _id: requestId,
      studentId,
      advisorId: advisor._id,
      academicYear: term.academicYear,
      term: term._id,
      season: term.season,
      requestedHours: course.creditHours,
      courses: [{
        courseId: course._id,
        code: course.code,
        creditHours: course.creditHours,
        isRepeat: false,
        pricePerHour: 800,
        subtotal: amount,
      }],
      totalCost: amount,
      coordinatorDecision: "approved",
      coordinatorNote: "Controlled Requirement 102 refund test fixture",
      settlementOption: "gateway",
      settlementStatus: "paid",
      financialRecordId: paymentId,
      resolvedBy: coordinator._id,
      submittedAt: now,
      resolvedAt: now,
      fixtureTag,
      createdAt: now,
      updatedAt: now,
    };
    const financialRecords = [
      {
        _id: walletCreditId,
        studentId,
        extraHoursRequestId: null,
        term: null,
        recordType: "walletCredit",
        amount: openingBalance,
        currency: "EGP",
        settlementOption: "wallet",
        status: "paid",
        referenceNumber: openingReference,
        installmentPeriod: null,
        resultingWalletBalance: openingBalance,
        reversalReason: null,
        reversedBy: null,
        reversedAt: null,
        receiptUrl: null,
        fixtureTag,
        createdAt: now,
        updatedAt: now,
      },
      {
        _id: paymentId,
        studentId,
        extraHoursRequestId: requestId,
        term: term._id,
        recordType: "payment",
        amount,
        currency: "EGP",
        settlementOption: "gateway",
        status: "paid",
        referenceNumber: paymentReference,
        installmentPeriod: null,
        resultingWalletBalance: null,
        reversalReason: null,
        reversedBy: null,
        reversedAt: null,
        receiptUrl: null,
        fixtureTag,
        createdAt: now,
        updatedAt: now,
      },
    ];

    await users.insertOne(student, { session });
    await requests.insertOne(request, { session });
    await records.insertMany(financialRecords, { session });
    summary = {
      operation: "seed",
      fixtureTag,
      student: { studentId, email, name: student.fullName },
      requestId,
      payment: { id: paymentId, referenceNumber: paymentReference, amount, status: "paid" },
      openingWalletCredit: { id: walletCreditId, referenceNumber: openingReference, amount: openingBalance },
      walletBalance: openingBalance,
      nextAction: "Open the paid payment in the staff financial-record list and choose Refund to wallet.",
    };
  });
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await session.endSession();
  await mongoose.disconnect();
}
