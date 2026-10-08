"use client";

import { useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";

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
    <div className="space-y-2">
      <SecondaryButton size="sm" onClick={download} disabled={isDownloading}>
        {isDownloading ? "Preparing PDF…" : "Download schedule PDF"}
      </SecondaryButton>
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}
