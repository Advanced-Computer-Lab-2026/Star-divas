import { createHash } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";

if (process.env.PAYMOB_CHECKOUT_FIXTURE_CONFIRM !== "paymob-checkout-manual" || !process.argv.includes("--apply")) {
  throw new Error("Set PAYMOB_CHECKOUT_FIXTURE_CONFIRM=paymob-checkout-manual and pass --apply.");
}
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required.");
const variants = ["--another", "--third", "--fourth", "--wallet"].filter(flag => process.argv.includes(flag));
if (variants.length > 1) throw new Error("Choose only one fixture variant.");
const variant = variants[0];
const wallet = variant === "--wallet";
const number = wallet ? 5 : variant === "--fourth" ? 4 : variant === "--third" ? 3 : variant === "--another" ? 2 : 1;
const fixtureTag = "paymob-checkout-manual-20261130" + (number === 1 ? "" : "-" + number);
const courseCode = { 1: "CSEN 703", 2: "MATH 501", 3: "CSEN 1001", 4: "DEMO 841", 5: "DEMO 842" }[number];
const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
try {
  await client.connect();
  const db = client.db(), session = client.startSession();
  try {
    const result = await session.withTransaction(async () => {
      const student = await db.collection("users").findOne({ email: "advisingstudent@student.guc.edu.eg", studentId: "64-10001", role: "advisingStudent", accountStatus: "active" }, { session });
      if (!student) throw new Error("The designated active test student is required.");
      const requests = db.collection("extra_hours_requests");
      const id = new ObjectId(createHash("sha256").update(fixtureTag + String(student._id)).digest("hex").slice(0, 24));
      const existing = await requests.findOne({ _id: id }, { session });
      if (existing) {
        if (existing.fixtureTag !== fixtureTag || existing.studentId !== student.studentId) throw new Error("Fixture collision.");
        return { operation: "alreadyExists", requestId: String(id), studentId: student.studentId, email: student.email, status: existing.settlementStatus };
      }
      const source = await requests.findOne({ studentId: student.studentId, fixtureTag: "omar-meeting-88-92-20261110" }, { session });
      if (!source?.term) throw new Error("The existing meeting term is required.");
      const term = await db.collection("terms").findOne({ _id: source.term }, { session });
      const course = await db.collection("courses").findOne({ code: courseCode }, { session });
      const advisor = await db.collection("users").findOne({ _id: source.advisorId, role: "advisor", accountStatus: "active" }, { session });
      const coordinator = await db.collection("users").findOne({ _id: source.resolvedBy, role: "coordinator", accountStatus: "active" }, { session });
      if (!term || !course || !advisor || !coordinator || !Number.isInteger(course.creditHours) || course.creditHours <= 0 || course.creditHours > 34) throw new Error("Canonical term, course and active staff are required.");
      const offering = await db.collection("course_offerings").findOne({ term: term._id, courseCode: course.code, isPublished: true }, { session });
      const related = await requests.findOne({ studentId: student.studentId, term: term._id, "courses.code": course.code }, { session });
      const assigned = await db.collection("schedules").findOne({ studentId: student.studentId, term: term._id, $or: [
        { "assignedSlots.courseCode": course.code }, { "selectedCourses.courseCode": course.code }, { selectedCourses: course.code },
      ] }, { session });
      if (!offering || related || assigned) throw new Error("Course must be published, unassigned and without another request.");
      const now = new Date(), amount = course.creditHours * 800;
      await requests.insertOne({ _id: id, fixtureTag, studentId: student.studentId, advisorId: advisor._id,
        academicYear: term.academicYear, term: term._id, season: term.season, requestedHours: course.creditHours,
        courses: [{ courseId: course._id, code: course.code, creditHours: course.creditHours, isRepeat: false, pricePerHour: 800, subtotal: amount }], totalCost: amount,
        coordinatorDecision: "approved", coordinatorNote: wallet ? "WALLET RECEIPT TEST — synthetic approval for wallet payment and receipt walkthrough; no real university billing." : "PAYMOB CHECKOUT TEST — fresh synthetic approval for sandbox checkout; no real university billing. No gateway attempt or payment has been fabricated.",
        settlementOption: null, settlementStatus: "awaitingPaymentChoice", financialRecordId: null,
        paymentChoice: null, paymentChoiceVersion: 0, gatewayAttemptId: null, paymentReconciliationRequired: false,
        submittedAt: now, resolvedAt: now, resolvedBy: coordinator._id, reversalReason: null, reversedBy: null, reversedAt: null,
        createdAt: now, updatedAt: now }, { session });
      return { operation: "inserted", requestId: String(id), name: student.fullName, email: student.email,
        studentId: student.studentId, course: course.code, hours: course.creditHours, amount,
        walletBalance: student.walletBalance, status: "awaitingPaymentChoice" };
    });
    console.log(JSON.stringify(result, null, 2));
    // Independent readback proves setup created only a request, not a payment or gateway claim.
    const requestId = new ObjectId(result.requestId);
    const row = await db.collection("extra_hours_requests").findOne({ _id: requestId });
    console.log(JSON.stringify({ verified: row?.fixtureTag === fixtureTag, status: row?.settlementStatus,
      gatewayAttemptId: row?.gatewayAttemptId, financialRecordId: row?.financialRecordId,
      linkedAttempts: await db.collection("extra_hours_payment_attempts").countDocuments({ requestId }),
      linkedFinancialRecords: await db.collection("financial_records").countDocuments({ extraHoursRequestId: requestId }) }));
  } finally { await session.endSession(); }
} finally { await client.close(); }
