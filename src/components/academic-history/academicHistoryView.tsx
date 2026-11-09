"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { KeyboardEvent } from "react";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import type {
  AcademicHistoryResponse,
  CourseHistorySection,
  EnrichedCourse,
} from "@/types/academicHistory.types";
import { formatCourseOfferingSeason } from "@/constants";
import { formatSeason } from "@/utils/format.utils";
import StaffPreferencesPanel from "./staffPreferencesPanel";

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

function CourseCard({ course }: { course: EnrichedCourse }) {
  return (
    <article className="rounded-md border border-hairline bg-canvas p-4">
      <p className="text-sm font-medium text-ink">{course.code}</p>
      <p className="mt-1 text-sm text-body">{course.title}</p>
      <p className="mt-2 text-sm text-muted">
        {course.creditHours ?? "—"} credit hours
      </p>
    </article>
  );
}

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
  const backAction = backHref && <Link href={backHref} className={secondaryButtonClasses({ size: "sm" })}>Back to student</Link>;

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
        <section aria-label="Academic summary">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-hairline bg-hairline md:grid-cols-5 [&>*:last-child]:col-span-2 md:[&>*:last-child]:col-span-1">
            {[
              ["Advisor", history.student.advisor?.fullName ?? "Not assigned"],
              ["Major", history.student.major],
              ["GPA", history.student.gpa.toFixed(2)],
              ["Completed credit hours", String(history.student.completedHours)],
              ["Current semester", String(history.student.currentSemester)],
            ].map(([label, value]) => (
              <div key={label} className="bg-canvas p-4">
                <p className="text-sm text-muted">{label}</p>
                <p className="mt-2 text-base font-medium text-ink">{value}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Course history sections" className="space-y-4">
          <ChipGroup role="tablist" aria-label="Course history sections">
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
                {label} ({history.counts[section]})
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
                description="Courses registered in the current term."
              />
            ) : activeSection === "completed" ? (
              <SectionHeading
                title="Completed courses"
                count={history.counts.completed}
                description="Passed and attempted courses across attended years."
              />
            ) : (
              <SectionHeading
                title="Remaining courses"
                count={history.counts.remaining}
                description="Outstanding catalogue requirements and when they are offered."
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
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {history.current.map((course) => (
                    <CourseCard key={course.code} course={course} />
                  ))}
                </div>
              )
            ) : null}

            {sectionReady && activeSection === "completed" ? (
              history.completed.length === 0 ? (
                <EmptyState>No completed courses are recorded.</EmptyState>
              ) : (
                <div role="region" aria-label="Completed course results" tabIndex={0} className="overflow-x-auto rounded-md border border-hairline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead className="bg-surface-soft text-muted">
                      <tr>
                        {["Course", "Title", "Year", "Season", "Grade", "Credit hours"].map(
                          (heading) => (
                            <th key={heading} scope="col" className="px-4 py-3 font-medium">
                              {heading}
                            </th>
                          )
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {history.completed.map((course, index) => (
                        <tr
                          key={`${course.code}-${course.academicYear}-${course.season}-${index}`}
                        >
                          <td className="px-4 py-3 font-medium text-ink">
                            {course.code}
                          </td>
                          <td className="px-4 py-3 text-body">{course.title}</td>
                          <td className="px-4 py-3 text-body">
                            {course.academicYear}
                          </td>
                          <td className="px-4 py-3 text-body">
                            {formatSeason(course.season)}
                          </td>
                          <td className="px-4 py-3 font-medium text-ink">
                            {course.grade}
                          </td>
                          <td className="px-4 py-3 text-body">
                            {course.creditHours ?? "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : null}

            {sectionReady && activeSection === "remaining" ? (
              history.remaining.length === 0 ? (
                <EmptyState>No remaining courses are recorded.</EmptyState>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {history.remaining.map((course) => (
                    <article
                      key={course.code}
                      className="rounded-md border border-hairline bg-canvas p-4"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-ink">
                            {course.code}
                          </p>
                          <p className="mt-1 text-sm text-body">{course.title}</p>
                        </div>
                        <span className="shrink-0 text-sm text-muted">
                          {course.creditHours ?? "—"} credit hours
                        </span>
                      </div>
                      <dl className="mt-4 grid gap-4 border-t border-hairline pt-4 sm:grid-cols-2">
                        <div>
                          <dt className="text-caption text-muted">Prerequisites</dt>
                          <dd className="mt-1 text-sm font-medium text-ink">
                            {course.prerequisites.join(", ") || "None"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-caption text-muted">Offering seasons</dt>
                          <dd className="mt-1 text-sm font-medium text-ink">
                            {course.offeringSeasons.map(formatCourseOfferingSeason).join(", ") ||
                              "Offering season not set"}
                          </dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                </div>
              )
            ) : null}

            {sectionReady && history.pagination.totalPages > 1 ? (
              <nav
                aria-label={`${activeSection} course pages`}
                className="flex items-center justify-between border-t border-hairline pt-4"
              >
                <SecondaryButton
                  disabled={history.pagination.page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </SecondaryButton>
                <p className="text-sm text-muted">
                  Page {history.pagination.page} of{" "}
                  {history.pagination.totalPages}
                </p>
                <SecondaryButton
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
                  <article key={course.code} className="rounded-md border border-hairline bg-canvas p-4">
                    <p className="text-sm font-medium text-ink">{course.code} · {course.title}</p>
                    <p className="mt-2 text-sm text-body">
                      Reason: {course.reasons.map((reason) => (reason === "failed" ? "failed" : "unattended")).join(" and ")}
                    </p>
                    <p className="mt-1 text-sm text-muted">{course.creditHours ?? "—"} credit hours</p>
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
