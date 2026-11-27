"use client";

import { useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";

/** Shared by the schedule and transcript download buttons so both look the same. */
export function DownloadIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="mr-1.5 h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </svg>
  );
}

interface ScheduleDownloadActionProps {
  studentId: string;
  academicYear: string;
  season: string;
  termId: string;
}

export default function ScheduleDownloadAction({
  studentId,
  academicYear,
  season,
  termId,
}: ScheduleDownloadActionProps) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState("");

  const download = async () => {
    setIsDownloading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/schedules/weekly/pdf?term=${encodeURIComponent(termId)}`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(
          response.status >= 500
            ? "Unable to download your schedule. Please try again."
            : body?.error || "Unable to download your schedule.",
        );
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `schedule-${studentId}-${academicYear.replace("/", "-")}-${season.toLowerCase()}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "Unable to download your schedule.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <SecondaryButton size="sm" className="whitespace-nowrap" onClick={download} disabled={isDownloading} aria-label="Download schedule as PDF">
        <DownloadIcon />
        {isDownloading ? "Preparing…" : "Download PDF"}
      </SecondaryButton>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}
