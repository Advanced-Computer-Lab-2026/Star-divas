"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import type { ScheduleTemplateSummary } from "@/types/scheduleTemplate.types";

interface TemplateDeleteDialogProps {
  template: ScheduleTemplateSummary;
  onClose: () => void;
  onDeleted: (template: ScheduleTemplateSummary) => void;
}

export default function TemplateDeleteDialog({
  template,
  onClose,
  onDeleted,
}: TemplateDeleteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  const templateName = `${template.major} semester ${template.semester} — group ${template.studyGroup}, ${template.season} ${template.academicYear}`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function closeDialog() {
    if (isDeleting) return;
    if (dialogRef.current?.open) dialogRef.current.close();
    onClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) closeDialog();
  }

  async function handleDelete() {
    setError("");
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/schedule-templates/${encodeURIComponent(template.id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }
      if (!response.ok) {
        const result: { error?: string } | null = await response.json().catch(() => null);
        throw new Error(result?.error ?? "Unable to delete the schedule template");
      }
      setIsDeleting(false);
      if (dialogRef.current?.open) dialogRef.current.close();
      onDeleted(template);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete the schedule template"
      );
      setIsDeleting(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClick={handleBackdropClick}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-md border border-hairline bg-canvas p-0 text-ink backdrop:bg-overlay"
      aria-labelledby="template-delete-title"
    >
      <div className="space-y-6 p-6">
        <header className="space-y-2">
          <p className="text-caption text-muted">Schedule templates</p>
          <h2 id="template-delete-title" className="text-title-lg font-normal text-ink">
            Delete template?
          </h2>
          <p className="text-sm text-body">
            Delete <span className="font-medium text-ink">{templateName}</span>? This is
            permanent. Templates that students are assigned to cannot be deleted.
          </p>
        </header>

        {error ? (
          <Alert tone="error">
            <p>{error}</p>
          </Alert>
        ) : null}

        <footer className="flex flex-col-reverse gap-2 border-t border-hairline pt-4 sm:flex-row sm:justify-end">
          <SecondaryButton size="sm" onClick={closeDialog} disabled={isDeleting}>
            Cancel
          </SecondaryButton>
          <SecondaryButton
            size="sm"
            tone="danger"
            onClick={handleDelete}
            disabled={isDeleting}
          >
            {isDeleting ? "Deleting…" : "Delete template"}
          </SecondaryButton>
        </footer>
      </div>
    </dialog>
  );
}
