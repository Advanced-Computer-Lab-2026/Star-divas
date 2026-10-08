"use client";

import { useEffect, useId, useRef, type MouseEvent } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import type { AccountStatus } from "@/constants";

interface StudentAccountStatusDialogProps {
  student: { studentId: string; fullName: string; accountStatus: AccountStatus };
  busy: boolean;
  error: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function StudentAccountStatusDialog({
  student,
  busy,
  error,
  onClose,
  onConfirm,
}: StudentAccountStatusDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const nextStatus = student.accountStatus === "active" ? "inactive" : "active";
  const actionLabel =
    nextStatus === "active" ? "Activate account" : "Deactivate account";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={handleBackdropClick}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100vw_-_2rem)] max-w-[36rem] overflow-y-auto rounded-md border border-hairline bg-canvas p-0 text-ink backdrop:bg-overlay"
    >
      <div className="space-y-6 p-6">
        <header className="space-y-2 border-b border-hairline pb-4">
          <p className="text-caption text-muted">Student account</p>
          <h2 id={titleId} className="text-title-lg font-normal text-ink">
            {actionLabel}?
          </h2>
          <p id={descriptionId} className="text-sm text-body">
            {student.fullName} · {student.studentId}
          </p>
        </header>

        <p className="text-sm text-body">
          {nextStatus === "inactive"
            ? "This prevents the student from signing in. Their academic, scheduling, and audit history will be retained."
            : "This allows the student to sign in again. Their existing academic, scheduling, and audit history remains unchanged."}
        </p>

        {error ? <Alert tone="error">{error}</Alert> : null}

        <footer className="flex flex-col-reverse gap-2 border-t border-hairline pt-4 sm:flex-row sm:justify-end">
          <SecondaryButton size="sm" disabled={busy} onClick={onClose}>
            Cancel
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            tone={nextStatus === "inactive" ? "danger" : "default"}
            disabled={busy}
            onClick={onConfirm}
          >
            {busy ? "Saving…" : actionLabel}
          </SecondaryButton>
        </footer>
      </div>
    </dialog>
  );
}
