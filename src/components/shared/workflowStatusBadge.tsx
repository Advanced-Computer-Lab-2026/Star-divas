import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import { humanizeLabel } from "@/utils/format.utils";

const WORKFLOW_STATUS_DISPLAY: Record<string, { label: string; tone: StatusBadgeTone }> = {
    scheduleAssigned: { label: "Schedule assigned", tone: "success" },
    swapRequestOpen: { label: "Swap request open", tone: "info" },
    swapCompleted: { label: "Swap completed", tone: "success" },
    swapWithdrawn: { label: "Swap withdrawn", tone: "neutral" },
    swapExpired: { label: "Swap expired", tone: "error" },
    notStarted: { label: "Not started", tone: "neutral" },
    draft: { label: "Draft", tone: "default" },
    readyForStudentReview: { label: "Ready for student review", tone: "info" },
    changeRequestPending: { label: "Change request pending", tone: "default" },
    pendingApproval: { label: "Pending approval", tone: "default" },
    awaitingPaymentChoice: { label: "Awaiting payment choice", tone: "default" },
    deferredToNextInstallment: { label: "Deferred to next installment", tone: "neutral" },
    readyToProcess: { label: "Ready to process", tone: "success" },
    processed: { label: "Processed", tone: "success" },
    reopened: { label: "Reopened", tone: "info" },
};

export function workflowStatusLabel(status: string) {
    return WORKFLOW_STATUS_DISPLAY[status]?.label ?? humanizeLabel(status);
}

/** Workflow status shown as an Apple-style tinted pill across all student tables. */
export default function WorkflowStatusBadge({ status }: { status?: string | null }) {
    if (!status) return <span className="text-muted">—</span>;
    const display = WORKFLOW_STATUS_DISPLAY[status] ?? { label: humanizeLabel(status), tone: "neutral" };
    return (
        <StatusBadge tone={display.tone} dot className="whitespace-nowrap">
            {display.label}
        </StatusBadge>
    );
}

export { WorkflowStatusBadge };
