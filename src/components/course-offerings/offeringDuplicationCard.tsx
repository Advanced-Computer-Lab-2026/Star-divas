"use client";

import { useState } from "react";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import SecondaryButton from "@/components/ui/secondaryButton";
import type { DuplicateOfferingsResult } from "@/types/courseOffering.types";

interface TermOption {
  id: string;
  name: string;
}

interface OfferingDuplicationCardProps {
  terms: TermOption[];
  initialTargetTermId: string;
  onComplete: (targetTermId: string) => void;
  onCancel: () => void;
}

export default function OfferingDuplicationCard({
  terms,
  initialTargetTermId,
  onComplete,
  onCancel,
}: OfferingDuplicationCardProps) {
  const [sourceTermId, setSourceTermId] = useState(
    terms.find((term) => term.id !== initialTargetTermId)?.id ?? "",
  );
  const [targetTermId, setTargetTermId] = useState(initialTargetTermId);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<DuplicateOfferingsResult | null>(null);

  async function handleSubmit() {
    setIsSubmitting(true);
    setError("");
    setReport(null);
    try {
      const response = await fetch("/api/course-offerings/duplicate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ sourceTermId, targetTermId }),
      });
      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success || !result.data) {
        throw new Error(result?.error ?? "Unable to duplicate course offerings.");
      }
      setReport(result.data as DuplicateOfferingsResult);
      onComplete(targetTermId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to duplicate course offerings.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="duplicate-offerings-heading" className="space-y-4 rounded-md border border-hairline bg-canvas p-6">
      <div className="space-y-1">
        <h2 id="duplicate-offerings-heading" className="text-title-md font-normal text-ink">
          Duplicate offerings into a term
        </h2>
        <p className="text-sm text-muted">
          Copies course groups, instructors, cohorts, and capacities as unpublished drafts. Existing target offerings are skipped.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <DropDown
          label="Source academic term"
          placeholder="Choose source term"
          options={terms.map((term) => ({ label: term.name, value: term.id }))}
          value={sourceTermId}
          onChange={(event) => setSourceTermId(event.target.value)}
          disabled={isSubmitting}
        />
        <DropDown
          label="Target academic term"
          placeholder="Choose target term"
          options={terms.map((term) => ({ label: term.name, value: term.id }))}
          value={targetTermId}
          onChange={(event) => setTargetTermId(event.target.value)}
          disabled={isSubmitting}
        />
      </div>
      {error ? <Alert tone="error">{error}</Alert> : null}
      {report ? (
        <div className="space-y-3">
          <Alert tone="success">
            Created {report.createdCourseCodes.length} draft offering{report.createdCourseCodes.length === 1 ? "" : "s"}.
            {report.skippedCourseCodes.length > 0
              ? ` Skipped existing offerings: ${report.skippedCourseCodes.join(", ")}.`
              : ""}
          </Alert>
          {report.conflicts.length > 0 ? (
            <Alert tone="info" title="Review schedule conflicts before publishing">
              <ul className="list-disc space-y-1 pl-4">
                {report.conflicts.map((conflict, index) => (
                  <li key={`${conflict.kind}-${conflict.courseCode}-${conflict.otherCourseCode}-${index}`}>
                    {conflict.message}
                  </li>
                ))}
              </ul>
            </Alert>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <SecondaryButton size="sm" onClick={onCancel} disabled={isSubmitting}>
          Close
        </SecondaryButton>
        <SecondaryButton
          size="sm"
          onClick={handleSubmit}
          disabled={isSubmitting || !sourceTermId || !targetTermId || sourceTermId === targetTermId}
        >
          {isSubmitting ? "Duplicating…" : "Duplicate as drafts"}
        </SecondaryButton>
      </div>
    </section>
  );
}
