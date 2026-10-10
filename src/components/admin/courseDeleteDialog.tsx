"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import type { CourseCatalogueItem } from "@/types/course.types";

interface CourseDeleteDialogProps {
  course: CourseCatalogueItem;
  onClose: () => void;
  onDeleted: (course: CourseCatalogueItem) => void;
}

export default function CourseDeleteDialog({
  course,
  onClose,
  onDeleted,
}: CourseDeleteDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [blockedBy, setBlockedBy] = useState<string[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);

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
      const response = await fetch(`/api/courses/${encodeURIComponent(course.id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }
      if (!response.ok) {
        const result: {
          error?: string;
          details?: { references?: string[] };
        } | null = await response
          .json()
          .catch(() => null);
        setBlockedBy(result?.details?.references ?? []);
        throw new Error(result?.error ?? "Unable to delete the course");
      }
      onDeleted(course);
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete the course"
      );
    } finally {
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
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[min(36rem,calc(100vw_-_2rem))] max-w-none overflow-y-auto rounded-md border border-hairline bg-canvas p-0 text-ink backdrop:bg-overlay"
      aria-labelledby="course-delete-title"
    >
      <div className="space-y-6 p-6">
        <header className="space-y-2">
          <p className="text-caption text-muted">Course catalogue</p>
          <h2 id="course-delete-title" className="text-title-lg font-normal text-ink">
            Delete course?
          </h2>
          <p className="text-sm text-body">
            Delete <span className="font-medium text-ink">{course.code}</span> —{" "}
            {course.title}? This is permanent. Courses referenced by academic or
            scheduling records cannot be deleted.
          </p>
        </header>

        {error ? (
          <Alert tone="error">
            <p>{error}</p>
            {blockedBy.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {blockedBy.map((reference) => (
                  <li key={reference}>{reference}</li>
                ))}
              </ul>
            ) : null}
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
            {isDeleting ? "Deleting…" : "Delete course"}
          </SecondaryButton>
        </footer>
      </div>
    </dialog>
  );
}
