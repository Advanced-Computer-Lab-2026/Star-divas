"use client";

import { useEffect, useMemo, useState } from "react";
import DropDown from "@/components/ui/dropDown";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import {
  DEMO_ADVISOR_EMAIL,
  DEMO_STUDENT_EMAIL,
  MOCK_ACADEMIC_HISTORY,
  MOCK_PREFERENCES,
  MOCK_TRANSCRIPTS,
} from "@/data/mockAcademicHistory";
import type {
  AcademicHistoryResponse,
  EnrichedCourse,
  PreferencesResponse,
  RankedPreference,
  TranscriptResponse,
} from "@/types/academicHistory.types";

const SEASONS = [
  ["Winter", "Winter"],
  ["Spring", "Spring"],
  ["Summer", "Summer"],
  ["firstMakeup", "First makeup"],
  ["secondMakeup", "Second makeup"],
] as const;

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

function EmptyMessage({ children }: { children: string }) {
  return (
    <p className="rounded-md border border-hairline bg-surface-soft p-4 text-sm text-muted">
      {children}
    </p>
  );
}

function SectionHeading({
  title,
  count,
  description,
}: {
  title: string;
  count: number;
  description: string;
}) {
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <h2 className="text-2xl font-normal text-ink">{title}</h2>
        <span className="text-sm font-medium text-muted">{count}</span>
      </div>
      <p className="mt-1 text-sm text-body">{description}</p>
    </div>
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
      <div>
        <h2 id="preferences-heading" className="text-2xl font-normal text-ink">
          Scheduling preferences
        </h2>
        <p className="mt-1 text-sm text-body">
          Latest student requests, considered when academic rules allow.
        </p>
      </div>
      <div className="rounded-md border border-hairline bg-canvas p-4 sm:p-6">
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
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-hairline text-sm font-medium text-ink">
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
  const [history, setHistory] = useState<AcademicHistoryResponse | null>(
    ALLOW_DEMO_FALLBACK ? MOCK_ACADEMIC_HISTORY : null
  );
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(
    ALLOW_DEMO_FALLBACK ? MOCK_TRANSCRIPTS["2025/2026"] : null
  );
  const [preferences, setPreferences] = useState<PreferencesResponse | null>(
    ALLOW_DEMO_FALLBACK ? MOCK_PREFERENCES : null
  );
  const [selectedYear, setSelectedYear] = useState("2025/2026");
  const [usingFallback, setUsingFallback] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [transcriptError, setTranscriptError] = useState("");
  const [pdfMessage, setPdfMessage] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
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
    Promise.all([
      fetch(`/api/students/${encodeURIComponent(studentId)}/academic-history`, {
        headers: demoHeaders,
      }).then((response) =>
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
        if (historyResult?.data) setHistory(historyResult.data);
        if (preferenceResult?.data) setPreferences(preferenceResult.data);
        setUsingFallback(false);
      })
      .catch(() => {
        if (cancelled) return;
        if (ALLOW_DEMO_FALLBACK) {
          setUsingFallback(true);
        } else {
          setLoadError("Academic records could not be loaded.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [demoHeaders, staffView, studentId]);

  const attendedYears = useMemo(
    () =>
      [...new Set((history?.completed ?? []).map((course) => course.academicYear))].sort((a, b) =>
        b.localeCompare(a)
      ),
    [history]
  );

  const effectiveYear = attendedYears.includes(selectedYear)
    ? selectedYear
    : (attendedYears[0] ?? selectedYear);

  useEffect(() => {
    let cancelled = false;
    fetch(
      `/api/students/${encodeURIComponent(studentId)}/transcript?academicYear=${encodeURIComponent(effectiveYear)}`,
      { headers: demoHeaders }
    )
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((result) => {
        if (!cancelled && result?.data) {
          setTranscript(result.data);
          setTranscriptError("");
        }
      })
      .catch(() => {
        if (cancelled) return;
        if (ALLOW_DEMO_FALLBACK && MOCK_TRANSCRIPTS[effectiveYear]) {
          setTranscript(MOCK_TRANSCRIPTS[effectiveYear]);
        } else {
          setTranscriptError("Transcript results could not be loaded.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [demoHeaders, effectiveYear, studentId]);

  const downloadPdf = async () => {
    setIsDownloading(true);
    setPdfMessage("");
    try {
      const response = await fetch(
        `/api/students/${encodeURIComponent(studentId)}/transcript/pdf?academicYear=${encodeURIComponent(effectiveYear)}`,
        { headers: demoHeaders }
      );
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `transcript-${studentId}-${effectiveYear.replace("/", "-")}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setPdfMessage("PDF download requires a live academic database session.");
    } finally {
      setIsDownloading(false);
    }
  };

  if (!history) {
    return (
      <main className="min-h-screen bg-canvas px-4 py-section text-ink sm:px-6">
        <div className="mx-auto max-w-[1280px] rounded-md border border-hairline bg-surface-soft p-6">
          <h1 className="text-2xl font-normal text-ink">Academic history</h1>
          <p
            role={loadError ? "alert" : "status"}
            className={`mt-2 text-sm ${loadError ? "text-error" : "text-muted"}`}
          >
            {loadError || "Loading academic records…"}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-canvas px-4 py-section text-ink sm:px-6">
      <div className="mx-auto max-w-[1280px]">
        <header className="border-b border-hairline pb-6">
          <p className="text-sm font-medium text-muted">
            {staffView ? "Advising student" : "My academics"}
          </p>
          <h1 className="mt-2 text-display-md font-normal text-ink">
            Academic history
          </h1>
          <p className="mt-2 text-sm text-body">
            {history.student.fullName} · {history.student.studentId}
          </p>
          {usingFallback ? (
            <p role="status" className="mt-3 text-sm text-info">
              Showing demonstration data while live records are unavailable.
            </p>
          ) : null}
        </header>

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
          <section className="space-y-3">
            <SectionHeading title="Current courses" count={history.current.length} description="Courses registered in the current term." />
            {history.current.length === 0 ? (
              <EmptyMessage>No current courses are recorded.</EmptyMessage>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {history.current.map((course) => <CourseCard key={course.code} course={course} />)}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <SectionHeading title="Completed courses" count={history.completed.length} description="Passed and attempted courses across attended years." />
            {history.completed.length === 0 ? (
              <EmptyMessage>No completed courses are recorded.</EmptyMessage>
            ) : (
              <div className="overflow-x-auto rounded-md border border-hairline">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead className="bg-surface-soft text-muted">
                  <tr>
                    {["Course", "Title", "Year", "Season", "Grade", "Hours"].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-medium">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {history.completed.map((course) => (
                    <tr key={`${course.code}-${course.academicYear}-${course.season}`}>
                      <td className="px-4 py-3 font-medium text-ink">{course.code}</td>
                      <td className="px-4 py-3 text-body">{course.title}</td>
                      <td className="px-4 py-3 text-body">{course.academicYear}</td>
                      <td className="px-4 py-3 text-body">{course.season}</td>
                      <td className="px-4 py-3 font-medium text-ink">{course.grade}</td>
                      <td className="px-4 py-3 text-body">{course.creditHours ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <SectionHeading title="Remaining courses" count={history.remaining.length} description="Outstanding catalogue requirements and when they are offered." />
            {history.remaining.length === 0 ? (
              <EmptyMessage>No remaining courses are recorded.</EmptyMessage>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
              {history.remaining.map((course) => (
                <article key={course.code} className="rounded-md border border-hairline bg-canvas p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-ink">{course.code}</p>
                      <p className="mt-1 text-sm text-body">{course.title}</p>
                    </div>
                    <span className="shrink-0 text-sm text-muted">{course.creditHours ?? "—"} hours</span>
                  </div>
                  <dl className="mt-4 grid gap-3 border-t border-hairline pt-4 sm:grid-cols-2">
                    <div>
                      <dt className="text-sm font-medium text-ink">Prerequisites</dt>
                      <dd className="mt-1 text-sm text-body">{course.prerequisites.join(", ") || "None"}</dd>
                    </div>
                    <div>
                      <dt className="text-sm font-medium text-ink">Offering seasons</dt>
                      <dd className="mt-1 text-sm text-body">{course.offeringSeasons.join(", ") || "Not scheduled"}</dd>
                    </div>
                  </dl>
                </article>
              ))}
              </div>
            )}
          </section>

          {staffView ? (
            <section className="space-y-3">
              <SectionHeading title="Mandatory candidates" count={history.mandatoryCandidates.length} description="Failed and unattended courses that must be considered first." />
              {history.mandatoryCandidates.length === 0 ? (
                <EmptyMessage>No failed or unattended mandatory candidates remain.</EmptyMessage>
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

          <section aria-labelledby="transcript-heading" className="space-y-3">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="transcript-heading" className="text-2xl font-normal text-ink">Transcript</h2>
                <p className="mt-1 text-sm text-body">Select an attended year to see every regular and makeup season.</p>
              </div>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-end">
                <div className="w-full sm:w-56">
                  <DropDown
                    label="Academic year"
                    value={effectiveYear}
                    options={(transcript?.attendedYears.length ? transcript.attendedYears : attendedYears).map((year) => ({ label: year, value: year }))}
                    onChange={(event) => {
                      setSelectedYear(event.target.value);
                      setTranscriptError("");
                    }}
                  />
                </div>
                <CreateSomethingButton
                  label="Download PDF"
                  showIcon={false}
                  isLoading={isDownloading}
                  disabled={
                    transcript?.academicYear !== effectiveYear
                  }
                  onClick={downloadPdf}
                />
              </div>
            </div>
            {pdfMessage ? (
              <p role="status" className="text-sm text-error">
                {pdfMessage}
              </p>
            ) : null}
            {transcript?.academicYear !== effectiveYear && !transcriptError ? (
              <p role="status" className="text-sm text-muted">
                Loading transcript…
              </p>
            ) : transcriptError ? (
              <p role="alert" className="text-sm text-error">
                {transcriptError}
              </p>
            ) : null}
            <div className="grid gap-3 lg:grid-cols-2">
              {SEASONS.map(([key, label]) => {
                const courses =
                  transcript?.academicYear === effectiveYear
                    ? transcript.seasons[key]
                    : [];
                return (
                  <article key={key} className="rounded-md border border-hairline bg-canvas">
                    <div className="flex items-center justify-between border-b border-hairline bg-surface-soft px-4 py-3">
                      <h3 className="text-base font-medium text-ink">{label}</h3>
                      <span className="text-sm text-muted">{courses.length} results</span>
                    </div>
                    {courses.length === 0 ? (
                      <p className="p-4 text-sm text-muted">No results for this season.</p>
                    ) : (
                      <ul className="divide-y divide-hairline">
                        {courses.map((course) => (
                          <li key={`${course.code}-${course.grade}`} className="flex items-center justify-between gap-4 px-4 py-3">
                            <div>
                              <p className="text-sm font-medium text-ink">{course.code}</p>
                              <p className="mt-1 text-sm text-body">{course.title}</p>
                            </div>
                            <span className="text-sm font-medium text-ink">{course.grade}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          {staffView && preferences ? (
            <ReadOnlyPreferences preferences={preferences} />
          ) : null}
        </div>
      </div>
    </main>
  );
}
