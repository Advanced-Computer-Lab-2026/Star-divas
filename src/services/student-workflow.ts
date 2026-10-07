export type StudentWorkflowStatus =
  | "scheduleAssigned"
  | "swapRequestOpen"
  | "swapCompleted"
  | "swapWithdrawn"
  | "swapExpired"
  | "notStarted"
  | "draft"
  | "readyForStudentReview"
  | "changeRequestPending"
  | "pendingApproval"
  | "awaitingPaymentChoice"
  | "deferredToNextInstallment"
  | "readyToProcess"
  | "processed"
  | "reopened";

export type WorkflowEvent = {
  status: string;
  updatedAt?: Date | string | null;
  submittedAt?: Date | string | null;
  resolvedAt?: Date | string | null;
  completedAt?: Date | string | null;
  expiresAt?: Date | string | null;
};

export type StudentWorkflowSnapshot = {
  studentType: "normalStudent" | "advisingStudent";
  schedule?: {
    status: string;
    isValid?: boolean;
    updatedAt?: Date | string | null;
  } | null;
  swapRequests?: WorkflowEvent[];
  slotChangeRequests?: WorkflowEvent[];
  approvalRequests?: WorkflowEvent[];
  extraHoursRequests?: WorkflowEvent[];
  now?: Date;
};

export type StudentWorkflowResult = {
  status: StudentWorkflowStatus;
  blockingStep: string | null;
  updatedAt: Date | null;
};

function toDate(value?: Date | string | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function latestEvent(events: WorkflowEvent[]): WorkflowEvent | null {
  return [...events].sort((left, right) => {
    const leftTime = toDate(left.updatedAt ?? left.resolvedAt ?? left.completedAt ?? left.submittedAt)?.getTime() ?? 0;
    const rightTime = toDate(right.updatedAt ?? right.resolvedAt ?? right.completedAt ?? right.submittedAt)?.getTime() ?? 0;
    return rightTime - leftTime;
  })[0] ?? null;
}

function latestDate(values: Array<Date | string | null | undefined>): Date | null {
  return values.reduce<Date | null>((latest, value) => {
    const date = toDate(value);
    return date && (!latest || date > latest) ? date : latest;
  }, null);
}

export function deriveStudentWorkflow(snapshot: StudentWorkflowSnapshot): StudentWorkflowResult {
  const swap = latestEvent(snapshot.swapRequests ?? []);
  const slotRequest = latestEvent(snapshot.slotChangeRequests ?? []);
  const pendingSlotRequest = latestEvent((snapshot.slotChangeRequests ?? []).filter((event) => event.status === "pending"));
  const pendingApproval = latestEvent((snapshot.approvalRequests ?? []).filter((event) => event.status === "pending"));
  const pendingExtraHours = latestEvent((snapshot.extraHoursRequests ?? []).filter((event) => event.status === "pending"));
  const awaitingPayment = latestEvent((snapshot.extraHoursRequests ?? []).filter((event) => event.status === "awaitingPaymentChoice"));
  const deferredPayment = latestEvent((snapshot.extraHoursRequests ?? []).filter((event) => event.status === "deferredToNextInstallment"));
  const scheduleUpdatedAt = snapshot.schedule?.updatedAt;
  const requestUpdatedAt = [
    ...(snapshot.swapRequests ?? []),
    ...(snapshot.slotChangeRequests ?? []),
    ...(snapshot.approvalRequests ?? []),
    ...(snapshot.extraHoursRequests ?? []),
  ].map((event) =>
    event?.updatedAt ?? event?.resolvedAt ?? event?.completedAt ?? event?.submittedAt,
  );
  const updatedAt = latestDate([scheduleUpdatedAt, ...requestUpdatedAt]);

  if (snapshot.studentType === "normalStudent") {
    if (!swap) return { status: "scheduleAssigned", blockingStep: null, updatedAt };
    if (swap.status === "open" && toDate(swap.expiresAt) && toDate(swap.expiresAt)! <= (snapshot.now ?? new Date())) {
      return { status: "swapExpired", blockingStep: null, updatedAt };
    }

    const swapStatuses: Record<string, StudentWorkflowStatus> = {
      open: "swapRequestOpen",
      completed: "swapCompleted",
      withdrawn: "swapWithdrawn",
      expired: "swapExpired",
    };
    const status = swapStatuses[swap.status] ?? "scheduleAssigned";
    return {
      status,
      blockingStep: status === "swapRequestOpen" ? "Complete or withdraw the open swap request" : null,
      updatedAt,
    };
  }

  const scheduleStatus = snapshot.schedule?.status;
  if (!scheduleStatus) return { status: "notStarted", blockingStep: "Create a schedule", updatedAt };
  if (scheduleStatus === "reopened") return { status: "reopened", blockingStep: "Complete and review the reopened schedule", updatedAt };
  if (pendingSlotRequest) return { status: "changeRequestPending", blockingStep: "Resolve the pending slot-change request", updatedAt };
  if (pendingApproval || pendingExtraHours) {
    return { status: "pendingApproval", blockingStep: "Wait for the Coordinator's decision", updatedAt };
  }
  if (awaitingPayment) {
    return { status: "awaitingPaymentChoice", blockingStep: "Choose how to settle the approved extra-hours request", updatedAt };
  }
  if (scheduleStatus === "draft") return { status: "draft", blockingStep: "Complete and validate the draft schedule", updatedAt };
  if (scheduleStatus === "processed") return { status: "processed", blockingStep: null, updatedAt };
  if (deferredPayment) return { status: "deferredToNextInstallment", blockingStep: null, updatedAt };
  if (scheduleStatus === "readyForStudentReview") {
    const status = slotRequest && slotRequest.status !== "pending" ? "readyToProcess" : "readyForStudentReview";
    return {
      status,
      blockingStep: status === "readyForStudentReview" ? "Student review" : "Process the reviewed schedule",
      updatedAt,
    };
  }
  return { status: "notStarted", blockingStep: "Create a schedule", updatedAt };
}