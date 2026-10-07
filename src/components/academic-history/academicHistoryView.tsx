"use client";

import { useEffect, useMemo, useState } from "react";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton from "@/components/ui/secondaryButton";
import {
  DEMO_ADVISOR_EMAIL,
  DEMO_STUDENT_EMAIL,
  getMockAcademicHistory,
  MOCK_PREFERENCES,
} from "@/data/mockAcademicHistory";
import type {
  AcademicHistoryResponse,
  CourseHistorySection,
  EnrichedCourse,
  PreferencesResponse,
  RankedPreference,
} from "@/types/academicHistory.types";

const ALLOW_DEMO_FALLBACK = process.env.NODE_ENV === "development";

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

function formatPreference(preference: RankedPreference): string {
  switch (preference.kind) {
    case "preferDay":
    case "avoidDay":
    case "dayOff":
      return preference.value;
    case "preferTimeRange":
    case "avoidTimeRange":
      return `${preference.value.startTime}–${preference.value.endTime}`;
    case "preferGroup":
      return `${preference.value.courseCode ?? "Any course"}, group ${preference.value.groupNumber}`;
  }
}

const PREFERENCE_LABELS: Record<RankedPreference["kind"], string> = {
  preferDay: "Preferred day",
  avoidDay: "Avoided day",
  preferTimeRange: "Preferred time range",
  avoidTimeRange: "Avoided time range",
  preferGroup: "Preferred group",
  dayOff: "Desired day off",
};

export function ReadOnlyPreferences({
  preferences,
}: {
  preferences: PreferencesResponse;
}) {
  return (
    <section aria-labelledby="preferences-heading" className="space-y-3">
      <SectionHeading
        id="preferences-heading"
        title="Scheduling preferences"
        description="Latest student requests, considered when academic rules allow."
      />
      <div className="rounded-md border border-hairline bg-canvas p-6">
        {preferences.ranked.length === 0 ? (
          <p className="text-sm text-muted">No scheduling preferences submitted.</p>
        ) : (
          <ol className="divide-y divide-hairline">
            {[...preferences.ranked]
              .sort((a, b) => a.priority - b.priority)
              .map((preference) => (
                <li
                  key={`${preference.kind}-${preference.priority}`}
                  className="flex gap-4 py-3 first:pt-0 last:pb-0"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline text-sm font-medium text-ink">
                    {preference.priority}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {PREFERENCE_LABELS[preference.kind]}
                    </p>
                    <p className="mt-1 text-sm text-body">{formatPreference(preference)}</p>
                  </div>
                </li>
              ))}
          </ol>
        )}
        {preferences.note ? (
          <div className="mt-4 border-t border-hairline pt-4">
            <p className="text-sm font-medium text-ink">Student note</p>
            <p className="mt-1 text-sm text-body">{preferences.note}</p>
          </div>
        ) : null}
        <p className="mt-4 text-sm text-muted">
          {preferences.updatedAt
            ? `Last updated ${new Date(preferences.updatedAt).toLocaleString()}`
            : "Not submitted yet"}
        </p>
      </div>
    </section>
  );
}

export default function AcademicHistoryView({
  studentId,
  staffView = false,
}: {
  studentId: string;
  staffView?: boolean;
}) {
  const [activeSection, setActiveSection] =
    useState<CourseHistorySection>("current");
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<AcademicHistoryResponse | null>(
    ALLOW_DEMO_FALLBACK
      ? getMockAcademicHistory("current", 1)
      : null
  );
  const [preferences, setPreferences] = useState<PreferencesResponse | null>(
    ALLOW_DEMO_FALLBACK ? MOCK_PREFERENCES : null
  );
  const [usingFallback, setUsingFallback] = useState(false);
  const [loadError, setLoadError] = useState("");
  const demoHeaders = useMemo(
    () =>
      process.env.NODE_ENV === "development"
        ? {
            "x-demo-user-email": staffView
              ? DEMO_ADVISOR_EMAIL
              : DEMO_STUDENT_EMAIL,
          }
        : undefined,
    [staffView]
  );

  useEffect(() => {
    let cancelled = false;
    const historyUrl =
      `/api/students/${encodeURIComponent(studentId)}/academic-history` +
      `?section=${activeSection}&page=${page}&pageSize=10`;
    Promise.all([
      fetch(historyUrl, { headers: demoHeaders }).then((response) =>
        response.ok ? response.json() : Promise.reject()
      ),
      staffView
        ? fetch(`/api/students/${encodeURIComponent(studentId)}/preferences`, {
            headers: demoHeaders,
          }).then((response) =>
            response.ok ? response.json() : Promise.reject()
          )
        : Promise.resolve(null),
    ])
      .then(([historyResult, preferenceResult]) => {
        if (cancelled) return;
        if (historyResult?.data) {
          setHistory(historyResult.data);
          if (historyResult.data.pagination.page !== page) {
            setPage(historyResult.data.pagination.page);
          }
        }
        if (preferenceResult?.data) setPreferences(preferenceResult.data);
        setUsingFallback(false);
      })
      .catch(() => {
        if (cancelled) return;
        if (ALLOW_DEMO_FALLBACK) {
          setHistory(getMockAcademicHistory(activeSection, page));
          setUsingFallback(true);
        } else {
          setLoadError("Academic records could not be loaded.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeSection, demoHeaders, page, staffView, studentId]);

  const kicker = staffView ? "Advising student" : "My academics";

  if (!history) {
    return (
      <PageShell>
        <PageHeader kicker={kicker} title="Academic history" />
        <section className="py-section">
          <Alert tone={loadError ? "error" : "neutral"}>
            {loadError || "Loading academic records…"}
          </Alert>
        </section>
      </PageShell>
    );
  }

  return (
    <PageShell>
        <PageHeader
          kicker={kicker}
          title="Academic history"
          description={`${history.student.fullName} · ${history.student.studentId}`}
        />

        {usingFallback ? (
          <div className="pt-section">
            <Alert tone="info">Showing demonstration data while live records are unavailable.</Alert>
          </div>
        ) : null}

        <section aria-label="Academic summary" className="py-section">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-hairline bg-hairline md:grid-cols-5">
            {[
              ["Advisor", history.student.advisor?.fullName ?? "Not assigned"],
              ["Major", history.student.major],
              ["GPA", history.student.gpa.toFixed(2)],
              ["Completed hours", String(history.student.completedHours)],
              ["Current semester", String(history.student.currentSemester)],
            ].map(([label, value]) => (
              <div key={label} className="bg-canvas p-4">
                <p className="text-sm text-muted">{label}</p>
                <p className="mt-2 text-base font-medium text-ink">{value}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="space-y-section">
          <section aria-label="Course history sections" className="space-y-4">
            <ChipGroup role="tablist" aria-label="Course history sections">
              {(
                [
                  ["current", "Current"],
                  ["completed", "Completed"],
                  ["remaining", "Remaining"],
                ] as const
              ).map(([section, label]) => (
                <FilterChip
                  key={section}
                  role="tab"
                  selected={activeSection === section}
                  aria-selected={activeSection === section}
                  onClick={() => {
                    setActiveSection(section);
                    setPage(1);
                    setLoadError("");
                  }}
                >
                  {label} ({history.counts[section]})
                </FilterChip>
              ))}
            </ChipGroup>

            {activeSection === "current" ? (
              <div className="space-y-3">
                <SectionHeading
                  title="Current courses"
                  count={history.counts.current}
                  description="Courses registered in the current term."
                />
                {history.current.length === 0 ? (
                  <EmptyState>No current courses are recorded.</EmptyState>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {history.current.map((course) => (
                      <CourseCard key={course.code} course={course} />
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {activeSection === "completed" ? (
              <div className="space-y-3">
                <SectionHeading
                  title="Completed courses"
                  count={history.counts.completed}
                  description="Passed and attempted courses across attended years."
                />
                {history.completed.length === 0 ? (
                  <EmptyState>No completed courses are recorded.</EmptyState>
                ) : (
                  <div className="overflow-x-auto rounded-md border border-hairline">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead className="bg-surface-soft text-muted">
                        <tr>
                          {["Course", "Title", "Year", "Season", "Grade", "Hours"].map(
                            (heading) => (
                              <th key={heading} className="px-4 py-3 font-medium">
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
                            <td className="px-4 py-3 text-body">{course.season}</td>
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
                )}
              </div>
            ) : null}

            {activeSection === "remaining" ? (
              <div className="space-y-3">
                <SectionHeading
                  title="Remaining courses"
                  count={history.counts.remaining}
                  description="Outstanding catalogue requirements and when they are offered."
                />
                {history.remaining.length === 0 ? (
                  <EmptyState>No remaining courses are recorded.</EmptyState>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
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
                            {course.creditHours ?? "—"} hours
                          </span>
                        </div>
                        <dl className="mt-4 grid gap-3 border-t border-hairline pt-4 sm:grid-cols-2">
                          <div>
                            <dt className="text-sm font-medium text-ink">
                              Prerequisites
                            </dt>
                            <dd className="mt-1 text-sm text-body">
                              {course.prerequisites.join(", ") || "None"}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-sm font-medium text-ink">
                              Offering seasons
                            </dt>
                            <dd className="mt-1 text-sm text-body">
                              {course.offeringSeasons.join(", ") ||
                                "Not scheduled"}
                            </dd>
                          </div>
                        </dl>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            {history.pagination.totalPages > 1 ? (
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
          </section>

          {staffView ? (
            <section className="space-y-3">
              <SectionHeading title="Mandatory candidates" count={history.mandatoryCandidates.length} description="Failed and unattended courses that must be considered first." />
              {history.mandatoryCandidates.length === 0 ? (
                <EmptyState>No failed or unattended mandatory candidates remain.</EmptyState>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                {history.mandatoryCandidates.map((course) => (
                  <article key={course.code} className="rounded-md border border-hairline bg-surface-soft p-4">
                    <p className="text-sm font-medium text-ink">{course.code} · {course.title}</p>
                    <p className="mt-2 text-sm text-body">
                      Reason: {course.reasons.map((reason) => reason === "failed" ? "Failed" : "Unattended").join(" and ")}
                    </p>
                    <p className="mt-1 text-sm text-muted">{course.creditHours ?? "—"} credit hours</p>
                  </article>
                ))}
                </div>
              )}
            </section>
          ) : null}

          {staffView && preferences ? (
            <ReadOnlyPreferences preferences={preferences} />
          ) : null}
        </div>
    </PageShell>
  );
}
