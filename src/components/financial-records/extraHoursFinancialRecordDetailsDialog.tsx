"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { useState, type FormEvent } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import TextField from "@/components/ui/textField";
import type { ExtraHoursFinancialRecord } from "@/types/extraHoursFinancialRecord.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";

interface ExtraHoursFinancialRecordDetailsDialogProps {
  record: ExtraHoursFinancialRecord;
  canReverseDirectly?: boolean;
  onClose: () => void;
  onReversed: (action: "refund" | "cancel") => void;
}

function statusTone(status: string): StatusBadgeTone {
  if (status === "paid") return "success";
  if (status === "failed" || status === "cancelled") return "error";
  if (status === "deferred") return "info";
  return "neutral";
}

export default function ExtraHoursFinancialRecordDetailsDialog({
  record,
  canReverseDirectly = false,
  onClose,
  onReversed,
}: ExtraHoursFinancialRecordDetailsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const action = record.recordType === "payment" && record.status === "paid" &&
    (record.settlementOption === "gateway" || record.settlementOption === "wallet")
    ? "refund"
    : record.recordType === "deferredCharge" && record.status === "deferred" &&
      record.settlementOption === "installment"
      ? "cancel"
      : null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  async function submitReversal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const response = await fetch(`/api/financial-records/extra-hours/${record.id}/reverse`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      const result = await response.json() as {
        data?: { action?: "refund" | "cancel" };
        error?: string;
      };
      if (!response.ok || result.data?.action !== action) {
        setError(result.error ?? "Unable to reverse this charge. Refresh the list and try again.");
        return;
      }
      onReversed(action);
    } catch {
      setError("Unable to reach financial records. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-2xl overflow-y-auto rounded-md border border-hairline bg-canvas p-0 text-ink backdrop:bg-overlay"
      aria-labelledby="financial-record-details-title"
    >
      <div className="space-y-6 p-6">
        <header className="flex flex-col gap-4 border-b border-hairline pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <p className="text-caption text-muted">Extra-hours financial record</p>
            <h2 id="financial-record-details-title" className="break-all text-title-lg font-normal text-ink">
              {record.referenceNumber}
            </h2>
            <p className="break-all text-sm text-muted">Record ID: {record.id}</p>
          </div>
          <SecondaryButton type="button" size="sm" onClick={onClose}>Close</SecondaryButton>
        </header>

        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-caption text-muted">Student</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{record.student.fullName}</dd>
            <dd className="mt-1 text-sm text-muted">{record.student.studentId}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Extra-hours request</dt>
            <dd className="mt-1 break-all text-sm font-medium text-ink">{record.request.id}</dd>
            <dd className="mt-1 text-sm text-muted">{record.request.requestedHours} extra hours</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Amount</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{formatWalletAmount(record.amount)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Settlement option</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{humanizeLabel(record.settlementOption)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Transaction or deferred-charge reference</dt>
            <dd className="mt-1 break-all text-sm font-medium text-ink">{record.referenceNumber}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Record type</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{humanizeLabel(record.recordType)}</dd>
          </div>
          {record.installmentPeriod && <div>
            <dt className="text-caption text-muted">Installment period</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{record.installmentPeriod}</dd>
          </div>}
          <div>
            <dt className="text-caption text-muted">Relevant date</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              <time dateTime={record.createdAt}>{formatCairoDateTime(record.createdAt)}</time>
            </dd>
            <dd className="mt-1 text-sm text-muted">Cairo time</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Status</dt>
            <dd className="mt-1">
              <StatusBadge tone={statusTone(record.status)} dot>{humanizeLabel(record.status)}</StatusBadge>
            </dd>
          </div>
          {record.reversalReason && <div>
            <dt className="text-caption text-muted">Reversal reason</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{record.reversalReason}</dd>
          </div>}
          {record.reversedBy && <div>
            <dt className="text-caption text-muted">Reversed by account</dt>
            <dd className="mt-1 break-all text-sm font-medium text-ink">{record.reversedBy}</dd>
          </div>}
          {record.reversedAt && <div>
            <dt className="text-caption text-muted">Reversed on</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{formatCairoDateTime(record.reversedAt)}</dd>
          </div>}
        </dl>
        {action && canReverseDirectly && <form onSubmit={submitReversal} className="space-y-4 border-t border-hairline pt-4">
          <div className="space-y-2">
            <h3 className="text-title-md font-normal text-ink">
              {action === "refund" ? "Refund this payment" : "Cancel this deferred charge"}
            </h3>
            <p className="text-sm text-body">
              {action === "refund"
                ? "The amount will be credited to the student's wallet, and this request's schedule additions will be removed."
                : "This request will be cancelled and its schedule additions removed. The charge will be removed from the next installment; no wallet credit will be made."}
            </p>
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          <p className="text-sm text-muted">A matching pending refund or cancellation request will also be marked fulfilled.</p>
          <TextField
            label="Reason for reversal"
            value={reason}
            onChange={event => setReason(event.target.value)}
            maxLength={1000}
            required
            disabled={isSubmitting}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <SecondaryButton type="button" size="sm" disabled={isSubmitting} onClick={onClose}>Keep charge</SecondaryButton>
            <SecondaryButton type="submit" size="sm" tone="danger" disabled={isSubmitting || !reason.trim()}>
              {isSubmitting
                ? "Processing…"
                : action === "refund" ? "Refund to wallet" : "Cancel deferred charge"}
            </SecondaryButton>
          </div>
        </form>}
      </div>
    </dialog>
  );
}
