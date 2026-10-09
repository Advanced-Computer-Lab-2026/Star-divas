"use client";

import { useRef, useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import type { CourseImportResult } from "@/types/courseImport.types";

export default function CourseCsvImport({ onImported }: { onImported: (result: CourseImportResult) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  async function importFile(file: File) {
    setBusy(true);
    setErrors([]);
    try {
      const response = await fetch("/api/courses/import", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "text/csv; charset=utf-8" },
        body: await file.text(),
      });
      const result = await response.json() as {
        data?: CourseImportResult;
        error?: string;
        details?: { rows?: string[] };
      };
      if (!response.ok || !result.data) {
        setErrors(result.details?.rows?.length ? result.details.rows : [result.error ?? "Unable to import this CSV file."]);
        return;
      }
      onImported(result.data);
    } catch {
      setErrors(["Unable to import this CSV file. Check your connection and try again."]);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <input ref={inputRef} type="file" accept=".csv,text/csv" className="sr-only"
        aria-label="Course catalogue CSV file" disabled={busy}
        onChange={event => {
          const file = event.target.files?.[0];
          if (file) void importFile(file);
        }} />
      <SecondaryButton size="md" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? "Importing…" : "Import CSV"}
      </SecondaryButton>
      <p className="text-sm text-muted">Valid files are imported together; any row error prevents every write.</p>
    </div>
    {errors.length > 0 ? <Alert tone="error" title="CSV import failed">
      <ul className="list-disc space-y-2 pl-6">
        {errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}
      </ul>
    </Alert> : null}
    <p className="text-sm text-muted">
      Required columns: code, name, creditHours, courseType, faculty, major, recommendedSemester,
      offeringSeason, prerequisites. Separate multiple values with |. Optional contact-hour columns are
      lectureHours, tutorialHours, and labHours.
    </p>
  </div>;
}
