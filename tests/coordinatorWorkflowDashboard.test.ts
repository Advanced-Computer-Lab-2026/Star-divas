import assert from "node:assert/strict";
import test from "node:test";
import { buildCoordinatorWorkflowDashboard } from "@/utils/coordinatorWorkflowDashboard.utils";
import { navigationForRole } from "@/utils/navigation.utils";

const students = [
  {
    studentId: "64-00001",
    fullName: "Normal Requester",
    email: "requester@student.guc.edu.eg",
    studentType: "normalStudent" as const,
    assignedAdvisorId: null,
    assignedAdvisorName: null,
    workflowStatus: "swapRequestOpen" as const,
    blockingStep: "Complete or withdraw the open swap request",
  },
  {
    studentId: "64-00002",
    fullName: "Swap Match",
    email: "match@student.guc.edu.eg",
    studentType: "normalStudent" as const,
    assignedAdvisorId: null,
    assignedAdvisorName: null,
    workflowStatus: "scheduleAssigned" as const,
    blockingStep: null,
  },
  {
    studentId: "64-00003",
    fullName: "Draft Student",
    email: "draft@student.guc.edu.eg",
    studentType: "advisingStudent" as const,
    assignedAdvisorId: "advisor-1",
    assignedAdvisorName: "Advisor One",
    workflowStatus: "pendingApproval" as const,
    blockingStep: "Wait for the Coordinator's decision",
  },
  {
    studentId: "64-00004",
    fullName: "Settlement Student",
    email: "settlement@student.guc.edu.eg",
    studentType: "advisingStudent" as const,
    assignedAdvisorId: "advisor-2",
    assignedAdvisorName: "Advisor Two",
    workflowStatus: "awaitingPaymentChoice" as const,
    blockingStep: "Choose how to settle the approved extra-hours request",
  },
];

test("dashboard includes each student and both sides of open and completed group swaps", () => {
  const completedRequester = {
    studentId: "64-00005",
    fullName: "Completed Requester",
    email: "completed@student.guc.edu.eg",
    studentType: "normalStudent" as const,
    studyGroup: 5,
    assignedAdvisorId: null,
    assignedAdvisorName: null,
    workflowStatus: "swapCompleted" as const,
    blockingStep: null,
  };
  const dashboard = buildCoordinatorWorkflowDashboard({
    currentTerm: { academicYear: "2026/2027", season: "Winter" },
    schedules: [],
    swapRequests: [
      {
        _id: "swap-open",
        requesterStudentId: "64-00001",
        status: "open",
        currentGroup: 1,
        desiredGroups: [2, 3],
        submittedAt: new Date("2026-10-01T10:00:00Z"),
      },
      {
        _id: "swap-completed",
        requesterStudentId: completedRequester.studentId,
        matchedWithStudentId: "64-00002",
        status: "completed",
        currentGroup: 4,
        desiredGroups: [5],
        completedAt: new Date("2026-10-02T10:00:00Z"),
      },
    ],
    slotChangeRequests: [],
    removalRequests: [],
    extraHoursRequests: [],
  }, [...students, completedRequester]);

  assert.equal(dashboard.studentCount, 5);
  assert.equal(dashboard.academicTerm?.season, "Winter");
  assert.ok(dashboard.groups.some((group) =>
    group.requestType === "groupSwap"
    && group.items.some((item) => item.studentId === "64-00001" && item.requestStatus === "open"),
  ));
  assert.ok(dashboard.groups.some((group) =>
    group.requestType === "groupSwap"
    && group.items.some((item) => item.studentId === completedRequester.studentId && item.requestStatus === "completed"),
  ));
  assert.ok(dashboard.groups.some((group) =>
    group.requestType === "groupSwap"
    && group.items.some((item) =>
      item.studentId === "64-00002"
      && item.requestStatus === "completed"
      && item.workflowStatus === "swapCompleted",
    ),
  ));
  assert.ok(dashboard.groups.some((group) =>
    group.requestType === "workflow"
    && group.items.some((item) => item.studentId === "64-00004"),
  ));
});

test("dashboard groups advising draft, review, change, approval, settlement and processing states", () => {
  const processingStudent = {
    studentId: "64-00006",
    fullName: "Processed Student",
    email: "processed@student.guc.edu.eg",
    studentType: "advisingStudent" as const,
    assignedAdvisorId: "advisor-3",
    assignedAdvisorName: "Advisor Three",
    workflowStatus: "processed" as const,
    blockingStep: null,
  };
  const dashboard = buildCoordinatorWorkflowDashboard({
    currentTerm: { academicYear: "2026/2027", season: "Winter" },
    schedules: [
      { _id: "schedule-draft", studentId: "64-00003", status: "draft", updatedAt: "2026-10-01T10:00:00Z" },
      { _id: "schedule-review", studentId: "64-00004", status: "readyForStudentReview" },
      { _id: "schedule-processed", studentId: processingStudent.studentId, status: "processed" },
    ],
    swapRequests: [],
    slotChangeRequests: [
      { _id: "change-1", studentId: "64-00003", status: "pending", courseCode: "CSEN 701" },
    ],
    removalRequests: [
      { _id: "removal-1", studentId: "64-00003", status: "pending", courseCode: "MATH 301" },
    ],
    extraHoursRequests: [
      {
        _id: "hours-pending",
        studentId: "64-00003",
        coordinatorDecision: "pending",
        requestedHours: 2,
        totalCost: 1600,
      },
      {
        _id: "hours-settlement",
        studentId: "64-00004",
        coordinatorDecision: "approved",
        settlementStatus: "awaitingPaymentChoice",
        courses: [{ code: "CSEN 701" }],
      },
    ],
  }, [...students, processingStudent]);

  const types = new Set(dashboard.groups.map((group) => group.requestType));
  for (const requestType of ["scheduleDraft", "studentReview", "changeRequest", "approval", "settlement", "processing"] as const) {
    assert.ok(types.has(requestType), `expected ${requestType} group`);
  }
  assert.ok(dashboard.groups.some((group) =>
    group.requestType === "changeRequest"
    && group.advisorName === "Advisor One"
    && group.items[0].requestDetails?.includes("CSEN 701"),
  ));
  assert.ok(dashboard.groups.some((group) =>
    group.requestType === "settlement"
    && group.items[0].requestStatus === "awaitingPaymentChoice",
  ));
  assert.ok(dashboard.groups.some((group) =>
    group.requestType === "approval"
    && group.items.some((item) => item.requestLabel === "Extra-hours approval"),
  ));
});

test("pending-work navigation is exposed only in the Coordinator portal", () => {
  assert.ok(navigationForRole("coordinator", "/profile").links.some(
    (link) => link.href === "/coordinator/workflow" && link.label === "Pending work",
  ));
  assert.ok(!navigationForRole("administrator", "/profile").links.some(
    (link) => link.href === "/coordinator/workflow",
  ));
});

test("open swaps past their expiry are shown as expired system-derived workflow", () => {
  const dashboard = buildCoordinatorWorkflowDashboard({
    currentTerm: null,
    schedules: [],
    swapRequests: [{
      _id: "swap-expired",
      requesterStudentId: "64-00001",
      status: "open",
      expiresAt: new Date("2000-01-01T00:00:00Z"),
    }],
    slotChangeRequests: [],
    removalRequests: [],
    extraHoursRequests: [],
  }, [students[0]]);

  const item = dashboard.groups.flatMap((group) => group.items)[0];
  assert.equal(item.requestStatus, "expired");
  assert.equal(item.workflowStatus, "swapExpired");
});
