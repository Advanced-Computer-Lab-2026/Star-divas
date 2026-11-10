import type { GraduationPlanStatus, RequestDecisionStatus } from "./workflows";

export const GRADUATION_PAGE_SIZE = 20;
export const GRADUATION_ACTION_FEEDBACK_MS = 3000;
export const GRADUATION_ACTION_LABELS = {
  save: { pending: "Saving…", success: "Saved", error: "Save failed" },
  submit: { pending: "Submitting…", success: "Submitted", error: "Submit failed" },
  delete: { pending: "Deleting…", success: "Deleted", error: "Delete failed" },
  accept: { pending: "Accepting…", success: "Accepted", error: "Accept failed" },
  reject: { pending: "Rejecting…", success: "Rejected", error: "Reject failed" },
  load: { pending: "Loading…", success: "Loaded", error: "Load failed" },
  request: { pending: "Submitting…", success: "Submitted", error: "Submit failed" },
  approve: { pending: "Approving…", success: "Approved", error: "Approve failed" },
} as const;
export const GRADUATION_PLAN_LABELS: Record<GraduationPlanStatus, string> = {
  privateDraft: "Private draft", submitted: "Awaiting decision", accepted: "Accepted", rejected: "Rejected",
};
export const EXIT_EXAM_LABELS: Record<RequestDecisionStatus, string> = {
  pending: "Awaiting decision", approved: "Approved", rejected: "Rejected",
};
