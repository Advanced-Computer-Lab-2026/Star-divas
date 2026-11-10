import { createHash } from "node:crypto";
import dns from "node:dns/promises";
import { MongoClient, ObjectId } from "mongodb";

dns.setServers(["8.8.8.8", "8.8.4.4"]);
if (process.env.PROFILE_PAYMENT_MANUAL_CONFIRM !== "profile-payment-manual") throw new Error("Set PROFILE_PAYMENT_MANUAL_CONFIRM=profile-payment-manual after checking the target.");
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");
const apply = process.argv.includes("--apply"), cleanup = process.argv.includes("--cleanup");
if (apply === cleanup) throw new Error("Choose exactly one of --apply or --cleanup.");
const meeting = process.argv.includes("--meeting");
const fixtureTag = meeting ? "omar-meeting-88-92-20261110" : "omar-manual-88-90-91-20261110";
const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  await client.connect(); const db = client.db(); const session = client.startSession();
  try {
    const result = await session.withTransaction(async () => {
      const users = db.collection("users"), requests = db.collection("extra_hours_requests");
      const student = await users.findOne({ email: "advisingstudent@student.guc.edu.eg", role: "advisingStudent", accountStatus: "active" }, { session });
      if (!student?.studentId) throw new Error("The designated active test Advising Student is required.");
      const id = new ObjectId(createHash("sha256").update(fixtureTag + String(student._id)).digest("hex").slice(0, 24));
      const existing = await requests.findOne({ _id: id }, { session });
      if (existing && (existing.fixtureTag !== fixtureTag || existing.studentId !== student.studentId)) throw new Error("Fixture ID collision; refusing changes.");
      if (cleanup) {
        if (!existing) return { operation: "cleanup", removed: 0 };
        const financial = await db.collection("financial_records").findOne({ extraHoursRequestId: id }, { session });
        const attempt = await db.collection("extra_hours_payment_attempts").findOne({ requestId: id }, { session });
        const schedule = await db.collection("schedules").findOne({ "assignedSlots.extraHoursRequestId": id }, { session });
        if (financial || attempt || schedule || existing.financialRecordId || existing.gatewayAttemptId || existing.paymentChoiceVersion !== 0 ||
            existing.settlementStatus !== "awaitingPaymentChoice" || existing.activatedAt || existing.reversedAt) throw new Error("Fixture has been used; refusing cleanup or balance/history reset.");
        await requests.deleteOne({ _id: id, fixtureTag, studentId: student.studentId }, { session });
        return { operation: "cleanup", removed: 1, walletUnchanged: true };
      }
      if (existing) return { operation: "alreadyExists", requestId: String(id), settlementStatus: existing.settlementStatus, walletBalance: student.walletBalance };
      const pending = await requests.findOne({ studentId: student.studentId, coordinatorDecision: "pending", "courses.code": "DMET 706" }, { session });
      if (!pending?.term) throw new Error("Expected original pending DMET 706 request is missing; refusing to guess term.");
      const term = await db.collection("terms").findOne({ _id: pending.term }, { session });
      const courseCode = meeting ? "CSEN 704" : "DMET 706";
      const course = await db.collection("courses").findOne({ code: courseCode }, { session });
      const advisor = await users.findOne({ email: "advisor@guc.edu.eg", role: "advisor", accountStatus: "active" }, { session });
      const coordinator = await users.findOne({ email: "coordinator@guc.edu.eg", role: "coordinator", accountStatus: "active" }, { session });
      if (!term || !course || !advisor || !coordinator || course.creditHours !== 4) throw new Error("Expected test staff, term and four-hour canonical course are required.");
      if (!meeting && student.walletBalance !== 5000) throw new Error("Expected untouched EGP 5,000 test balance; refusing to change or invent a balance.");
      if (meeting) {
        const offering = await db.collection("course_offerings").findOne({ term: term._id, courseCode, isPublished: true }, { session });
        const assigned = await db.collection("schedules").findOne({ studentId: student.studentId, term: term._id, "assignedSlots.courseCode": courseCode }, { session });
        const related = await requests.findOne({ studentId: student.studentId, term: term._id, "courses.code": courseCode }, { session });
        if (!offering || assigned || related) throw new Error("Meeting course must be published, unassigned and without another request; refusing to affect existing coursework.");
      }
      const now = new Date();
      await requests.insertOne({ _id: id, fixtureTag, studentId: student.studentId, advisorId: advisor._id, academicYear: term.academicYear,
        term: term._id, season: term.season, requestedHours: 4,
        courses: [{ courseId: course._id, code: course.code, creditHours: 4, isRepeat: false, pricePerHour: 800, subtotal: 3200 }], totalCost: 3200,
        coordinatorDecision: "approved", coordinatorNote: meeting ? "MEETING DEMO 88–92 — synthetic CSEN 704 approval; no real university billing." : "MANUAL TEST 88/90/91 — synthetic approval for Omar's test account; no real university billing.",
        settlementOption: null, settlementStatus: "awaitingPaymentChoice", financialRecordId: null,
        paymentChoice: null, paymentChoiceVersion: 0, gatewayAttemptId: null,
        submittedAt: now, resolvedAt: now, resolvedBy: coordinator._id,
        reversalReason: null, reversedBy: null, reversedAt: null, createdAt: now, updatedAt: now }, { session });
      return { operation: "apply", requestId: String(id), studentId: student.studentId, course: course.code, hours: 4, totalCost: 3200,
        walletBalance: student.walletBalance, originalPendingRequestUnchanged: String(pending._id) };
    });
    console.log(JSON.stringify(result, null, 2));
  } finally { await session.endSession(); }
} finally { await client.close(); }
