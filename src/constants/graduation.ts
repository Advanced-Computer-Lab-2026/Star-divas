import type { GraduationPlanStatus, RequestDecisionStatus } from "./workflows";

export const GRADUATION_PAGE_SIZE = 20;
export const GRADUATION_PLAN_LABELS: Record<GraduationPlanStatus, string> = {
  privateDraft: "Private draft", submitted: "Awaiting decision", accepted: "Accepted", rejected: "Rejected",
};
export const EXIT_EXAM_LABELS: Record<RequestDecisionStatus, string> = {
  pending: "Awaiting decision", approved: "Approved", rejected: "Rejected",
};
