"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import type { KeyboardEvent } from "react";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import type {
  AcademicHistoryResponse,
  CourseHistorySection,
  EnrichedCourse,
} from "@/types/academicHistory.types";
import { formatCourseOfferingSeason } from "@/constants";
import { formatSeason } from "@/utils/format.utils";
import StaffPreferencesPanel from "./staffPreferencesPanel";
import { GpaScale, GradeBadge, SemesterProgress, Stat, initials } from "./academicVisuals";

const INCOMPLETE_RECORD_ERROR = "Student academic record is incomplete";
const NOT_ADVISING_STUDENT_ERROR = "Advising student not found";

/** Message for client errors that retrying cannot fix, or null when a retry may succeed. */
function unavailableMessage(status: number, error: unknown): string | null {
  if (status === 404 && error === NOT_ADVISING_STUDENT_ERROR) {
    return "Academic history is only available for advising students.";
  }
  if (status === 400 || status === 404) return "This academic history link is not valid.";
  if (status === 403 && typeof error === "string" && error) return error;
  if (status === 401 || status === 403) return "You do not have access to these academic records.";
  return null;
}

const SECTIONS = [
  ["current", "Current"],
  ["completed", "Completed"],
  ["remaining", "Remaining"],
] as const satisfies readonly (readonly [CourseHistorySection, string])[];

const PANEL_ID = "course-history-panel";
const tabId = (section: CourseHistorySection) => `course-history-tab-${section}`;
const requestKey = (section: CourseHistorySection, page: number) => `${section}:${page}`;

type Column<T> = { heading: string; cell: (row: T) => React.ReactNode; strong?: boolean; numeric?: boolean };

/** One bordered table, used for current, completed and remaining courses alike. */
function CourseTable<T>({ label, columns, rows, rowKey }: { label: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T, index: number) => string }) {
  // Scroll only when the columns genuinely need the room (about 110px each).
  const minWidth = `${Math.max(320, columns.length * 110)}px`;
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
    >
      <table className="w-full border-collapse text-left text-sm" style={{ minWidth }}>
        <caption className="sr-only">{label}</caption>
        <thead className="border-b border-hairline bg-surface-hover text-caption font-semibold text-muted">
          <tr>
            {columns.map((column) => <th key={column.heading} scope="col" className="px-4 py-3">{column.heading}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline">
          {rows.map((row, index) => (
            <tr key={rowKey(row, index)} className="transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover">
              {columns.map((column) => (
                <td key={column.heading} className={`px-4 py-3.5 ${column.heading === "Course" ? "whitespace-nowrap" : ""} ${column.strong ? "font-semibold text-ink" : "text-body"} ${column.numeric ? "tabular-nums" : ""}`}>
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CURRENT_COLUMNS: Column<EnrichedCourse>[] = [
  { heading: "Course", cell: (course) => course.code, strong: true },
  { heading: "Title", cell: (course) => course.title },
  { heading: "Credit hours", cell: (course) => course.creditHours ?? "—", numeric: true },
];

const REMAINING_COLUMNS: Column<AcademicHistoryResponse["remaining"][number]>[] = [
  { heading: "Course", cell: (course) => course.code, strong: true },
  { heading: "Title", cell: (course) => course.title },
  { heading: "Prerequisites", cell: (course) => course.prerequisites.join(", ") || "None" },
  { heading: "Offered in", cell: (course) => course.offeringSeasons.map(formatCourseOfferingSeason).join(", ") || "Not set" },
  { heading: "Credit hours", cell: (course) => course.creditHours ?? "—", numeric: true },
];

const COMPLETED_COLUMNS: Column<AcademicHistoryResponse["completed"][number]>[] = [
  { heading: "Course", cell: (course) => course.code, strong: true },
  { heading: "Title", cell: (course) => course.title },
  { heading: "Year", cell: (course) => course.academicYear, numeric: true },
  { heading: "Season", cell: (course) => formatSeason(course.season) },
  { heading: "Grade", cell: (course) => <GradeBadge grade={course.grade} /> },
  { heading: "Credit hours", cell: (course) => course.creditHours ?? "—", numeric: true },
];

function RetryAlert({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert tone="error">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p>{message}</p>
        <SecondaryButton size="sm" onClick={onRetry}>
          Retry
        </SecondaryButton>
      </div>
    </Alert>
  );
}

export default function AcademicHistoryView({
  studentId,
  staffView = false,
  backHref,
}: {
  studentId: string;
  staffView?: boolean;
  backHref?: string;
}) {
  const [activeSection, setActiveSection] =
    useState<CourseHistorySection>("current");
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<AcademicHistoryResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [recordIncomplete, setRecordIncomplete] = useState(false);
  const [unavailable, setUnavailable] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const historyUrl =
      `/api/students/${encodeURIComponent(studentId)}/academic-history` +
      `?section=${activeSection}&page=${page}&pageSize=10`;
    fetch(historyUrl)
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (response.ok) return result;
        if (response.status === 404 && result?.error === INCOMPLETE_RECORD_ERROR) {
          return { recordIncomplete: true };
        }
        const unavailable = unavailableMessage(response.status, result?.error);
        if (unavailable) return { unavailable };
        throw new Error();
      })
      .then((result) => {
        if (cancelled) return;
        if (result?.recordIncomplete) {
          setRecordIncomplete(true);
          setLoadError("");
          return;
        }
        if (result?.unavailable) {
          setUnavailable(result.unavailable);
          setLoadError("");
          return;
        }
        const data: AcademicHistoryResponse | undefined = result?.data;
        if (!data) throw new Error();
        setHistory(data);
        setLoadedKey(requestKey(activeSection, data.pagination.page));
        setLoadError("");
        setRecordIncomplete(false);
        setUnavailable("");
        if (data.pagination.page !== page) setPage(data.pagination.page);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError("Academic records could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [activeSection, page, reloadKey, studentId]);

  const retry = () => {
    setLoadError("");
    setReloadKey((current) => current + 1);
  };

  const selectSection = (section: CourseHistorySection) => {
    if (section === activeSection) return;
    setActiveSection(section);
    setPage(1);
    setLoadError("");
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = SECTIONS.findIndex(([section]) => section === activeSection);
    const last = SECTIONS.length - 1;
    const nextIndex =
      event.key === "ArrowRight"
        ? (index + 1) % SECTIONS.length
        : event.key === "ArrowLeft"
          ? (index - 1 + SECTIONS.length) % SECTIONS.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = SECTIONS[nextIndex][0];
    selectSection(next);
    document.getElementById(tabId(next))?.focus();
  };

  const kicker = staffView ? "Advising student" : "My academics";
  const backAction = backHref && (
    <Link href={backHref} className={secondaryButtonClasses({ size: "sm" })}>
      Back to student
    </Link>
  );

  if (!history || recordIncomplete || unavailable) {
    return (
      <PageShell>
        <PageHeader kicker={kicker} title="Academic history" description="Completed, current and remaining courses." actions={backAction} />
        <section className="py-section">
          {unavailable ? (
            <Alert tone="info">{unavailable}</Alert>
          ) : recordIncomplete ? (
            <Alert tone="error">
              {staffView
                ? "This student's academic record is incomplete."
                : "Your academic record is incomplete. Contact university administration."}
            </Alert>
          ) : loadError ? (
            <RetryAlert message={loadError} onRetry={retry} />
          ) : (
            <Alert>Loading academic records…</Alert>
          )}
        </section>
      </PageShell>
    );
  }

  const sectionReady = !loadError && loadedKey === requestKey(activeSection, page);


  return (
    <PageShell>
      <PageHeader
        kicker={kicker}
        title="Academic history"
        actions={backAction}
        description={`${history.student.fullName} · ${history.student.studentId}`}
      />

      <div className="space-y-section py-section">
        <section aria-label="Academic summary" className="overflow-hidden rounded-xl border border-hairline bg-canvas shadow-[var(--shadow-card)]">
          <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="space-y-4 bg-gradient-to-br from-primary-container/70 via-primary-container/30 to-canvas p-6 md:p-8">
              <p className="text-caption font-medium uppercase tracking-[0.06em] text-on-primary-container">Cumulative GPA</p>
              <p className="font-[family-name:var(--font-display)] text-[56px] font-semibold leading-none tabular-nums text-on-primary-container">
                {history.student.gpa.toFixed(2)}
              </p>
              <GpaScale gpa={history.student.gpa} />
              <p className="text-caption text-muted">
                {history.student.gpaBasis.source === "grades"
                  ? `Calculated from ${history.student.gpaBasis.courses} graded courses (${history.student.gpaBasis.hours} credit hours).`
                  : "As recorded by the university."}
              </p>
            </div>
            <div className="grid grid-cols-2 content-center gap-x-6 gap-y-6 border-t border-hairline p-6 md:gap-x-8 md:p-8 lg:border-l lg:border-t-0">
              <Stat label="Completed credit hours" value={history.student.completedHours} />
              <Stat label="Current semester" value={<>{history.student.currentSemester}<span className="text-base font-normal text-muted"> of 10</span></>}>
                <SemesterProgress current={history.student.currentSemester} />
              </Stat>
              <Stat label="Major" value={history.student.major} />
              <div className="col-span-2 min-w-0 space-y-2 sm:col-span-1">
                <p className="text-caption text-muted">Advisor</p>
                {history.student.advisor ? (
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary">
                      {initials(history.student.advisor.fullName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-base font-medium text-ink">{history.student.advisor.fullName}</p>
                      <p className="truncate text-sm text-muted">{history.student.advisor.email}</p>
                    </div>
                  </div>
                ) : <p className="text-base font-medium text-muted">Not assigned yet</p>}
              </div>
            </div>
          </div>
        </section>

        <section aria-label="Course history sections" className="space-y-5">
          <ChipGroup role="tablist" aria-label="Course history sections" className="flex w-full !flex-nowrap sm:inline-flex sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none [&>*]:!gap-1 [&>*]:!px-2 sm:[&>*]:!px-3.5 sm:[&>*]:!gap-2">
            {SECTIONS.map(([section, label]) => (
              <FilterChip
                key={section}
                id={tabId(section)}
                role="tab"
                selected={activeSection === section}
                aria-selected={activeSection === section}
                aria-controls={PANEL_ID}
                tabIndex={activeSection === section ? 0 : -1}
                onKeyDown={handleTabKeyDown}
                onClick={() => selectSection(section)}
              >
                <span>{label}</span>
                <span className="tabular-nums text-muted">({history.counts[section]})</span>
              </FilterChip>
            ))}
          </ChipGroup>

          <div
            id={PANEL_ID}
            role="tabpanel"
            aria-labelledby={tabId(activeSection)}
            className="space-y-4"
          >
            {activeSection === "current" ? (
              <SectionHeading
                title="Current courses"
                count={history.counts.current}
                actions={sectionReady && history.pagination.totalPages === 1 && history.current.length ? (
                  <span className="rounded-full bg-primary-container px-3 py-1 text-sm font-medium text-on-primary-container">
                    {history.current.reduce((total, course) => total + (course.creditHours ?? 0), 0)} credit hours this term
                  </span>
                ) : null}
              />
            ) : activeSection === "completed" ? (
              <SectionHeading
                title="Completed courses"
                count={history.counts.completed}
              />
            ) : (
              <SectionHeading
                title="Remaining courses"
                count={history.counts.remaining}
              />
            )}

            {loadError ? (
              <RetryAlert message={loadError} onRetry={retry} />
            ) : !sectionReady ? (
              <Alert>Loading courses…</Alert>
            ) : null}

            {sectionReady && activeSection === "current" ? (
              history.current.length === 0 ? (
                <EmptyState>No current courses are recorded.</EmptyState>
              ) : (
                <CourseTable label="Current courses" columns={CURRENT_COLUMNS} rows={history.current} rowKey={(course) => course.code} />
              )
            ) : null}

            {sectionReady && activeSection === "completed" ? (
              history.completed.length === 0 ? (
                <EmptyState>No completed courses are recorded.</EmptyState>
              ) : (
                <CourseTable label="Completed courses" columns={COMPLETED_COLUMNS} rows={history.completed} rowKey={(course, index) => `${course.code}-${course.academicYear}-${course.season}-${index}`} />
              )
            ) : null}

            {sectionReady && activeSection === "remaining" ? (
              history.remaining.length === 0 ? (
                <EmptyState>No remaining courses are recorded.</EmptyState>
              ) : (
                <CourseTable label="Remaining courses" columns={REMAINING_COLUMNS} rows={history.remaining} rowKey={(course) => course.code} />
              )
            ) : null}

            {sectionReady && history.pagination.totalPages > 1 ? (
              <nav
                aria-label={`${activeSection} course pages`}
                className="flex items-center justify-between gap-4 rounded-lg border border-hairline bg-canvas px-4 py-3 shadow-[var(--shadow-card)]"
              >
                <SecondaryButton
                  size="sm"
                  disabled={history.pagination.page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </SecondaryButton>
                <p className="text-sm font-medium text-muted tabular-nums">
                  Page {history.pagination.page} of{" "}
                  {history.pagination.totalPages}
                </p>
                <SecondaryButton
                  size="sm"
                  disabled={
                    history.pagination.page >= history.pagination.totalPages
                  }
                  onClick={() =>
                    setPage((current) =>
                      Math.min(history.pagination.totalPages, current + 1)
                    )
                  }
                >
                  Next
                </SecondaryButton>
              </nav>
            ) : null}
          </div>
        </section>

        {staffView ? (
          <section aria-labelledby="mandatory-heading" className="space-y-4">
            <SectionHeading
              id="mandatory-heading"
              title="Mandatory candidates"
              count={history.mandatoryCandidates.length}
              description="Failed and unattended courses that must be considered first."
            />
            {history.mandatoryCandidates.length === 0 ? (
              <EmptyState>No failed or unattended mandatory candidates remain.</EmptyState>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {history.mandatoryCandidates.map((course) => (
                  <article key={course.code} className="rounded-lg border border-hairline bg-canvas p-4 shadow-[var(--shadow-card)]">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">
                        {course.code} · {course.title}
                      </p>
                      <span className="shrink-0 rounded-full border border-hairline bg-surface-soft px-2.5 py-0.5 text-caption font-medium tabular-nums text-muted">
                        {course.creditHours ?? "—"} credit hours
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className="text-caption font-medium text-muted">Reason:</span>
                      {course.reasons.map((reason) => (
                        <StatusBadge
                          key={reason}
                          tone={reason === "failed" ? "error" : "info"}
                          dot
                        >
                          {reason === "failed" ? "Failed" : "Unattended"}
                        </StatusBadge>
                      ))}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : null}

        {staffView ? (
          <section aria-labelledby="preferences-heading" className="space-y-4">
            <SectionHeading
              id="preferences-heading"
              title="Scheduling preferences"
              description="Latest student requests, considered when academic rules allow."
            />
            <StaffPreferencesPanel studentId={studentId} />
          </section>
        ) : null}
      </div>
    </PageShell>
  );
}
