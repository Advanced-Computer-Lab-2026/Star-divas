"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { TRANSCRIPT_SEASONS } from "@/constants";
import type { TranscriptResponse } from "@/types/academicHistory.types";
import { SEASON_LABELS } from "@/utils/format.utils";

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
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(null);
  const [selectedYear, setSelectedYear] = useState("");
  const [attendedYears, setAttendedYears] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [noRecords, setNoRecords] = useState(false);
  const [recordIncomplete, setRecordIncomplete] = useState(false);
  const [unavailable, setUnavailable] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [isDownloading, setIsDownloading] = useState(false);
  const [pdfMessage, setPdfMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    const query = selectedYear
      ? `?academicYear=${encodeURIComponent(selectedYear)}`
      : "";
    fetch(`/api/students/${encodeURIComponent(studentId)}/transcript${query}`)
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (response.ok) return result;
        if (response.status === 404 && result?.error === INCOMPLETE_RECORD_ERROR) {
          return { recordIncomplete: true };
        }
        const unavailable = unavailableMessage(response.status, result?.error);
        if (unavailable) return { unavailable };
        if (response.status === 404 && !selectedYear) return { noRecords: true };
        throw new Error();
      })
      .then((result) => {
        if (cancelled) return;
        if (result?.recordIncomplete || result?.noRecords || result?.unavailable) {
          setTranscript(null);
          setAttendedYears([]);
          setRecordIncomplete(Boolean(result.recordIncomplete));
          setNoRecords(Boolean(result.noRecords));
          setUnavailable(result.unavailable ?? "");
          setError("");
          return;
        }
        setNoRecords(false);
        setRecordIncomplete(false);
        setUnavailable("");
        const data: TranscriptResponse | undefined = result?.data;
        if (!data) throw new Error();
        setTranscript(data);
        setAttendedYears(data.attendedYears);
        setSelectedYear(data.academicYear);
        setError("");
      })
      .catch(() => {
        if (cancelled) return;
        setTranscript(null);
        setError("Transcript results could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, selectedYear, studentId]);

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
        `/api/students/${encodeURIComponent(studentId)}/transcript/pdf?academicYear=${encodeURIComponent(transcript.academicYear)}`
      );
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `transcript-${studentId}-${transcript.academicYear.replace("/", "-")}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setPdfMessage("Could not download the PDF. Try again.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        kicker={staffView ? "Advising student" : "My academics"}
        title="Transcript"
        actions={backHref && <Link href={backHref} className={secondaryButtonClasses({ size: "sm" })}>Back to student</Link>}
        description={
          transcript
            ? `${transcript.student.fullName} · ${transcript.student.studentId}`
            : "Review results by attended academic year and download the displayed transcript."
        }
      />

      <div className="space-y-section py-section">
        <section aria-labelledby="transcript-heading" className="space-y-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <SectionHeading
              id="transcript-heading"
              title="Academic results"
              description="Regular and makeup results are grouped by season."
            />
            <div className="flex w-full flex-col gap-4 sm:w-auto sm:flex-row sm:items-end">
              <div className="w-full sm:w-56">
                <DropDown
                  label="Academic year"
                  value={selectedYear}
                  options={attendedYears.map((year) => ({
                    label: year,
                    value: year,
                  }))}
                  disabled={attendedYears.length === 0 || (!transcript && !error)}
                  onChange={(event) => {
                    setSelectedYear(event.target.value);
                    setTranscript(null);
                    setError("");
                  }}
                />
              </div>
              <CreateSomethingButton
                label="Download PDF"
                showIcon={false}
                isLoading={isDownloading}
                disabled={!transcript}
                onClick={downloadPdf}
              />
            </div>
          </div>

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
            <div className="grid gap-4 lg:grid-cols-2">
              {TRANSCRIPT_SEASONS.map((key) => {
                const courses = transcript.seasons[key];
                return (
                  <article
                    key={key}
                    className="rounded-md border border-hairline bg-canvas"
                  >
                    <div className="flex items-center justify-between border-b border-hairline bg-surface-soft px-4 py-3">
                      <h3 className="text-base font-medium text-ink">
                        {SEASON_LABELS[key]}
                      </h3>
                      <span className="text-sm text-muted">
                        {courses.length} {courses.length === 1 ? "result" : "results"}
                      </span>
                    </div>
                    {courses.length === 0 ? (
                      <p className="p-4 text-sm text-muted">
                        No results for this season.
                      </p>
                    ) : (
                      <ul className="divide-y divide-hairline">
                        {courses.map((course, index) => (
                          <li
                            key={`${course.code}-${course.grade}-${index}`}
                            className="flex items-center justify-between gap-4 px-4 py-3"
                          >
                            <div>
                              <p className="text-sm font-medium text-ink">
                                {course.code}
                              </p>
                              <p className="mt-1 text-sm text-body">
                                {course.title}
                              </p>
                            </div>
                            <span className="text-sm font-medium text-ink">
                              {course.grade}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                );
              })}
            </div>
          ) : null}
        </section>
      </div>
    </PageShell>
  );
}
