"use client";

import { useEffect, useMemo, useState } from "react";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import {
  DEMO_ADVISOR_EMAIL,
  DEMO_STUDENT_EMAIL,
  MOCK_TRANSCRIPTS,
} from "@/data/mockAcademicHistory";
import type { TranscriptResponse } from "@/types/academicHistory.types";

const SEASONS = [
  ["Winter", "Winter"],
  ["Spring", "Spring"],
  ["Summer", "Summer"],
  ["firstMakeup", "First makeup"],
  ["secondMakeup", "Second makeup"],
] as const;

const ALLOW_DEMO_FALLBACK = process.env.NODE_ENV === "development";

export default function TranscriptView({
  studentId,
  staffView = false,
}: {
  studentId: string;
  staffView?: boolean;
}) {
  const initialTranscript = ALLOW_DEMO_FALLBACK
    ? MOCK_TRANSCRIPTS["2025/2026"]
    : null;
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(
    initialTranscript
  );
  const [selectedYear, setSelectedYear] = useState(
    initialTranscript?.academicYear ?? ""
  );
  const [error, setError] = useState("");
  const [usingFallback, setUsingFallback] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [pdfMessage, setPdfMessage] = useState("");
  const demoHeaders = useMemo(
    () =>
      ALLOW_DEMO_FALLBACK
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
    const query = selectedYear
      ? `?academicYear=${encodeURIComponent(selectedYear)}`
      : "";
    fetch(`/api/students/${encodeURIComponent(studentId)}/transcript${query}`, {
      headers: demoHeaders,
    })
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error())
      )
      .then((result) => {
        if (cancelled || !result?.data) return;
        setTranscript(result.data);
        setSelectedYear(result.data.academicYear);
        setError("");
        setUsingFallback(false);
      })
      .catch(() => {
        if (cancelled) return;
        if (ALLOW_DEMO_FALLBACK) {
          const fallback =
            MOCK_TRANSCRIPTS[selectedYear] ?? MOCK_TRANSCRIPTS["2025/2026"];
          setTranscript(fallback);
          setSelectedYear(fallback.academicYear);
          setUsingFallback(true);
        } else {
          setTranscript(null);
          setError("Transcript results could not be loaded.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [demoHeaders, selectedYear, studentId]);

  const downloadPdf = async () => {
    if (!transcript) return;
    setIsDownloading(true);
    setPdfMessage("");
    try {
      const response = await fetch(
        `/api/students/${encodeURIComponent(studentId)}/transcript/pdf?academicYear=${encodeURIComponent(transcript.academicYear)}`,
        { headers: demoHeaders }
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
      setPdfMessage("PDF download requires a live academic database session.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <main className="min-h-screen bg-canvas px-4 py-section text-ink sm:px-6">
      <div className="mx-auto max-w-[1280px]">
        <header className="border-b border-hairline pb-6">
          <p className="text-sm font-medium text-muted">
            {staffView ? "Advising student" : "My academics"}
          </p>
          <h1 className="mt-2 text-display-md font-normal text-ink">
            Transcript
          </h1>
          <p className="mt-2 text-sm text-body">
            Review results by attended academic year and download the displayed
            transcript.
          </p>
          {usingFallback ? (
            <p role="status" className="mt-3 text-sm text-info">
              Showing demonstration data while live records are unavailable.
            </p>
          ) : null}
        </header>

        <section aria-labelledby="transcript-heading" className="py-section">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="transcript-heading"
                className="text-2xl font-normal text-ink"
              >
                Academic results
              </h2>
              <p className="mt-1 text-sm text-body">
                Regular and makeup results are grouped by season.
              </p>
            </div>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-end">
              <div className="w-full sm:w-56">
                <DropDown
                  label="Academic year"
                  value={selectedYear}
                  options={(transcript?.attendedYears ?? []).map((year) => ({
                    label: year,
                    value: year,
                  }))}
                  disabled={!transcript}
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

          {error ? (
            <p
              role="alert"
              className="mt-4 rounded-md border border-error-border bg-error-surface p-4 text-sm text-error"
            >
              {error}
            </p>
          ) : !transcript ? (
            <p
              role="status"
              className="mt-4 rounded-md border border-hairline bg-surface-soft p-4 text-sm text-muted"
            >
              Loading transcript…
            </p>
          ) : null}
          {pdfMessage ? (
            <p role="status" className="mt-4 text-sm text-error">
              {pdfMessage}
            </p>
          ) : null}

          {transcript ? (
            <div className="mt-4 grid gap-3 lg:grid-cols-2">
              {SEASONS.map(([key, label]) => {
                const courses = transcript.seasons[key];
                return (
                  <article
                    key={key}
                    className="rounded-md border border-hairline bg-canvas"
                  >
                    <div className="flex items-center justify-between border-b border-hairline bg-surface-soft px-4 py-3">
                      <h3 className="text-base font-medium text-ink">
                        {label}
                      </h3>
                      <span className="text-sm text-muted">
                        {courses.length} results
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
    </main>
  );
}
