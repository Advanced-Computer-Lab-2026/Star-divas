import type {
  CoordinatorWorkflowDashboard,
  CoordinatorWorkflowDashboardItem,
  CoordinatorWorkflowRequestType,
} from "@/types/coordinatorWorkflowDashboard.types";
import {
  deriveStudentWorkflow,
  type StudentWorkflowStatus,
  type WorkflowEvent,
} from "@/services/student-workflow";

type DashboardStudent = {
  studentId: string;
  fullName: string;
  email: string;
  studentType: "normalStudent" | "advisingStudent";
  studyGroup?: number | null;
  assignedAdvisorId: string | null;
  assignedAdvisorName: string | null;
  workflowStatus: StudentWorkflowStatus;
  blockingStep: string | null;
};

type DashboardEvent = {
  _id?: unknown;
  studentId?: string;
  requesterStudentId?: string;
  status?: string;
  coordinatorDecision?: string;
  settlementStatus?: string | null;
  settlementOption?: string | null;
  currentGroup?: number;
  desiredGroups?: number[];
  matchedWithStudentId?: string | null;
  courseCode?: string;
  requestedHours?: number;
  totalCost?: number;
  courses?: Array<{ code?: string }>;
  updatedAt?: Date | string | null;
  submittedAt?: Date | string | null;
  resolvedAt?: Date | string | null;
  completedAt?: Date | string | null;
  expiresAt?: Date | string | null;
};

type CoordinatorWorkflowDashboardRecords = {
  currentTerm: unknown;
  schedules: Array<DashboardEvent & { studentId?: string; status?: string }>;
  swapRequests: DashboardEvent[];
  slotChangeRequests: DashboardEvent[];
  removalRequests: DashboardEvent[];
  extraHoursRequests: DashboardEvent[];
};

const REQUEST_LABELS: Record<CoordinatorWorkflowRequestType, string> = {
  groupSwap: "Group swaps",
  scheduleDraft: "Draft schedules",
  studentReview: "Student review",
  changeRequest: "Change requests",
  approval: "Approval requests",
  settlement: "Settlement",
  processing: "Schedule processing",
  workflow: "Other workflow",
};

const REQUEST_TYPE_ORDER: CoordinatorWorkflowRequestType[] = [
  "groupSwap",
  "scheduleDraft",
  "studentReview",
  "changeRequest",
  "approval",
  "settlement",
  "processing",
  "workflow",
];

function dateToString(value?: Date | string | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function eventDate(event?: DashboardEvent): string | null {
  return dateToString(
    event?.updatedAt
      ?? event?.resolvedAt
      ?? event?.completedAt
      ?? event?.submittedAt,
  );
}

function requestId(event?: DashboardEvent): string | null {
  return event?._id == null ? null : String(event._id);
}

function termValue(term: unknown, key: "academicYear" | "season"): string {
  if (!term || typeof term !== "object" || !(key in term)) return "";
  const value = Reflect.get(term, key);
  return value == null ? "" : String(value);
}

export function buildCoordinatorWorkflowDashboard(
  records: CoordinatorWorkflowDashboardRecords,
  students: DashboardStudent[],
): CoordinatorWorkflowDashboard {
  const studentsById = new Map(students.map((student) => [student.studentId, student]));
  const items: CoordinatorWorkflowDashboardItem[] = [];
  const workflowsByStudent = new Map<string, {
    status: StudentWorkflowStatus;
    blockingStep: string | null;
  }>();

  function addItem(
    student: DashboardStudent,
    requestType: CoordinatorWorkflowRequestType,
    requestStatus: string,
    requestDetails: string | null,
    event?: DashboardEvent,
    requestLabel?: string,
    updatedAt?: Date | string | null,
  ) {
    const id = requestId(event) ?? `workflow-${student.studentId}-${requestType}`;
    const workflow = workflowsByStudent.get(student.studentId);
    items.push({
      id: `${id}-${student.studentId}-${items.length}`,
      studentId: student.studentId,
      fullName: student.fullName,
      email: student.email,
      studentType: student.studentType,
      assignedAdvisorId: student.assignedAdvisorId,
      assignedAdvisorName: student.assignedAdvisorName,
      workflowStatus: workflow ? workflow.status : student.workflowStatus,
      blockingStep: workflow ? workflow.blockingStep : student.blockingStep,
      requestType,
      requestLabel: requestLabel ?? REQUEST_LABELS[requestType],
      requestStatus,
      requestDetails,
      requestId: requestId(event),
      updatedAt: dateToString(updatedAt) ?? eventDate(event),
    });
  }

  const swapsByStudent = new Map<string, DashboardEvent[]>();
  for (const swap of records.swapRequests) {
    const requesterId = swap.requesterStudentId;
    if (requesterId) {
      swapsByStudent.set(requesterId, [...(swapsByStudent.get(requesterId) ?? []), swap]);
    }
    if (swap.status === "completed" && swap.matchedWithStudentId) {
      swapsByStudent.set(
        swap.matchedWithStudentId,
        [...(swapsByStudent.get(swap.matchedWithStudentId) ?? []), swap],
      );
    }
  }

  for (const student of students) {
    if (student.studentType !== "normalStudent") continue;
    const swapEvents = (swapsByStudent.get(student.studentId) ?? []).filter(
      (swap): swap is DashboardEvent & WorkflowEvent => typeof swap.status === "string",
    );
    workflowsByStudent.set(student.studentId, deriveStudentWorkflow({
      studentType: "normalStudent",
      swapRequests: swapEvents,
    }));
  }

  for (const student of students) {
    let hasWorkflowItem = false;
    if (student.studentType === "normalStudent") {
      for (const swap of swapsByStudent.get(student.studentId) ?? []) {
        if (swap.status !== "open" && swap.status !== "completed") continue;
        const expiresAt = dateToString(swap.expiresAt);
        const requestStatus = swap.status === "open" && expiresAt && new Date(expiresAt).getTime() <= Date.now()
          ? "expired"
          : swap.status;
        const currentGroup = swap.currentGroup == null ? "unknown" : String(swap.currentGroup);
        const desiredGroups = (swap.desiredGroups ?? []).join(", ") || "none";
        const matchedStudent = swap.matchedWithStudentId
          ? studentsById.get(swap.matchedWithStudentId)
          : undefined;
        const details = swap.status === "completed"
          ? `Completed; current group ${student.studyGroup ?? "unknown"}${swap.matchedWithStudentId ? `; matched with ${matchedStudent?.fullName ?? swap.matchedWithStudentId}.` : "."}`
          : requestStatus === "expired"
            ? `Expired; current group ${currentGroup}; desired groups ${desiredGroups}.`
            : `Current group ${currentGroup}; desired groups ${desiredGroups}.`;
        addItem(
          student,
          "groupSwap",
          requestStatus,
          details,
          swap,
          "Whole-schedule group swap",
        );
        hasWorkflowItem = true;
      }
    } else {
      const schedule = records.schedules.find((record) => record.studentId === student.studentId);
      if (schedule) {
        const scheduleStatus = schedule.status ?? "unknown";
        const scheduleRequestTypes: Partial<Record<string, CoordinatorWorkflowRequestType>> = {
          draft: "scheduleDraft",
          readyForStudentReview: "studentReview",
          processed: "processing",
          reopened: "processing",
        };
        const scheduleRequestType = scheduleRequestTypes[scheduleStatus] ?? null;
        if (scheduleRequestType) {
          addItem(
            student,
            scheduleRequestType,
            scheduleStatus,
            scheduleStatus === "reopened" ? "Schedule was reopened and needs further work." : null,
            schedule,
            "Advising schedule",
            schedule.updatedAt,
          );
          hasWorkflowItem = true;
        }
        if (student.workflowStatus === "readyToProcess") {
          addItem(student, "processing", "readyToProcess", "Reviewed schedule is ready to process.", schedule, "Advising schedule");
          hasWorkflowItem = true;
        }
      }

      for (const change of records.slotChangeRequests) {
        if (change.studentId !== student.studentId || change.status !== "pending") continue;
        addItem(
          student,
          "changeRequest",
          change.status,
          change.courseCode ? `Requested slot change for ${change.courseCode}.` : "Slot change awaits review.",
          change,
          "Slot change",
        );
        hasWorkflowItem = true;
      }

      for (const removal of records.removalRequests) {
        if (removal.studentId !== student.studentId || removal.status !== "pending") continue;
        addItem(
          student,
          "approval",
          removal.status,
          removal.courseCode ? `Mandatory-course removal: ${removal.courseCode}.` : "Mandatory-course removal awaits a decision.",
          removal,
          "Mandatory-course removal",
        );
        hasWorkflowItem = true;
      }

      for (const extraHours of records.extraHoursRequests) {
        if (extraHours.studentId !== student.studentId) continue;
        if (extraHours.coordinatorDecision === "pending") {
          addItem(
            student,
            "approval",
            "pending",
            `${extraHours.requestedHours ?? "Unknown"} extra hours; EGP ${extraHours.totalCost ?? "amount unavailable"}.`,
            extraHours,
            "Extra-hours approval",
          );
          hasWorkflowItem = true;
        }
        const settlementStatus = extraHours.settlementStatus;
        if (
          extraHours.coordinatorDecision === "approved"
          && settlementStatus
          && ["awaitingPaymentChoice", "deferredToNextInstallment", "failed", "paid"].includes(settlementStatus)
        ) {
          const courseCodes = (extraHours.courses ?? [])
            .map((course) => course.code)
            .filter((code): code is string => Boolean(code));
          const settlement = extraHours.settlementOption
            ? `Settlement option: ${extraHours.settlementOption}.`
            : "Settlement option has not been selected.";
          addItem(
            student,
            "settlement",
            settlementStatus,
            [settlement, courseCodes.length ? `Courses: ${courseCodes.join(", ")}.` : null].filter(Boolean).join(" "),
            extraHours,
            "Extra-hours settlement",
          );
          hasWorkflowItem = true;
        }
      }
    }

    if (!hasWorkflowItem) {
      addItem(
        student,
        "workflow",
        student.workflowStatus,
        student.blockingStep,
        undefined,
        "Current workflow",
      );
    }
  }

  const grouped = new Map<string, CoordinatorWorkflowDashboard["groups"][number]>();
  for (const item of items) {
    const key = [
      item.studentType,
      item.requestType,
      item.assignedAdvisorId ?? "",
    ].join("|");
    const group = grouped.get(key) ?? {
      studentType: item.studentType,
      requestType: item.requestType,
      requestLabel: REQUEST_LABELS[item.requestType],
      advisorId: item.assignedAdvisorId,
      advisorName: item.assignedAdvisorName,
      items: [],
    };
    group.items.push(item);
    grouped.set(key, group);
  }

  const studentTypeOrder = { normalStudent: 0, advisingStudent: 1 };
  const groups = [...grouped.values()].sort((left, right) =>
    studentTypeOrder[left.studentType] - studentTypeOrder[right.studentType]
    || REQUEST_TYPE_ORDER.indexOf(left.requestType) - REQUEST_TYPE_ORDER.indexOf(right.requestType)
    || (left.advisorName ?? "Unassigned").localeCompare(right.advisorName ?? "Unassigned"),
  );

  for (const group of groups) {
    group.items.sort((left, right) =>
      left.fullName.localeCompare(right.fullName)
      || left.studentId.localeCompare(right.studentId)
      || (left.updatedAt ?? "").localeCompare(right.updatedAt ?? ""),
    );
  }

  return {
    academicTerm: records.currentTerm
      ? {
          academicYear: termValue(records.currentTerm, "academicYear"),
          season: termValue(records.currentTerm, "season"),
        }
      : null,
    studentCount: new Set(students.map((student) => student.studentId)).size,
    itemCount: items.length,
    groups,
  };
}
