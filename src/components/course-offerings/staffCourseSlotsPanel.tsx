"use client";

import React, { useState, useEffect } from "react";
import DropDown from "@/components/ui/dropDown";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import CourseSlotsViewer from "@/components/course-offerings/courseSlotsViewer";
import type { CourseOfferingSummary } from "@/types/courseOffering.types";
import { pickDefaultTerm } from "@/utils/termDates";

interface TermOption {
  id: string;
  label: string;
  academicYear: string;
  season: string;
  termStart?: string;
  termEnd?: string;
}

interface StaffCourseSlotsPanelProps {
  termId?: string;
  studentId?: string;
}

export default function StaffCourseSlotsPanel({
  termId: propTermId,
  studentId,
}: StaffCourseSlotsPanelProps) {
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [termsLoading, setTermsLoading] = useState(!propTermId);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [userSelectedTermId, setUserSelectedTermId] = useState<string>("");
  const selectedTermId = propTermId || userSelectedTermId;

  const [offerings, setOfferings] = useState<CourseOfferingSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOfferingId, setSelectedOfferingId] = useState<string>("");
  const [reloadToken, setReloadToken] = useState<number>(0);

  // Load terms when propTermId is not provided
  useEffect(() => {
    if (propTermId) return;
    let isCancelled = false;
    queueMicrotask(() => {
      if (!isCancelled) { setTermsLoading(true); setTermsError(null); }
    });

    fetch("/api/schedule-templates?meta=terms", { cache: "no-store", credentials: "same-origin" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (isCancelled) return;
        if (!res.ok || !Array.isArray(json?.data)) {
          throw new Error("Unable to load academic terms.");
        }
        if (json.data.length > 0) {
          const termList: TermOption[] = json.data;
          setTerms(termList);
          setUserSelectedTermId((prev) => {
            if (prev && termList.some((t) => t.id === prev)) return prev;
            return pickDefaultTerm(termList)?.id ?? termList[0]?.id ?? "";
          });
        }
        setTermsLoading(false);
      })
      .catch(() => {
        if (isCancelled) return;
        setTermsLoading(false);
        setTermsError("Unable to load academic terms. Check your connection and try again.");
      });
    return () => { isCancelled = true; };
  }, [propTermId, reloadToken]);

  // Load published offerings for selectedTermId
  useEffect(() => {
    if (!selectedTermId) return;

    let isCancelled = false;
    queueMicrotask(() => {
      if (!isCancelled) {
        setIsLoading(true);
        setError(null);
      }
    });

    const url = `/api/course-offerings?term=${encodeURIComponent(selectedTermId)}&isPublished=true`;

    fetch(url, { cache: "no-store", credentials: "same-origin" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (isCancelled) return;

        if (!res.ok || !Array.isArray(json?.data)) {
          throw new Error(json?.error || "Unable to load course offerings for this term.");
        }

        const data: CourseOfferingSummary[] = json.data;
        setOfferings(data);
        setIsLoading(false);

        // Retain or select first offering
        setSelectedOfferingId((prev) => {
          if (prev && data.some((o) => o.id === prev)) return prev;
          return data.length > 0 ? data[0].id : "";
        });
      })
      .catch((err: unknown) => {
        if (isCancelled) return;
        setError(err instanceof Error ? err.message : "Unable to load course offerings.");
        setIsLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedTermId, reloadToken]);

  const handleRetry = () => {
    setReloadToken((prev) => prev + 1);
  };

  if (!propTermId && termsLoading) return <Alert>Loading academic terms…</Alert>;
  if (!propTermId && termsError) return <Alert tone="error" title="Academic terms unavailable">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <span>{termsError}</span>
      <SecondaryButton size="sm" onClick={handleRetry}>Retry academic terms</SecondaryButton>
    </div>
  </Alert>;
  if (!propTermId && terms.length === 0) return <EmptyState title="No academic terms">
    Course offerings appear here after an Administrator creates an academic term.
  </EmptyState>;

  if (isLoading && offerings.length === 0) {
    return <Alert tone="neutral">Loading course offerings for this term…</Alert>;
  }

  if (error && offerings.length === 0) {
    return (
      <Alert tone="error" title="Unable to load course offerings">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span>{error}</span>
          <SecondaryButton size="sm" onClick={handleRetry}>
            Retry
          </SecondaryButton>
        </div>
      </Alert>
    );
  }

  if (offerings.length === 0) {
    return (
      <EmptyState title="No course offerings">
        No published course offerings found for this academic term.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-hairline bg-surface-soft p-4">
        <div className="flex flex-wrap items-end gap-4">
          {!propTermId && terms.length > 1 ? (
            <div className="w-full sm:w-64">
              <DropDown
                label="Academic term"
                options={terms.map((t) => ({ label: t.label, value: t.id }))}
                value={selectedTermId}
                onChange={(e) => setUserSelectedTermId(e.target.value)}
              />
            </div>
          ) : null}

          <div className="min-w-0 flex-1">
            <DropDown
              label="Chosen course"
              placeholder="Select a course to view available slots"
              options={offerings.map((o) => ({
                label: `${o.courseCode} (${Math.max(0, o.totalCapacity - o.totalAssigned)} seats free / ${o.totalCapacity})`,
                value: o.id,
              }))}
              value={selectedOfferingId}
              onChange={(e) => setSelectedOfferingId(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div
        inert={!selectedOfferingId}
        className={`grid transition-all ${
          selectedOfferingId
            ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
            : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
        }`}
      >
        <div className="overflow-hidden">
          <div
            className={`transition-opacity ${
              selectedOfferingId ? "opacity-100 duration-[var(--motion-standard)]" : "opacity-0 duration-[var(--motion-standard)]"
            }`}
          >
            {selectedOfferingId ? (
              <CourseSlotsViewer
                key={`staff-panel-${reloadToken}`}
                offeringId={selectedOfferingId}
                studentId={studentId}
                termId={selectedTermId}
                onRefresh={handleRetry}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
