"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import type { CourseCatalogueItem } from "@/types/course.types";

interface CourseDetailsDialogProps {
  course: CourseCatalogueItem;
  onClose: () => void;
  onEdit: (course: CourseCatalogueItem) => void;
  onDelete: (course: CourseCatalogueItem) => void;
}

function displayCourseType(value: CourseCatalogueItem["courseType"]): string {
  return value === "huma" ? "Huma" : value[0].toUpperCase() + value.slice(1);
}

function placementLabel(
  placement: CourseCatalogueItem["placements"][number]
): string {
  const { major, semester, semesterEnd } = placement;
  return semesterEnd && semesterEnd !== semester
    ? `${major} · Semesters ${semester}–${semesterEnd}`
    : `${major} · Semester ${semester}`;
}

export default function CourseDetailsDialog({
  course,
  onClose,
  onEdit,
  onDelete,
}: CourseDetailsDialogProps) {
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
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-2xl overflow-y-auto rounded-md border border-hairline bg-canvas p-0 text-ink backdrop:bg-overlay"
      aria-labelledby="course-details-title"
    >
      <div className="space-y-6 p-6">
        <header className="flex flex-col gap-4 border-b border-hairline pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <p className="text-caption text-muted">Course catalogue · Full details</p>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="course-details-title"
                className="text-title-lg font-normal text-ink"
              >
                {course.code}
              </h2>
              <StatusBadge>{displayCourseType(course.courseType)}</StatusBadge>
            </div>
            <p className="text-sm text-body">{course.title}</p>
          </div>
          <SecondaryButton size="sm" onClick={onClose}>
            Close
          </SecondaryButton>
        </header>

        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-caption text-muted">Credit hours</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {course.creditHours === null ? "Not set — legacy record" : course.creditHours}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Faculty</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{course.faculty}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Major and recommended semester</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {course.placements.map(placementLabel).join(", ")}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Offering seasons</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {course.offeringSeasons.length > 0
                ? course.offeringSeasons.join(", ")
                : "Not specified in curriculum"}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Contact hours</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              Lecture {course.lectureHours} · Tutorial {course.tutorialHours} · Lab{" "}
              {course.labHours} · Total {course.totalHours}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Prerequisites</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {course.prerequisites.length > 0
                ? course.prerequisites.join(", ")
                : "None"}
            </dd>
          </div>
        </dl>

        <footer className="flex flex-col-reverse gap-2 border-t border-hairline pt-4 sm:flex-row sm:justify-end">
          <SecondaryButton
            size="sm"
            tone="danger"
            onClick={() => onDelete(course)}
          >
            Delete course
          </SecondaryButton>
          <SecondaryButton size="sm" onClick={() => onEdit(course)}>
            Edit course
          </SecondaryButton>
        </footer>
      </div>
    </dialog>
  );
}
