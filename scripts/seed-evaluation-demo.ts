/**
 * Evaluation demo data (27 Nov 2026). Fills the gaps found when the shared database was checked
 * against the course's evaluation checklist. Paymob is out of scope.
 *
 * ADD-ONLY: it inserts new, clearly labelled records (demo students 99-96001…99-96010, fixtureTag
 * "evaluation-demo-v1"). It never updates or deletes existing data, refuses to run if any of its
 * records already exist, and writes everything in one transaction (all or nothing).
 *
 * Dry run (default, no writes):
 *   node --env-file=.env.local --import ./tests/support/serverOnly.mjs --import tsx scripts/seed-evaluation-demo.ts
 * Apply:
 *   EVALUATION_DEMO_CONFIRM=evaluation-demo node --env-file=.env.local --import ./tests/support/serverOnly.mjs --import tsx scripts/seed-evaluation-demo.ts --apply
 */
import bcrypt from "bcryptjs";
import mongoose, { Types, type Model } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { CourseOffering } from "@/models/CourseOffering";
import { ExitExamRequestModel as ExitExamRequest } from "@/models/ExitExamRequest";
import { ExtraHoursRequest } from "@/models/ExtraHoursRequest";
import { FinancialRecord } from "@/models/FinancialRecord";
import { FinancialReversalRequest } from "@/models/FinancialReversalRequest";
import { GraduationPlanModel as GraduationPlan } from "@/models/GraduationPlan";
import { MandatoryCourseRemovalRequest } from "@/models/MandatoryCourseRemovalRequest";
import { Schedule } from "@/models/Schedule";
import { ScheduleActivity } from "@/models/ScheduleActivity";
import { User } from "@/models/User";

const FIXTURE_TAG = "evaluation-demo-v1";
const APPLY = process.argv.includes("--apply");
const DEMO_PASSWORD = "Password1"; // same convention as the other development fixtures
const DEMO_IDS = Array.from({ length: 10 }, (_, i) => `99-960${String(i + 1).padStart(2, "0")}`);

type Doc = Record<string, unknown> & { _id: Types.ObjectId };
type StaffDoc = {
  _id: Types.ObjectId;
  fullName: string;
  email: string;
  role: "advisor" | "coordinator";
  accountStatus: "active";
};
const at = (iso: string) => new Date(iso);

async function main() {
  if (APPLY && process.env.EVALUATION_DEMO_CONFIRM !== "evaluation-demo") {
    throw new Error("Set EVALUATION_DEMO_CONFIRM=evaluation-demo together with --apply to write.");
  }
  await connectToDatabase();
  const db = mongoose.connection.db!;

  // ---- Preconditions (read-only) ----
  const staff = async (email: string, role: StaffDoc["role"]) => {
    const user = await db.collection<StaffDoc>("users").findOne({ email, role, accountStatus: "active" });
    if (!user) throw new Error(`Required ${role} ${email} is missing.`);
    return user;
  };
  const advisor = await staff("advisor@guc.edu.eg", "advisor");
  const advisor2 = await staff("advisor2@guc.edu.eg", "advisor");
  const coordinator = await staff("coordinator@guc.edu.eg", "coordinator");

  const termBy = async (season: string, academicYear: string) => {
    const term = await db.collection("terms").findOne({ season, academicYear });
    if (!term) throw new Error(`Term ${season} ${academicYear} is missing.`);
    return term as unknown as { _id: Types.ObjectId; season: string; academicYear: string };
  };
  const winter = await termBy("Winter", "2026/2027");
  const spring = await termBy("Spring", "2026/2027");
  const summer = await termBy("Summer", "2026/2027");

  const neededCourses = ["GPLN 701", "GPLN 702", "GPLN 703", "GPLN 704", "GPLN 802", "GPLN 803", "MATH 501", "CSEN 702", "CSEN 1001", "CSEN 704", "DMET 706"];
  const courseDocs = await db.collection("courses").find({ code: { $in: neededCourses } }).toArray();
  const course = (code: string) => {
    const found = courseDocs.find((c) => c.code === code);
    if (!found) throw new Error(`Catalogue course ${code} is missing.`);
    return found as unknown as { _id: Types.ObjectId; code: string; creditHours: number };
  };
  neededCourses.forEach(course);

  const already = await User.countDocuments({ studentId: { $in: DEMO_IDS } }).exec();
  const tagged = await Promise.all(["users", "extra_hours_requests", "financial_records", "schedule_activity", "course_offerings", "schedules",
    "graduation_plans", "exit_exam_requests", "mandatory_course_removal_requests", "financial_reversal_requests"]
    .map((name) => db.collection(name).countDocuments({ fixtureTag: FIXTURE_TAG })));
  if (already > 0 || tagged.some((n) => n > 0)) {
    throw new Error("Evaluation demo data already exists. Refusing to add it twice or change it.");
  }
  if (await db.collection("course_offerings").findOne({ term: winter._id, courseCode: "CSEN 1001" })) {
    throw new Error("A Winter 2026/2027 CSEN 1001 offering already exists; refusing to create the full-slot demo offering.");
  }

  // ---- Build documents ----
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const created = at("2026-11-01T08:00:00.000Z");
  const users: Doc[] = [];
  const student = (i: number, fullName: string, extra: Record<string, unknown>, advisorDoc = advisor) => {
    const studentId = DEMO_IDS[i - 1];
    const doc: Doc = {
      _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId, fullName,
      email: `demo.eval${i}@student.guc.edu.eg`, passwordHash, role: "advisingStudent", accountStatus: "active",
      faculty: "MET", major: "CS", currentSemester: 8, gpa: 2.2, academicStanding: "good", advisingReason: "transfer",
      assignedAdvisorId: advisorDoc._id, advisorHistory: [{ advisorId: advisorDoc._id, assignedAt: created, unassignedAt: null }],
      workflowStatus: "notStarted", blockingStep: null, inAdvisingSystem: false, advisorRevision: 1, walletBalance: 0, resetOtp: null,
      academicRecord: { completedHours: 150, completed: [], current: [], remaining: [], failed: [], unattended: [] },
      createdAt: created, updatedAt: created, ...extra,
    };
    users.push(doc);
    return doc;
  };
  const record = (r: Record<string, unknown>) => ({ completedHours: 150, completed: [], current: [], remaining: [], failed: [], unattended: [], ...r });

  const graduating = student(1, "Demo Graduating", { currentSemester: 9, gpa: 1.9, academicRecord: record({ completedHours: 168, remaining: ["GPLN 702", "GPLN 802"] }) });
  const draftPlan = student(2, "Demo Draft Plan", { currentSemester: 10, gpa: 2.0, academicRecord: record({ completedHours: 170, remaining: ["GPLN 703", "GPLN 803"] }) }, advisor2);
  const exitExam = student(3, "Demo Exit Exam", { currentSemester: 9, gpa: 2.4, academicRecord: record({ completedHours: 172, failed: ["GPLN 704"] }) });
  const removal = student(4, "Demo Removal", { currentSemester: 8, gpa: 2.6, advisingReason: "moreThanTwoFailed", academicRecord: record({ completedHours: 140, failed: ["MATH 501", "CSEN 702"] }) }, advisor2);
  const walletPay = student(5, "Demo Wallet Payment", { walletBalance: 5000, academicRecord: record({ remaining: ["DMET 706"] }) });
  const refund = student(6, "Demo Refund", { walletBalance: 1800, academicRecord: record({ remaining: ["CSEN 704"] }) });
  const cancel = student(7, "Demo Cancellation", { academicRecord: record({ remaining: ["DMET 706"] }) }, advisor2);
  const fullSlot = student(8, "Demo Full Slot", { academicRecord: record({ current: ["CSEN 1001"], remaining: ["CSEN 704"] }) });
  const gateway = student(9, "Demo Gateway History", { academicRecord: record({ remaining: ["CSEN 704", "DMET 706"] }) }, advisor2);
  const exitExam2 = student(10, "Demo Exit Exam Two", { currentSemester: 10, gpa: 2.1, academicRecord: record({ completedHours: 174, failed: ["GPLN 701"] }) }, advisor2);

  // Extra-hours requests and the financial records linked to them.
  const extraHours: Doc[] = [];
  const financial: Doc[] = [];
  const reversals: Doc[] = [];
  const eligibility = (graduatingWithinOneYear: boolean, requested: number) => ({
    probation: false, graduatingWithinOneYear, standardAllowance: 21, selectedHours: 18,
    maximumTotalHours: graduatingWithinOneYear ? 34 : 24, requestedHoursWithinLimit: 18 + requested <= (graduatingWithinOneYear ? 34 : 24),
  });
  const extraRequest = (who: Doc, code: string, hours: number, submitted: string, fields: Record<string, unknown>, advisorDoc = advisor, graduatingWithinOneYear = false) => {
    const c = course(code);
    if (c.creditHours !== hours) throw new Error(`${code} has ${c.creditHours} catalogue credit hours, not ${hours}.`);
    const doc: Doc = {
      _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: who.studentId, advisorId: advisorDoc._id,
      academicYear: winter.academicYear, term: winter._id, season: winter.season, requestedHours: hours,
      courses: [{ courseId: c._id, code: c.code, creditHours: hours, isRepeat: false, pricePerHour: 800, subtotal: hours * 800 }],
      totalCost: hours * 800, eligibilityChecks: eligibility(graduatingWithinOneYear, hours),
      coordinatorDecision: "pending", coordinatorNote: null, settlementOption: null, settlementStatus: null, financialRecordId: null,
      paymentChoice: null, paymentChoiceVersion: 0, gatewayAttemptId: null,
      resolvedBy: null, submittedAt: at(submitted), resolvedAt: null, withdrawnBy: null, withdrawnAt: null,
      reversalReason: null, reversedBy: null, reversedAt: null, createdAt: at(submitted), updatedAt: at(submitted), ...fields,
    };
    extraHours.push(doc);
    return doc;
  };
  const approved = (when: string, note: string) => ({ coordinatorDecision: "approved", coordinatorNote: note, resolvedBy: coordinator._id, resolvedAt: at(when) });
  const fin = (who: Doc, req: Doc | null, fields: Record<string, unknown>, when: string) => {
    const doc: Doc = {
      _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: who.studentId, extraHoursRequestId: req?._id ?? null, term: winter._id,
      currency: "EGP", installmentPeriod: null, installmentId: null, installmentDueAt: null, installmentVersion: null, confirmedAt: null,
      resultingWalletBalance: null, reversalReason: null, reversedBy: null, reversedAt: null, receiptUrl: null,
      createdAt: at(when), updatedAt: at(when), ...fields,
    };
    financial.push(doc);
    if (req) req.financialRecordId = doc._id;
    return doc;
  };

  // Pending extra-hours requests (with the existing one: approve, reject and withdraw can all be shown).
  extraRequest(graduating, "GPLN 702", 3, "2026-11-10T09:30:00.000Z", {}, advisor, true);
  extraRequest(fullSlot, "CSEN 704", 4, "2026-11-12T11:00:00.000Z", {});

  // Awaiting payment choice, with a wallet that can cover it (EGP 5,000 for EGP 3,200).
  fin(walletPay, null, { recordType: "walletCredit", amount: 5000, settlementOption: "wallet", status: "paid", referenceNumber: "EVAL-DEMO-WALLET-CREDIT-5", resultingWalletBalance: 5000 }, "2026-10-20T10:00:00.000Z");
  extraRequest(walletPay, "DMET 706", 4, "2026-11-05T10:00:00.000Z", { ...approved("2026-11-08T12:00:00.000Z", "Demo: approved, waiting for the student to choose how to pay."), settlementStatus: "awaitingPaymentChoice" });

  // Paid from the wallet, with a pending refund request from the student.
  fin(refund, null, { recordType: "walletCredit", amount: 5000, settlementOption: "wallet", status: "paid", referenceNumber: "EVAL-DEMO-WALLET-CREDIT-6", resultingWalletBalance: 5000 }, "2026-10-18T09:00:00.000Z");
  const refundReq = extraRequest(refund, "CSEN 704", 4, "2026-10-25T09:00:00.000Z", { ...approved("2026-10-27T10:00:00.000Z", "Demo: approved."), settlementOption: "wallet", settlementStatus: "paid", activatedAt: at("2026-10-28T08:00:00.000Z") });
  const refundPayment = fin(refund, refundReq, { recordType: "payment", amount: 3200, settlementOption: "wallet", status: "paid", referenceNumber: "EVAL-DEMO-WALLET-PAY-6", resultingWalletBalance: 1800 }, "2026-10-28T08:00:00.000Z");

  // Deferred to the next installment, with a pending cancellation request from the advisor.
  const cancelReq = extraRequest(cancel, "DMET 706", 4, "2026-10-26T09:00:00.000Z", { ...approved("2026-10-29T10:00:00.000Z", "Demo: approved."), settlementOption: "installment", settlementStatus: "deferredToNextInstallment", activatedAt: at("2026-10-30T08:00:00.000Z") }, advisor2);
  const cancelCharge = fin(cancel, cancelReq, { recordType: "deferredCharge", amount: 3200, settlementOption: "installment", status: "deferred", referenceNumber: "EVAL-DEMO-DEFERRED-7", installmentPeriod: "Next university installment", confirmedAt: at("2026-10-30T08:00:00.000Z") }, "2026-10-30T08:00:00.000Z");

  // Gateway history across dates: a failed attempt, then a paid one, for search/filter/export variety.
  const gwFailed = extraRequest(gateway, "CSEN 704", 4, "2026-10-08T09:00:00.000Z", { ...approved("2026-10-09T10:00:00.000Z", "Demo: approved."), settlementOption: "gateway", settlementStatus: "failed" }, advisor2);
  fin(gateway, gwFailed, { recordType: "payment", amount: 3200, settlementOption: "gateway", status: "failed", referenceNumber: "EVAL-DEMO-GATEWAY-FAILED-9" }, "2026-10-10T13:00:00.000Z");
  const gwPaid = extraRequest(gateway, "DMET 706", 4, "2026-10-14T09:00:00.000Z", { ...approved("2026-10-15T10:00:00.000Z", "Demo: approved."), settlementOption: "gateway", settlementStatus: "paid", activatedAt: at("2026-10-16T09:00:00.000Z") }, advisor2);
  fin(gateway, gwPaid, { recordType: "payment", amount: 3200, settlementOption: "gateway", status: "paid", referenceNumber: "EVAL-DEMO-GATEWAY-PAID-9" }, "2026-10-16T09:00:00.000Z");

  reversals.push(
    { _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, financialRecordId: refundPayment._id, extraHoursRequestId: refundReq._id, studentId: refund.studentId,
      term: winter._id, action: "refund", amount: 3200, referenceNumber: refundPayment.referenceNumber, settlementOption: "wallet",
      reason: "Demo: I dropped this course and would like the payment back in my wallet.", requestedBy: refund._id, requestedByName: refund.fullName,
      requestedByRole: "advisingStudent", status: "pending", responseNote: null, resolvedBy: null, resolvedByName: null, resolvedAt: null,
      createdAt: at("2026-11-14T10:00:00.000Z"), updatedAt: at("2026-11-14T10:00:00.000Z") },
    { _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, financialRecordId: cancelCharge._id, extraHoursRequestId: cancelReq._id, studentId: cancel.studentId,
      term: winter._id, action: "cancel", amount: 3200, referenceNumber: cancelCharge.referenceNumber, settlementOption: "installment",
      reason: "Demo: the student no longer needs the extra hours; please remove the charge from the next installment.", requestedBy: advisor2._id,
      requestedByName: advisor2.fullName, requestedByRole: "advisor", status: "pending", responseNote: null, resolvedBy: null, resolvedByName: null,
      resolvedAt: null, createdAt: at("2026-11-16T11:00:00.000Z"), updatedAt: at("2026-11-16T11:00:00.000Z") },
  );

  // Mandatory course removal requests (two more pending).
  const removals: Doc[] = [
    ["MATH 501", "firstMakeup", "Demo: the student is sitting the first makeup exam for this course."],
    ["CSEN 702", "secondMakeup", "Demo: the student is sitting the second makeup exam for this course."],
  ].map(([code, reason, explanation], i) => ({
    _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: removal.studentId, advisorId: advisor2._id, academicYear: winter.academicYear,
    term: winter._id, season: winter.season, courseId: course(code)._id, courseCode: code, reason, explanation, status: "pending",
    coordinatorNote: null, resolvedBy: null, submittedAt: at(`2026-11-0${3 + i}T09:00:00.000Z`), resolvedAt: null,
    createdAt: at(`2026-11-0${3 + i}T09:00:00.000Z`), updatedAt: at(`2026-11-0${3 + i}T09:00:00.000Z`),
  }));

  // Exit-exam requests (two pending, so approve and reject can both be shown).
  const exitExams: Doc[] = [[exitExam, "GPLN 704", advisor], [exitExam2, "GPLN 701", advisor2]].map(([who, code, by], i) => ({
    _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: (who as Doc).studentId, advisorId: (by as typeof advisor)._id, term: winter._id,
    academicYear: winter.academicYear, season: winter.season, courseId: course(code as string)._id, courseCode: code,
    reason: `Demo: ${code} is the student's only failed course and is offered only in Winter, so it cannot be repeated before graduation without delaying it.`,
    status: "pending", coordinatorNote: null, resolvedBy: null, submittedAt: at(`2026-11-1${8 + i}T10:00:00.000Z`), resolvedAt: null, version: 1,
    createdAt: at(`2026-11-1${8 + i}T10:00:00.000Z`), updatedAt: at(`2026-11-1${8 + i}T10:00:00.000Z`),
  }));

  // Graduation plans: one submitted (valid: offering seasons and prerequisite order respected) and one private draft.
  const planTerms = (allocation: [typeof winter, string[]][]) => allocation.map(([t, codes]) => ({
    term: t._id, academicYear: t.academicYear, season: t.season, courses: codes,
    termHours: codes.reduce((sum, code) => sum + course(code).creditHours, 0),
  }));
  const plans: Doc[] = [
    { _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: graduating.studentId, advisorId: advisor._id, horizonStartTerm: winter._id,
      status: "submitted", terms: planTerms([[winter, ["GPLN 702"]], [spring, ["GPLN 802"]], [summer, []]]), exitExamRequestId: null,
      coordinatorNote: null, reviewedBy: null, submittedAt: at("2026-11-20T12:00:00.000Z"), reviewedAt: null, reviews: [], version: 2,
      createdAt: at("2026-11-19T12:00:00.000Z"), updatedAt: at("2026-11-20T12:00:00.000Z") },
    { _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: draftPlan.studentId, advisorId: advisor2._id, horizonStartTerm: winter._id,
      status: "privateDraft", terms: planTerms([[winter, ["GPLN 703"]], [spring, []], [summer, []]]), exitExamRequestId: null,
      coordinatorNote: null, reviewedBy: null, submittedAt: null, reviewedAt: null, reviews: [], version: 1,
      createdAt: at("2026-11-21T09:00:00.000Z"), updatedAt: at("2026-11-21T09:00:00.000Z") },
  ];

  // A full slot that matches real assignments: CSEN 1001 lecture group 1 has one seat, taken by the demo student's draft.
  const csen1001 = course("CSEN 1001");
  const offering: Doc = {
    _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, term: winter._id, courseCode: "CSEN 1001", academicYear: winter.academicYear, season: winter.season,
    courseId: csen1001._id, isPublished: true, instructors: ["Demo Instructor"], eligibleCohorts: [{ major: "CS", semester: 8 }, { major: "CS", semester: 9 }],
    slots: [
      { slotId: "CSEN1001-L-G1", type: "lecture", groupNumber: 1, day: "Thursday", startTime: "08:15", endTime: "09:45", room: "H8", maxCapacity: 1, assignedCount: 1, remainingCapacity: 0 },
      { slotId: "CSEN1001-T-G1", type: "tutorial", groupNumber: 1, day: "Thursday", startTime: "10:00", endTime: "11:30", room: "C7.201", maxCapacity: 25, assignedCount: 1, remainingCapacity: 24 },
      { slotId: "CSEN1001-L-G2", type: "lecture", groupNumber: 2, day: "Thursday", startTime: "12:00", endTime: "13:30", room: "H8", maxCapacity: 25, assignedCount: 0, remainingCapacity: 25 },
      { slotId: "CSEN1001-T-G2", type: "tutorial", groupNumber: 2, day: "Thursday", startTime: "14:00", endTime: "15:30", room: "C7.202", maxCapacity: 25, assignedCount: 0, remainingCapacity: 25 },
    ],
    capacity: 76, enrolledCount: 1, createdAt: created, updatedAt: created,
  };
  const schedules: Doc[] = [{
    _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: fullSlot.studentId, academicYear: winter.academicYear, term: winter._id, season: winter.season,
    studentType: "advisingStudent", studyGroup: null, status: "draft", version: 1, reopenReason: null, totalCreditHours: csen1001.creditHours,
    hasBachelorProject: false, bachelorProjectSeason: null, validationStatus: { isValid: true, issues: [] },
    selectedCourses: [{ courseCode: "CSEN 1001", inclusion: "eligible" }],
    assignedSlots: [
      { courseCode: "CSEN 1001", slotId: "CSEN1001-L-G1", extraHoursRequestId: null, type: "lecture", day: "Thursday", startTime: "08:15", endTime: "09:45", room: "H8" },
      { courseCode: "CSEN 1001", slotId: "CSEN1001-T-G1", extraHoursRequestId: null, type: "tutorial", day: "Thursday", startTime: "10:00", endTime: "11:30", room: "C7.201" },
    ],
    createdAt: created, updatedAt: created,
  }, {
    // The graduating student's incomplete draft: extra-hours approval rechecks eligibility against it.
    _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: graduating.studentId, academicYear: winter.academicYear, term: winter._id, season: winter.season,
    studentType: "advisingStudent", studyGroup: null, status: "draft", version: 1, reopenReason: null, totalCreditHours: 0,
    hasBachelorProject: false, bachelorProjectSeason: null, validationStatus: { isValid: false, issues: [] },
    selectedCourses: [], assignedSlots: [], createdAt: created, updatedAt: created,
  }];

  // Schedule activity across several students, staff and dates.
  const staffInfo = (s: typeof advisor) => ({ staffId: s._id, staffName: s.fullName, staffEmail: s.email, staffRole: s.role });
  const activity: Doc[] = ([
    [walletPay, advisor, "processSchedule", 2, "readyForStudentReview", "processed", null, "2026-10-12T09:15:00.000Z"],
    [refund, advisor, "processSchedule", 2, "readyForStudentReview", "processed", null, "2026-10-14T10:40:00.000Z"],
    [refund, coordinator, "reopenSchedule", 3, "processed", "reopened", "Demo: elective changed after the drop deadline.", "2026-10-21T13:05:00.000Z"],
    [refund, advisor, "processSchedule", 4, "readyForStudentReview", "processed", null, "2026-10-23T08:50:00.000Z"],
    [cancel, advisor2, "processSchedule", 2, "readyForStudentReview", "processed", null, "2026-10-16T11:20:00.000Z"],
    [cancel, advisor2, "reopenSchedule", 3, "processed", "reopened", "Demo: student requested a lab group change.", "2026-11-02T09:30:00.000Z"],
    [gateway, coordinator, "processSchedule", 2, "readyForStudentReview", "processed", null, "2026-10-19T14:10:00.000Z"],
    [gateway, coordinator, "reopenSchedule", 3, "processed", "reopened", "Demo: approved slot change needed a new tutorial.", "2026-11-06T12:00:00.000Z"],
    [graduating, advisor, "processSchedule", 2, "readyForStudentReview", "processed", null, "2026-11-09T10:25:00.000Z"],
    [removal, advisor2, "processSchedule", 2, "readyForStudentReview", "processed", null, "2026-11-11T15:45:00.000Z"],
    [removal, coordinator, "reopenSchedule", 3, "processed", "reopened", "Demo: mandatory course removal approved.", "2026-11-17T10:10:00.000Z"],
  ] as const).map(([who, by, action, version, previousStatus, newStatus, reason, when]) => ({
    _id: new Types.ObjectId(), fixtureTag: FIXTURE_TAG, studentId: (who as Doc).studentId, scheduleId: null, term: winter._id, action,
    scheduleVersion: version, previousStatus, newStatus, ...staffInfo(by as typeof advisor), reopeningReason: reason, timestamp: at(when),
  }));

  // ---- Validate every document against the app's models before writing ----
  const sets: [string, Model<unknown>, Doc[]][] = [
    ["users", User as unknown as Model<unknown>, users],
    ["extra_hours_requests", ExtraHoursRequest as unknown as Model<unknown>, extraHours],
    ["financial_records", FinancialRecord as unknown as Model<unknown>, financial],
    ["financial_reversal_requests", FinancialReversalRequest as unknown as Model<unknown>, reversals],
    ["mandatory_course_removal_requests", MandatoryCourseRemovalRequest as unknown as Model<unknown>, removals],
    ["exit_exam_requests", ExitExamRequest as unknown as Model<unknown>, exitExams],
    ["graduation_plans", GraduationPlan as unknown as Model<unknown>, plans],
    ["course_offerings", CourseOffering as unknown as Model<unknown>, [offering]],
    ["schedules", Schedule as unknown as Model<unknown>, schedules],
    ["schedule_activity", ScheduleActivity as unknown as Model<unknown>, activity],
  ];
  for (const [name, model, docs] of sets) {
    for (const doc of docs) {
      try {
        await new model(doc).validate();
      } catch (error) {
        throw new Error(`${name} document failed validation: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  const summary = Object.fromEntries(sets.map(([name, , docs]) => [name, docs.length]));
  if (!APPLY) {
    console.log(JSON.stringify({ mode: "dry run (nothing written)", wouldInsert: summary, demoStudents: users.map((u) => `${u.studentId} ${u.fullName}`) }, null, 2));
    return;
  }

  const session = await mongoose.connection.startSession();
  try {
    await session.withTransaction(async () => {
      for (const [name, , docs] of sets) if (docs.length) await db.collection(name).insertMany(docs, { session });
    });
  } finally {
    await session.endSession();
  }
  console.log(JSON.stringify({ mode: "applied", inserted: summary, fixtureTag: FIXTURE_TAG }, null, 2));
}

main()
  .then(() => mongoose.disconnect())
  .then(() => process.exit(0))
  .catch(async (error) => {
    console.error(error instanceof Error ? error.message : error);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
  });
