"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { TRANSCRIPT_SEASONS } from "@/constants";
import type { FullTranscriptResponse } from "@/types/academicHistory.types";
import { SEASON_LABELS } from "@/utils/format.utils";
import { DownloadIcon } from "@/components/student-schedule/scheduleDownloadAction";
import { GradeBadge, GradeDistribution, SeasonTag, Stat, isPassingGrade } from "./academicVisuals";

const INCOMPLETE_RECORD_ERROR = "Student academic record is incomplete";
const NOT_ADVISING_STUDENT_ERROR = "Advising student not found";

/** Message for client errors that retrying cannot fix, or null when a retry may succeed. */
function unavailableMessage(status: number, error: unknown): string | null {
  if (status === 404 && error === NOT_ADVISING_STUDENT_ERROR) {
    return "Transcripts are only available for advising students.";
  }
  if (status === 400) return "This transcript link is not valid.";
  if (status === 403 && typeof error === "string" && error) return error;
  if (status === 401 || status === 403) return "You do not have access to this transcript.";
  return null;
}

export default function TranscriptView({
  studentId,
  staffView = false,
  backHref,
}: {
  studentId: string;
  staffView?: boolean;
  backHref?: string;
}) {
  const [transcript, setTranscript] = useState<FullTranscriptResponse | null>(null);
  /** "all" or one attended academic year; filters the loaded transcript on the page. */
  const [yearFilter, setYearFilter] = useState("all");
  const [error, setError] = useState("");
  const [noRecords, setNoRecords] = useState(false);
  const [recordIncomplete, setRecordIncomplete] = useState(false);
  const [unavailable, setUnavailable] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [pdfMessage, setPdfMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/students/${encodeURIComponent(studentId)}/transcript?academicYear=all`)
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (response.ok) return result;
        if (response.status === 404 && result?.error === INCOMPLETE_RECORD_ERROR) {
          return { recordIncomplete: true };
        }
        const unavailable = unavailableMessage(response.status, result?.error);
        if (unavailable) return { unavailable };
        if (response.status === 404) return { noRecords: true };
        throw new Error();
      })
      .then((result) => {
        if (cancelled) return;
        setRecordIncomplete(Boolean(result?.recordIncomplete));
        setNoRecords(Boolean(result?.noRecords));
        setUnavailable(result?.unavailable ?? "");
        setError("");
        if (result?.recordIncomplete || result?.noRecords || result?.unavailable) {
          setTranscript(null);
          return;
        }
        const data: FullTranscriptResponse | undefined = result?.data;
        if (!data?.years) throw new Error();
        setTranscript(data);
      })
      .catch(() => {
        if (cancelled) return;
        setTranscript(null);
        setError("Transcript results could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, studentId]);

  const retry = () => {
    setError("");
    setReloadKey((current) => current + 1);
  };

  const downloadPdf = async () => {
    if (!transcript) return;
    setIsDownloading(true);
    setPdfMessage("");
    try {
      const response = await fetch(
        `/api/students/${encodeURIComponent(studentId)}/transcript/pdf?academicYear=${encodeURIComponent(yearFilter)}`
      );
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `transcript-${studentId}-${yearFilter === "all" ? "all-years" : yearFilter.replace("/", "-")}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setPdfMessage("Could not download the PDF. Try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  const years = (transcript?.years ?? [])
    .filter((year) => yearFilter === "all" || year.academicYear === yearFilter)
    .map((year) => {
      const rows = TRANSCRIPT_SEASONS.flatMap((season) =>
        year.seasons[season].map((course, index) => ({ ...course, season, key: `${year.academicYear}-${season}-${course.code}-${index}` })));
      const earned = rows.reduce((total, row) => total + (isPassingGrade(row.grade) ? row.creditHours ?? 0 : 0), 0);
      return { academicYear: year.academicYear, rows, earned };
    })
    .filter((year) => year.rows.length > 0);
  const rows = years.flatMap((year) => year.rows);
  const earnedHours = years.reduce((total, year) => total + year.earned, 0);

  return (
    <PageShell>
      <PageHeader
        kicker={staffView ? "Advising student" : "My academics"}
        title="Transcript"
        actions={(
          <div className="flex flex-wrap items-end gap-6">
            {transcript?.student.gpa != null ? (
              <div className="md:text-right">
                <p className="text-caption font-medium uppercase tracking-[0.06em] text-muted">Cumulative GPA</p>
                <p className="mt-1 font-[family-name:var(--font-display)] text-[44px] font-bold leading-none tabular-nums text-primary">
                  {transcript.student.gpa.toFixed(2)}
                </p>
                <p className="mt-2 text-caption text-muted">
                  {transcript.student.gpaBasis.source === "grades"
                    ? `${transcript.student.gpaBasis.courses} courses · ${transcript.student.gpaBasis.hours} credit hours`
                    : "As recorded by the university"}
                </p>
              </div>
            ) : null}
            {backHref ? <Link href={backHref} className={secondaryButtonClasses({ size: "sm" })}>Back to student</Link> : null}
          </div>
        )}
        description={transcript ? `${transcript.student.fullName} · ${transcript.student.studentId}` : undefined}
      />

      <div className="space-y-section py-section">
        <section aria-labelledby="transcript-heading" className="space-y-4">
          <SectionHeading
            id="transcript-heading"
            title="Academic results"
            count={transcript ? rows.length : undefined}
            actions={(
              <div className="flex items-end gap-3">
                <div className="w-44">
                  <DropDown
                    label="Academic year"
                    value={yearFilter}
                    pinnedValues={["all", ...(transcript?.attendedYears ?? [])]}
                    options={[
                      { label: "All years", value: "all" },
                      ...(transcript?.attendedYears ?? []).map((year) => ({ label: year, value: year })),
                    ]}
                    disabled={!transcript}
                    onChange={(event) => setYearFilter(String(event.target.value))}
                  />
                </div>
                <SecondaryButton size="sm" className="whitespace-nowrap" onClick={downloadPdf} disabled={!transcript || isDownloading} aria-label="Download transcript as PDF">
                  <DownloadIcon />
                  {isDownloading ? "Preparing…" : "Download PDF"}
                </SecondaryButton>
              </div>
            )}
          />

          {unavailable ? (
            <Alert tone="info">{unavailable}</Alert>
          ) : recordIncomplete ? (
            <Alert tone="error">
              {staffView
                ? "This student's academic record is incomplete."
                : "Your academic record is incomplete. Contact university administration."}
            </Alert>
          ) : error ? (
            <Alert tone="error">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p>{error}</p>
                <SecondaryButton size="sm" onClick={retry}>
                  Retry
                </SecondaryButton>
              </div>
            </Alert>
          ) : noRecords ? (
            <EmptyState title="No transcript results yet">
              Results appear here once the student has completed courses in an academic year.
            </EmptyState>
          ) : !transcript ? (
            <Alert>Loading transcript…</Alert>
          ) : null}
          {pdfMessage ? <Alert tone="error">{pdfMessage}</Alert> : null}

          {transcript ? (
            <>
              <div className="grid grid-cols-3 gap-x-4 gap-y-6 rounded-xl border border-hairline bg-gradient-to-br from-primary-container/60 via-primary-container/20 to-canvas p-5 shadow-[var(--shadow-card)] md:gap-6 md:p-8 lg:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,2fr)]">
                <Stat label="Courses" value={rows.length} />
                <Stat label="Hours earned" value={earnedHours} />
                <Stat label={yearFilter === "all" ? "Years" : "Year"} value={yearFilter === "all" ? years.length : yearFilter} />
                <div className="col-span-3 min-w-0 space-y-3 lg:col-span-1">
                  <p className="text-caption text-muted">Grade distribution</p>
                  <GradeDistribution grades={rows.map((row) => row.grade)} />
                </div>
              </div>

              <div
                role="region"
                aria-label="Transcript results"
                tabIndex={0}
                className="overflow-x-auto rounded-xl border border-hairline bg-canvas shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
              >
                <table className="w-full border-collapse text-left text-sm">
                  <caption className="sr-only">Transcript results grouped by academic year</caption>
                  <thead className="border-b border-hairline text-caption font-semibold text-muted">
                    <tr>
                      <th scope="col" className="px-5 py-3">Course</th>
                      <th scope="col" className="hidden px-5 py-3 sm:table-cell">Season</th>
                      <th scope="col" className="px-5 py-3 text-center">Grade</th>
                      <th scope="col" className="px-5 py-3 text-right"><span className="sm:hidden">Hours</span><span className="hidden sm:inline">Credit hours</span></th>
                    </tr>
                  </thead>
                  {years.map((year) => (
                    <tbody key={year.academicYear} className="border-b border-hairline last:border-b-0">
                      <tr className="bg-surface-hover">
                        <th scope="rowgroup" colSpan={4} className="px-5 py-2.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="font-[family-name:var(--font-display)] text-base font-semibold tabular-nums text-ink">{year.academicYear}</span>
                            <span className="text-caption font-normal text-muted">{year.rows.length} {year.rows.length === 1 ? "course" : "courses"} · {year.earned} credit hours earned</span>
                          </div>
                        </th>
                      </tr>
                      {year.rows.map((row) => (
                        <tr key={row.key} className="border-t border-hairline transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover/60">
                          <td className="px-5 py-3.5">
                            <p className="whitespace-nowrap font-semibold text-ink">{row.code}</p>
                            <p className="mt-0.5 text-body">{row.title}</p>
                            <p className="mt-1.5 sm:hidden"><SeasonTag>{SEASON_LABELS[row.season]}</SeasonTag></p>
                          </td>
                          <td className="hidden px-5 py-3.5 sm:table-cell"><SeasonTag>{SEASON_LABELS[row.season]}</SeasonTag></td>
                          <td className="px-5 py-3.5 text-center"><GradeBadge grade={row.grade} /></td>
                          <td className="px-5 py-3.5 text-right tabular-nums text-body">{row.creditHours ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                  {years.length === 0 ? (
                    <tbody><tr><td colSpan={4} className="px-5 py-4 text-muted">No results for this academic year.</td></tr></tbody>
                  ) : null}
                </table>
              </div>
            </>
          ) : null}
        </section>
      </div>
    </PageShell>
  );
}
