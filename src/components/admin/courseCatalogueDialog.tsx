"use client";

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import IconButton, { CloseIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import TextField from "@/components/ui/textField";
import {
  COURSE_OFFERING_SEASON_LABELS,
  COURSE_OFFERING_SEASONS,
  COURSE_TYPES,
  FACULTIES,
  MAJORS,
  normalizeCourseOfferingSeasons,
  type CourseOfferingSeason,
  type CourseType,
  type Faculty,
  type Major,
} from "@/constants";
import type { CourseCatalogueInput, CourseCatalogueItem } from "@/types/course.types";
import { courseCatalogueSchema } from "@/validators/course.validator";
import { calculateTotalCourseHours } from "@/utils/course.utils";
import { humanizeLabel } from "@/utils/format.utils";

interface CourseFormState {
  code: string;
  title: string;
  lectureHours: string;
  tutorialHours: string;
  labHours: string;
  courseType: CourseType;
  faculty: Faculty;
  placements: Array<{ major: Major; semester: string; semesterEnd: string }>;
  offeringSeasons: CourseOfferingSeason[];
  prerequisites: string[];
}

const SEMESTER_OPTIONS = Array.from({ length: 10 }, (_, index) => ({
  label: `Semester ${index + 1}`,
  value: String(index + 1),
}));

interface ApiResponse<T> {
  data?: T;
  error?: string;
  details?: {
    fieldErrors?: Record<string, string[] | undefined>;
  };
}

interface CourseCatalogueDialogProps {
  course: CourseCatalogueItem | null;
  courses: CourseCatalogueItem[];
  onClose: () => void;
  onSaved: (course: CourseCatalogueItem, mode: "create" | "edit") => void;
}

function initialForm(course: CourseCatalogueItem | null): CourseFormState {
  if (!course) {
    return {
      code: "",
      title: "",
      lectureHours: "0",
      tutorialHours: "0",
      labHours: "0",
      courseType: "core",
      faculty: FACULTIES[0],
      placements: [{ major: MAJORS[0], semester: "1", semesterEnd: "1" }],
      offeringSeasons: [],
      prerequisites: [],
    };
  }

  return {
    code: course.code,
    title: course.title,
    lectureHours: String(course.lectureHours),
    tutorialHours: String(course.tutorialHours),
    labHours: String(course.labHours),
    courseType: course.courseType,
    faculty: course.faculty,
    placements: course.placements.map(({ major, semester, semesterEnd }) => ({
      major,
      semester: String(semester),
      semesterEnd: String(semesterEnd ?? semester),
    })),
    offeringSeasons: normalizeCourseOfferingSeasons(course.offeringSeasons),
    prerequisites: [...course.prerequisites],
  };
}

function redirectIfUnauthenticated(status: number): boolean {
  if (status !== 401) return false;
  window.location.replace("/api/auth/logout");
  return true;
}

export default function CourseCatalogueDialog({
  course,
  courses,
  onClose,
  onSaved,
}: CourseCatalogueDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<CourseFormState>(() => initialForm(course));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [prerequisiteToAdd, setPrerequisiteToAdd] = useState("");
  const mode = course ? "edit" : "create";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function closeDialog() {
    if (isSubmitting) return;
    if (dialogRef.current?.open) dialogRef.current.close();
    onClose();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) closeDialog();
  }

  function toggleSeason(season: CourseOfferingSeason) {
    setForm((current) => ({
      ...current,
      offeringSeasons: current.offeringSeasons.includes(season)
        ? current.offeringSeasons.filter((item) => item !== season)
        : COURSE_OFFERING_SEASONS.filter(
            (item) => item === season || current.offeringSeasons.includes(item)
          ),
    }));
    setFieldErrors((current) => ({ ...current, offeringSeasons: "" }));
  }

  function toggleMajor(major: Major) {
    setForm((current) => {
      const existing = current.placements.find((placement) => placement.major === major);
      return {
        ...current,
        placements: existing
          ? current.placements.filter((placement) => placement.major !== major)
          : [...current.placements, { major, semester: "1", semesterEnd: "1" }],
      };
    });
    setFieldErrors((current) => ({ ...current, placements: "" }));
  }

  function setFormField<K extends keyof CourseFormState>(
    key: K,
    value: CourseFormState[K]
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: "" }));
  }

  function parsedInput() {
    const input: CourseCatalogueInput = {
      code: form.code,
      title: form.title,
      lectureHours: Number(form.lectureHours),
      tutorialHours: Number(form.tutorialHours),
      labHours: Number(form.labHours),
      creditHours:
        Number(form.lectureHours) +
        Number(form.tutorialHours) +
        Number(form.labHours),
      courseType: form.courseType,
      faculty: form.faculty,
      placements: form.placements.map(({ major, semester, semesterEnd }) => ({
        major,
        semester: Number(semester),
        ...(Number(semester) === Number(semesterEnd)
          ? {}
          : { semesterEnd: Number(semesterEnd) }),
      })),
      offeringSeasons: form.offeringSeasons,
      prerequisites: form.prerequisites,
    };
    return courseCatalogueSchema.safeParse(input);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError("");
    const parsed = parsedInput();
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (typeof key === "string" && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setSubmitError("Review the highlighted course details and try again.");
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    try {
      const response = await fetch(
        mode === "edit" && course
          ? `/api/courses/${encodeURIComponent(course.id)}`
          : "/api/courses",
        {
          method: mode === "edit" ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(parsed.data),
        }
      );
      if (redirectIfUnauthenticated(response.status)) return;

      const result: ApiResponse<CourseCatalogueItem> | null = await response
        .json()
        .catch(() => null);
      if (!response.ok) {
        const serverFieldErrors = result?.details?.fieldErrors;
        if (serverFieldErrors) {
          const nextErrors: Record<string, string> = {};
          for (const [key, messages] of Object.entries(serverFieldErrors)) {
            if (messages?.[0]) nextErrors[key] = messages[0];
          }
          setFieldErrors(nextErrors);
        }
        throw new Error(
          result?.error ??
            (mode === "edit" ? "Unable to update the course" : "Unable to create the course")
        );
      }
      if (!result?.data) {
        throw new Error("The server did not return the saved course");
      }
      onSaved(result.data, mode);
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Unable to save the course"
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const availablePrerequisites = courses.filter(
    (item) =>
      item.id !== course?.id &&
      !form.prerequisites.includes(item.code)
  );
  const totalHours = calculateTotalCourseHours({
    lectureHours: Number(form.lectureHours) || 0,
    tutorialHours: Number(form.tutorialHours) || 0,
    labHours: Number(form.labHours) || 0,
  });

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        closeDialog();
      }}
      onClick={handleBackdropClick}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] max-w-4xl overflow-y-auto rounded-md border border-hairline bg-canvas p-0 text-ink backdrop:bg-overlay"
      aria-labelledby="course-dialog-title"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-6 p-6">
        <header className="space-y-2 border-b border-hairline pb-4">
          <p className="text-caption text-muted">Course catalogue</p>
          <h2 id="course-dialog-title" className="text-title-lg font-normal text-ink">
            {mode === "edit" ? "Edit course" : "Create course"}
          </h2>
          <p className="text-sm text-body">
            Course-code changes are applied to the linked catalogue and historical records.
          </p>
        </header>

        {submitError ? <Alert tone="error">{submitError}</Alert> : null}

        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            label="Course code"
            name="code"
            value={form.code}
            onChange={(event) => setFormField("code", event.target.value)}
            error={fieldErrors.code}
            placeholder="CSEN 102"
            required
            autoComplete="off"
            autoFocus
          />
          <TextField
            label="Course name"
            name="title"
            value={form.title}
            onChange={(event) => setFormField("title", event.target.value)}
            error={fieldErrors.title}
            placeholder="Introduction to Computer Science"
            required
          />
          <DropDown
            label="Course type"
            value={form.courseType}
            options={COURSE_TYPES.map((type) => ({
              label: humanizeLabel(type),
              value: type,
            }))}
            onChange={(event) => {
              const courseType = COURSE_TYPES.find(
                (candidate) => candidate === event.target.value
              );
              if (courseType) setFormField("courseType", courseType);
            }}
          />
          <DropDown
            label="Faculty"
            value={form.faculty}
            options={FACULTIES.map((faculty) => ({
              label: faculty,
              value: faculty,
            }))}
            onChange={(event) => {
              const faculty = FACULTIES.find(
                (candidate) => candidate === event.target.value
              );
              if (faculty) setFormField("faculty", faculty);
            }}
          />
        </div>

        <section className="space-y-3" aria-labelledby="contact-hours-heading">
          <div>
            <h3 id="contact-hours-heading" className="text-base font-medium text-ink">
              Contact hours
            </h3>
            <p className="mt-1 text-sm text-muted">
              Total hours are calculated from lecture, tutorial, and lab hours.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-4">
            {(
              [
                ["lectureHours", "Lecture hours"],
                ["tutorialHours", "Tutorial hours"],
                ["labHours", "Lab hours"],
              ] as const
            ).map(([key, label]) => (
              <TextField
                key={key}
                label={label}
                name={key}
                type="number"
                min="0"
                step="any"
                value={form[key]}
                onChange={(event) => setFormField(key, event.target.value)}
                error={fieldErrors[key]}
                required
              />
            ))}
            <div className="flex min-h-11 flex-col justify-center">
              <span className="text-caption text-muted">
                Total / credit hours
              </span>
              <span className="mt-1 text-sm font-medium text-ink">{totalHours}</span>
            </div>
          </div>
          <p className="text-sm text-body">
            Credit hours are calculated from these contact hours and cannot be entered separately.
          </p>
        </section>

        <section className="space-y-3" aria-labelledby="placements-heading">
          <div>
            <h3 id="placements-heading" className="text-base font-medium text-ink">
              Major and recommended semester
            </h3>
            <p className="mt-1 text-sm text-muted">
              Select every applicable major and its recommended semester.
            </p>
          </div>
          <div className="space-y-4" role="group" aria-label="Course majors">
            {MAJORS.map((major) => {
              const placement = form.placements.find((item) => item.major === major);
              return (
                <div
                  key={major}
                  className="grid grid-cols-2 items-end gap-4 sm:grid-cols-[96px_1fr_1fr]"
                >
                  <FilterChip
                    selected={Boolean(placement)}
                    aria-pressed={Boolean(placement)}
                    onClick={() => toggleMajor(major)}
                    className="col-span-2 w-full sm:col-span-1"
                  >
                    {major}
                  </FilterChip>
                  <DropDown
                    label={`${major} recommended from`}
                    value={placement?.semester ?? ""}
                    placeholder="Select the major"
                    disabled={!placement}
                    options={SEMESTER_OPTIONS}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        placements: current.placements.map((item) =>
                          item.major === major
                            ? { ...item, semester: event.target.value }
                            : item
                        ),
                      }))
                    }
                  />
                  <DropDown
                    label={`${major} recommended through`}
                    value={placement?.semesterEnd ?? ""}
                    placeholder="Select the major"
                    disabled={!placement}
                    options={SEMESTER_OPTIONS}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        placements: current.placements.map((item) =>
                          item.major === major
                            ? { ...item, semesterEnd: event.target.value }
                            : item
                        ),
                      }))
                    }
                  />
                </div>
              );
            })}
          </div>
          {fieldErrors.placements ? (
            <p className="text-sm text-error">{fieldErrors.placements}</p>
          ) : null}
        </section>

        <section className="space-y-3" aria-labelledby="seasons-heading">
          <div>
            <h3 id="seasons-heading" className="text-base font-medium text-ink">
              Offering seasons
            </h3>
            <p className="mt-1 text-sm text-muted">Select one or more seasons.</p>
          </div>
          <ChipGroup framed={false} aria-label="Offering seasons">
            {COURSE_OFFERING_SEASONS.map((season) => (
              <FilterChip
                key={season}
                selected={form.offeringSeasons.includes(season)}
                aria-pressed={form.offeringSeasons.includes(season)}
                onClick={() => toggleSeason(season)}
              >
                {COURSE_OFFERING_SEASON_LABELS[season]}
              </FilterChip>
            ))}
          </ChipGroup>
          {fieldErrors.offeringSeasons ? (
            <p className="text-sm text-error">{fieldErrors.offeringSeasons}</p>
          ) : null}
        </section>

        <section className="space-y-3" aria-labelledby="prerequisites-heading">
          <div>
            <h3 id="prerequisites-heading" className="text-base font-medium text-ink">
              Prerequisites
            </h3>
            <p className="mt-1 text-sm text-muted">
              Add existing catalogue courses; courses with no prerequisites need no entries.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="sm:min-w-0 sm:flex-1">
              <DropDown
                label="Course prerequisite"
                value={prerequisiteToAdd}
                placeholder="Select a course"
                options={availablePrerequisites.map((item) => ({
                  label: `${item.code} · ${item.title}`,
                  value: item.code,
                }))}
                onChange={(event) => setPrerequisiteToAdd(event.target.value)}
              />
            </div>
            <SecondaryButton
              size="sm"
              disabled={!prerequisiteToAdd}
              onClick={() => {
                if (!prerequisiteToAdd) return;
                setFormField("prerequisites", [
                  ...form.prerequisites,
                  prerequisiteToAdd,
                ]);
                setPrerequisiteToAdd("");
              }}
            >
              Add prerequisite
            </SecondaryButton>
          </div>
          {form.prerequisites.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Selected prerequisites">
              {form.prerequisites.map((code) => (
                <li
                  key={code}
                  className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-hairline bg-surface-soft py-1 pl-3 pr-1 text-sm text-ink"
                >
                  <span>{code}</span>
                  <IconButton
                    size="sm"
                    tone="danger"
                    label={`Remove prerequisite ${code}`}
                    onClick={() =>
                      setFormField(
                        "prerequisites",
                        form.prerequisites.filter((item) => item !== code)
                      )
                    }
                  >
                    <CloseIcon className="h-3 w-3" />
                  </IconButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No prerequisites selected.</p>
          )}
          {fieldErrors.prerequisites ? (
            <p className="text-sm text-error">{fieldErrors.prerequisites}</p>
          ) : null}
        </section>

        <footer className="flex flex-col-reverse gap-2 border-t border-hairline pt-4 sm:flex-row sm:justify-end">
          <SecondaryButton
            size="sm"
            onClick={closeDialog}
            disabled={isSubmitting}
          >
            Cancel
          </SecondaryButton>
          <CreateSomethingButton
            type="submit"
            label={mode === "edit" ? "Save changes" : "Create course"}
            isLoading={isSubmitting}
          />
        </footer>
      </form>
    </dialog>
  );
}
