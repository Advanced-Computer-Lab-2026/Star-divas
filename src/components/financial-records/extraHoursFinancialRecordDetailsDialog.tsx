"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import type { ExtraHoursFinancialRecord } from "@/types/extraHoursFinancialRecord.types";
import { formatCairoDateTime, humanizeLabel } from "@/utils/format.utils";
import { formatWalletAmount } from "@/utils/wallet.utils";

interface ExtraHoursFinancialRecordDetailsDialogProps {
  record: ExtraHoursFinancialRecord;
  onClose: () => void;
}

function statusTone(status: string): StatusBadgeTone {
  if (status === "paid") return "success";
  if (status === "failed" || status === "cancelled") return "error";
  if (status === "deferred") return "info";
  return "neutral";
}

export default function ExtraHoursFinancialRecordDetailsDialog({
  record,
  onClose,
}: ExtraHoursFinancialRecordDetailsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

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
        </dl>
      </div>
    </dialog>
  );
}
