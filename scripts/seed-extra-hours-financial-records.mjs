import mongoose from "mongoose";
import dns from "node:dns/promises";
import { randomUUID } from "node:crypto";

if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const apply = process.argv.includes("--apply");
const cleanup = process.argv.includes("--cleanup");
if (apply === cleanup) throw new Error("Choose exactly one of --apply or --cleanup");
if (process.env.EXTRA_HOURS_FIXTURE_CONFIRM !== "extra-hours-records") {
  throw new Error("Set EXTRA_HOURS_FIXTURE_CONFIRM=extra-hours-records to confirm the fixture operation");
}

const fixtureTag = "requirement-98-extra-hours-financial-records";
const now = new Date();
const reference = `DEV98-${now.getTime()}-${randomUUID()}`;
let summary;

await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
const database = mongoose.connection.db;
const session = await mongoose.startSession();

try {
  await session.withTransaction(async () => {
    const records = database.collection("financial_records");
    const requests = database.collection("extra_hours_requests");
    if (cleanup) {
      const fixtureRequests = await requests.find({ fixtureTag }, { session, projection: { _id: 1 } }).toArray();
      const requestIds = fixtureRequests.map(request => request._id);
      if (requestIds.length) {
        const linkedRecords = await records.find({ extraHoursRequestId: { $in: requestIds } }, { session, projection: { fixtureTag: 1 } }).toArray();
        if (linkedRecords.some(record => record.fixtureTag !== fixtureTag)) {
          throw new Error("A non-fixture financial record references fixture data; refusing cleanup");
        }
      }
      const deletedRecords = await records.deleteMany({ fixtureTag }, { session });
      const deletedRequests = await requests.deleteMany({ fixtureTag }, { session });
      summary = { operation: "cleanup", deletedRecords: deletedRecords.deletedCount, deletedRequests: deletedRequests.deletedCount };
      return;
    }

    if (await records.findOne({ fixtureTag }, { session }) || await requests.findOne({ fixtureTag }, { session })) {
      throw new Error("Requirement 98 fixture already exists; use --cleanup before reseeding");
    }

    const student = await database.collection("users").findOne(
      { role: "advisingStudent", accountStatus: "active", studentId: { $type: "string" } },
      { session, projection: { _id: 1, studentId: 1 } },
    );
    const advisor = await database.collection("users").findOne(
      { role: "advisor", accountStatus: "active", inAdvisingSystem: true },
      { session, projection: { _id: 1 } },
    );
    const coordinator = await database.collection("users").findOne(
      { role: "coordinator", accountStatus: "active" },
      { session, projection: { _id: 1 } },
    );
    const term = await database.collection("terms").findOne({}, {
      session, projection: { _id: 1, academicYear: 1, season: 1 }, sort: { termStart: -1 },
    });
    const course = await database.collection("courses").findOne(
      { creditHours: { $gte: 1 } },
      { session, projection: { _id: 1, code: 1, creditHours: 1 } },
    );
    if (!student || !advisor || !coordinator || !term || !course) {
      throw new Error("An active Advising Student, Advisor, Coordinator, academic term, and course are required");
    }

    const requestedHours = Math.min(2, Math.floor(course.creditHours));
    if (!Number.isSafeInteger(requestedHours) || requestedHours < 1) {
      throw new Error("The selected course has invalid credit hours");
    }
    const totalCost = requestedHours * 800;
    const definitions = [
      { recordType: "payment", settlementOption: "gateway", status: "paid", suffix: "PAID", minutesAgo: 3 },
      { recordType: "deferredCharge", settlementOption: "installment", status: "deferred", suffix: "DEFERRED", minutesAgo: 2 },
      { recordType: "payment", settlementOption: "gateway", status: "failed", suffix: "FAILED", minutesAgo: 1 },
    ];

    const requestDocuments = definitions.map(definition => ({
      _id: new mongoose.Types.ObjectId(),
      studentId: student.studentId,
      advisorId: advisor._id,
      academicYear: term.academicYear,
      term: term._id,
      season: term.season,
      requestedHours,
      courses: [{
        courseId: course._id,
        code: course.code,
        creditHours: requestedHours,
        isRepeat: false,
        pricePerHour: 800,
        subtotal: totalCost,
      }],
      totalCost,
      coordinatorDecision: "approved",
      coordinatorNote: "Development fixture for Requirement 98",
      settlementOption: definition.settlementOption,
      settlementStatus: definition.status === "paid" ? "paid"
        : definition.status === "deferred" ? "deferredToNextInstallment" : "failed",
      financialRecordId: null,
      resolvedBy: coordinator._id,
      submittedAt: now,
      resolvedAt: now,
      fixtureTag,
      createdAt: now,
      updatedAt: now,
    }));

    const financialDocuments = definitions.map((definition, index) => {
      const createdAt = new Date(now.getTime() - definition.minutesAgo * 60_000);
      const _id = new mongoose.Types.ObjectId();
      requestDocuments[index].financialRecordId = _id;
      return {
        _id,
        studentId: student.studentId,
        extraHoursRequestId: requestDocuments[index]._id,
        term: term._id,
        recordType: definition.recordType,
        amount: totalCost,
        currency: "EGP",
        settlementOption: definition.settlementOption,
        status: definition.status,
        referenceNumber: `${reference}-${definition.suffix}`,
        installmentPeriod: definition.status === "deferred" ? "Next university installment" : null,
        resultingWalletBalance: null,
        reversalReason: null,
        reversedBy: null,
        receiptUrl: null,
        fixtureTag,
        createdAt,
        updatedAt: createdAt,
      };
    });

    await requests.insertMany(requestDocuments, { session });
    await records.insertMany(financialDocuments, { session });
    summary = {
      operation: "seed",
      fixtureTag,
      studentId: student.studentId,
      records: financialDocuments.map(record => ({
        id: record._id,
        referenceNumber: record.referenceNumber,
        settlementOption: record.settlementOption,
        status: record.status,
      })),
    };
  });
  console.log(JSON.stringify(summary, null, 2));
} finally {
  await session.endSession();
  await mongoose.disconnect();
}
