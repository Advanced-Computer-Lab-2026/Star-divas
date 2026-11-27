import { createHash } from "node:crypto";
import dns from "node:dns/promises";
import { MongoClient, ObjectId } from "mongodb";
dns.setServers(["8.8.8.8", "8.8.4.4"]);
if (process.env.GATEWAY_RETRY_MANUAL_CONFIRM !== "gateway-retry-manual") throw new Error("Set GATEWAY_RETRY_MANUAL_CONFIRM=gateway-retry-manual after checking the target.");
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");
const apply = process.argv.includes("--apply"), cleanup = process.argv.includes("--cleanup");
if (apply === cleanup) throw new Error("Choose --apply or --cleanup.");
const objectId = text => new ObjectId(createHash("sha256").update(text).digest("hex").slice(0, 24));
const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  await client.connect(); const db = client.db(), session = client.startSession();
  try {
    const result = await session.withTransaction(async () => {
      const student = await db.collection("users").findOne({ email: "advisingstudent@student.guc.edu.eg", role: "advisingStudent", accountStatus: "active" }, { session });
      if (student?.studentId !== "64-10001") throw new Error("Expected designated test student is required.");
      const source = await db.collection("extra_hours_requests").findOne({ fixtureTag: "omar-meeting-88-92-20261110", studentId: student.studentId }, { session });
      if (!source || source.totalCost !== 3200 || source.courses?.[0]?.code !== "CSEN 704") throw new Error("Expected meeting source request is required; no guessing or modification of it.");
      const summary = [];
      for (const status of ["failed", "cancelled"]) {
        const fixtureTag = "omar-retry-demo-93-20261110-" + status;
        const requestId = objectId(fixtureTag + ":request"), attemptId = objectId(fixtureTag + ":attempt"), recordId = objectId(fixtureTag + ":record");
        const requests = db.collection("extra_hours_requests"), attempts = db.collection("extra_hours_payment_attempts"), records = db.collection("financial_records");
        const existing = await requests.findOne({ _id: requestId }, { session });
        if (existing && (existing.fixtureTag !== fixtureTag || existing.studentId !== student.studentId)) throw new Error("Fixture collision; refusing changes.");
        if (cleanup) {
          if (!existing) { summary.push({ status, removed: false }); continue; }
          const linked = await records.find({ extraHoursRequestId: requestId }, { session }).toArray();
          const linkedAttempts = await attempts.find({ requestId }, { session }).toArray();
          if (existing.settlementStatus !== status || existing.paymentChoiceVersion !== 1 || existing.financialRecordId || existing.activatedAt || existing.paymentReconciliationRequired ||
              linked.length !== 1 || linked[0].fixtureTag !== fixtureTag || linked[0].status !== status || linkedAttempts.length !== 1 ||
              linkedAttempts[0].fixtureTag !== fixtureTag || linkedAttempts[0].terminalVerifiedAt || linkedAttempts[0].supersededBy ||
              await db.collection("schedules").findOne({ "assignedSlots.extraHoursRequestId": { $in: [requestId, String(requestId)] } }, { session })) throw new Error("Fixture changed or has linked activity; refusing cleanup/reset.");
          await records.deleteOne({ _id: recordId, fixtureTag }, { session });
          await attempts.deleteOne({ _id: attemptId, fixtureTag }, { session });
          await requests.deleteOne({ _id: requestId, fixtureTag }, { session });
          summary.push({ status, removed: true }); continue;
        }
        if (existing) { summary.push({ status: existing.settlementStatus, requestId: String(requestId), operation: "alreadyExists" }); continue; }
        if (await records.findOne({ _id: recordId }, { session }) || await attempts.findOne({ _id: attemptId }, { session })) throw new Error("Partial/colliding fixture exists; review instead of overwriting.");
        const now = new Date();
        await requests.insertOne({ _id: requestId, fixtureTag, studentId: student.studentId, term: source.term, advisorId: source.advisorId,
          academicYear: source.academicYear, season: source.season, requestedHours: source.requestedHours, courses: source.courses, totalCost: source.totalCost,
          coordinatorDecision: "approved", coordinatorNote: `MEETING DEMO 93 — synthetic ${status} gateway example. Not a real Paymob transaction; requires genuine sandbox failure for full retry.`,
          resolvedBy: source.resolvedBy, resolvedAt: now, submittedAt: now, createdAt: now, updatedAt: now,
          settlementStatus: status, settlementOption: null, paymentChoice: "payNow", paymentChoiceVersion: 1, gatewayAttemptId: attemptId, financialRecordId: null,
          reversalReason: null, reversedBy: null, reversedAt: null }, { session });
        // Negative provider IDs cannot match a valid positive-ID Paymob callback. No verified-terminal proof is fabricated.
        await attempts.insertOne({ _id: attemptId, fixtureTag, requestId, userId: student._id, studentId: student.studentId, amount: source.totalCost,
          status, orderId: -parseInt(String(attemptId).slice(0, 10), 16), transactionId: null, terminalVerifiedAt: null, createdAt: now, updatedAt: now }, { session });
        await records.insertOne({ _id: recordId, fixtureTag, studentId: student.studentId, term: source.term, extraHoursRequestId: requestId,
          recordType: "payment", settlementOption: "gateway", status, amount: source.totalCost, currency: "EGP", referenceNumber: "DEMO93-" + status.toUpperCase() + "-" + requestId,
          resultingWalletBalance: null, installmentPeriod: null, reversalReason: null, reversedBy: null, reversedAt: null, receiptUrl: null, createdAt: now, updatedAt: now }, { session });
        summary.push({ status, requestId: String(requestId), operation: "apply" });
      }
      return { fixtures: summary, walletBalance: student.walletBalance, walletUnchanged: true, realGatewayTransactions: 0 };
    });
    console.log(JSON.stringify(result, null, 2));
  } finally { await session.endSession(); }
} finally { await client.close(); }
