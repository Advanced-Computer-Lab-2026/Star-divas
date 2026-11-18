import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import type { IUserDocument } from "@/models/User";
import type { ExtraHoursRequestRepository } from "@/repositories/extraHoursRequest.repository";
import {
  ExtraHoursRequestAuthorizationError,
  ExtraHoursRequestConflictError,
  ExtraHoursRequestEligibilityError,
  ExtraHoursRequestService,
} from "@/services/extraHoursRequest.service";
import type { ExtraHoursRequestRecord } from "@/types/extraHours.types";
import { extraHoursRequestQuerySchema } from "@/validators/extraHoursRequest.validator";

const termId = new Types.ObjectId();
const advisorId = new Types.ObjectId();
const coordinatorId = new Types.ObjectId();

function fixture(options: {
  semester?: number;
  academicStanding?: "good" | "probation";
  decision?: "pending" | "approved" | "rejected" | "withdrawn";
  advisorId?: Types.ObjectId;
} = {}) {
  const student = {
    _id: new Types.ObjectId(),
    studentId: "64-10001",
    fullName: "Test Student",
    role: "advisingStudent",
    accountStatus: "active",
    currentSemester: options.semester ?? 8,
    academicStanding: options.academicStanding ?? "good",
    advisingReason: "moreThanTwoFailed",
    gpa: 3.2,
    academicRecord: {
      completed: [{ code: "MATH 201", grade: "B", academicYear: "2024/2025", season: "Winter" }],
      current: [],
      remaining: ["MATH 301"],
      failed: [],
      unattended: [],
    },
  } as unknown as IUserDocument;
  const term = {
    _id: termId,
    academicYear: "2026/2027",
    season: "Winter",
    advisingDeadline: new Date("2099-11-15"),
  };
  const courses = [
    { _id: new Types.ObjectId(), code: "CSEN 704", title: "Operating Systems", creditHours: 4 },
    { _id: new Types.ObjectId(), code: "MATH 201", title: "Calculus", creditHours: 3 },
    { _id: new Types.ObjectId(), code: "MATH 301", title: "Numerical Methods", creditHours: 3 },
  ];
  const record: ExtraHoursRequestRecord = {
    _id: new Types.ObjectId(),
    studentId: "64-10001",
    advisorId: options.advisorId ?? advisorId,
    academicYear: term.academicYear,
    term: termId,
    season: "Winter",
    requestedHours: 3,
    courses: [{
      courseId: courses[1]._id,
      code: "MATH 201",
      creditHours: 3,
      isRepeat: true,
      pricePerHour: 1000,
      subtotal: 3000,
    }],
    totalCost: 3000,
    eligibilityChecks: {
      probation: false,
      graduatingWithinOneYear: false,
      standardAllowance: 24,
      selectedHours: 4,
      maximumTotalHours: 27,
      requestedHoursWithinLimit: true,
    },
    coordinatorDecision: options.decision ?? "pending",
    coordinatorNote: null,
    settlementOption: null,
    settlementStatus: null,
    financialRecordId: null,
    resolvedBy: null,
    submittedAt: new Date("2026-10-01T10:00:00Z"),
    resolvedAt: null,
    withdrawnBy: null,
    withdrawnAt: null,
  };
  let updatedDecision: unknown;
  const repo = {
    findStudent: async () => student,
    findTerm: async () => term,
    findSchedule: async () => ({
      _id: new Types.ObjectId(),
      status: "draft",
      selectedCourses: ["CSEN 704"],
      assignedSlots: [],
    }),
    findCourses: async (codes: string[]) => courses.filter((course) => codes.includes(course.code)),
    findOutstanding: async () => [],
    create: async (input: Partial<ExtraHoursRequestRecord>) => ({ ...record, ...input }),
    findById: async () => record,
    decide: async (input: unknown) => {
      updatedDecision = input;
      return { ...record, coordinatorDecision: "approved" };
    },
    withdraw: async () => ({ ...record, coordinatorDecision: "withdrawn" }),
    list: async () => ({ items: [{ ...record, studentName: "Test Student", advisorName: "Test Advisor", advisorEmail: "advisor@guc.edu.eg", coordinatorName: null }], page: 1, pageSize: 20, totalItems: 1, totalPages: 1 }),
  } as unknown as ExtraHoursRequestRepository;
  const advisor = { _id: advisorId, role: "advisor", accountStatus: "active", inAdvisingSystem: true } as IUserDocument;
  const coordinator = { _id: coordinatorId, role: "coordinator", accountStatus: "active" } as IUserDocument;
  return { student, term, record, repo, advisor, coordinator, getUpdatedDecision: () => updatedDecision };
}

test("Requirement 83 itemizes retake cost and calculates the graduating-semester limit", async () => {
  const data = fixture({ semester: 9 });
  let created: Partial<ExtraHoursRequestRecord> | undefined;
  const repository = {
    ...data.repo,
    create: async (input: Partial<ExtraHoursRequestRecord>) => {
      created = input;
      return { ...data.record, ...input };
    },
  } as unknown as ExtraHoursRequestRepository;
  const service = new ExtraHoursRequestService(repository);
  const result = await service.create({
    studentId: "64-10001",
    termId: termId.toString(),
    courseCodes: ["MATH 201"],
  }, data.advisor);

  assert.equal(result.requestedHours, 3);
  assert.equal(result.totalCost, 3000);
  assert.equal(created?.courses?.[0].isRepeat, true);
  assert.equal(created?.courses?.[0].pricePerHour, 1000);
  assert.equal(created?.eligibilityChecks?.graduatingWithinOneYear, true);
  assert.equal(created?.eligibilityChecks?.maximumTotalHours, 34);
});

test("Requirement 83 rejects probation and requests beyond the term maximum", async () => {
  const probation = fixture({ academicStanding: "probation" });
  await assert.rejects(
    new ExtraHoursRequestService(probation.repo).create({
      studentId: "64-10001", termId: termId.toString(), courseCodes: ["MATH 201"],
    }, probation.advisor),
    ExtraHoursRequestEligibilityError,
  );

  const capped = fixture({ semester: 8 });
  const repository = {
    ...capped.repo,
    findSchedule: async () => ({
      _id: new Types.ObjectId(),
      status: "draft",
      selectedCourses: ["CSEN 704"],
      assignedSlots: [],
    }),
    findCourses: async (codes: string[]) => capped.repo.findCourses(codes),
    findOutstanding: async () => [{ requestedHours: 21 }],
  } as unknown as ExtraHoursRequestRepository;
  await assert.rejects(
    new ExtraHoursRequestService(repository).create({
      studentId: "64-10001", termId: termId.toString(), courseCodes: ["MATH 201"],
    }, capped.advisor),
    ExtraHoursRequestEligibilityError,
  );
});

test("Requirement 87 approval rechecks current eligibility and transitions to approved", async () => {
  const data = fixture();
  const result = await new ExtraHoursRequestService(data.repo).decide(
    data.record._id.toString(),
    { decision: "approved", note: "Eligibility checked." },
    data.coordinator,
  );
  assert.equal(result.decision, "approved");
  assert.equal((data.getUpdatedDecision() as { eligibilityChecks: { requestedHoursWithinLimit: boolean } }).eligibilityChecks.requestedHoursWithinLimit, true);

  const stale = fixture();
  const staleRepository = {
    ...stale.repo,
    findSchedule: async () => ({
      _id: new Types.ObjectId(),
      status: "draft",
      selectedCourses: ["CSEN 704", "MATH 201"],
      assignedSlots: [],
    }),
  } as unknown as ExtraHoursRequestRepository;
  await assert.rejects(
    new ExtraHoursRequestService(staleRepository).decide(
      stale.record._id.toString(),
      { decision: "approved", note: "Recheck eligibility." },
      stale.coordinator,
    ),
    ExtraHoursRequestEligibilityError,
  );
});

test("Requirement 96 permits only the submitting Advisor to withdraw a pending request", async () => {
  const data = fixture();
  const service = new ExtraHoursRequestService(data.repo);
  await assert.rejects(
    service.withdraw(data.record._id.toString(), {
      ...data.advisor,
      _id: new Types.ObjectId(),
    } as IUserDocument),
    ExtraHoursRequestAuthorizationError,
  );
  const result = await service.withdraw(data.record._id.toString(), data.advisor);
  assert.equal(result.decision, "withdrawn");
  const resolved = fixture({ decision: "approved" });
  await assert.rejects(
    new ExtraHoursRequestService(resolved.repo).withdraw(
      resolved.record._id.toString(),
      resolved.advisor,
    ),
    ExtraHoursRequestConflictError,
  );
});

test("Requirements 84–86 list filters and expose withdrawal only to its submitting Advisor", async () => {
  const data = fixture();
  const service = new ExtraHoursRequestService(data.repo);
  const query = { page: 1, pageSize: 20, studentId: "64-10001" };
  const advisorList = await service.list(data.advisor, query);
  assert.equal(advisorList.items[0].canWithdraw, true);
  const otherAdvisorList = await service.list({
    ...data.advisor,
    _id: new Types.ObjectId(),
  } as IUserDocument, query);
  assert.equal(otherAdvisorList.items[0].canWithdraw, false);
  const coordinatorList = await service.list(data.coordinator, {
    page: 1,
    pageSize: 20,
    decision: "pending",
    settlementStatus: "none",
  });
  assert.equal(coordinatorList.totalItems, 1);
  assert.equal(extraHoursRequestQuerySchema.safeParse({
    page: "1",
    pageSize: "20",
    advisorSearch: "Test Advisor",
    settlementOption: "none",
    settlementStatus: "awaitingPaymentChoice",
  }).success, true);
  assert.equal(extraHoursRequestQuerySchema.safeParse({
    advisorSearch: "a".repeat(101),
  }).success, false);
  await assert.rejects(
    service.list(data.advisor, { ...query, decision: "pending" }),
    ExtraHoursRequestAuthorizationError,
  );
});

test("legacy requests without an eligibility snapshot are revalidated for approval", async () => {
  const data = fixture();
  delete (data.record as Partial<ExtraHoursRequestRecord>).eligibilityChecks;
  const result = await new ExtraHoursRequestService(data.repo).decide(
    String(data.record._id), { decision: "approved", note: "Current eligibility checked" }, data.coordinator,
  );
  assert.equal(result.decision, "approved");
  assert.equal((data.getUpdatedDecision() as { eligibilityChecks: { requestedHoursWithinLimit: boolean } }).eligibilityChecks.requestedHoursWithinLimit, true);
});
