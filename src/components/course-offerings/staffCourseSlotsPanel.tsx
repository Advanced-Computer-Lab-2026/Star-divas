"use client";

import React, { useState, useEffect } from "react";
import DropDown from "@/components/ui/dropDown";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import CourseSlotsViewer from "@/components/course-offerings/courseSlotsViewer";
import type { CourseOfferingSummary } from "@/types/courseOffering.types";
import { pickDefaultTerm } from "@/utils/termDates";
import { filterCourseOfferingsForStudent } from "@/utils/courseOfferingEligibility.utils";
import type { AdvisingScheduleBuilderSnapshot } from "@/types/advisingScheduleBuilder.types";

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
  filterByStudentEligibility?: boolean;
  filterToSelectedDraftCourses?: boolean;
}

export default function StaffCourseSlotsPanel({
  termId: propTermId,
  studentId,
  filterByStudentEligibility = false,
  filterToSelectedDraftCourses = false,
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
        setOfferings([]);
        setSelectedOfferingId("");
      }
    });

    const shouldFilterByStudent = filterByStudentEligibility || filterToSelectedDraftCourses;
    const offeringsUrl = `/api/course-offerings?term=${encodeURIComponent(selectedTermId)}&isPublished=true`;
    const eligibilityUrl = shouldFilterByStudent && studentId
      ? `/api/advising-schedules/${encodeURIComponent(studentId)}?termId=${encodeURIComponent(selectedTermId)}`
      : null;

    void (async () => {
      try {
        if (shouldFilterByStudent && !eligibilityUrl) {
          throw new Error("Cannot load eligible courses without a student context.");
        }
        const [offeringsResponse, eligibilityResponse] = await Promise.all([
          fetch(offeringsUrl, { cache: "no-store", credentials: "same-origin" }),
          eligibilityUrl
            ? fetch(eligibilityUrl, { cache: "no-store", credentials: "same-origin" })
            : Promise.resolve(null),
        ]);
        const offeringsJson = await offeringsResponse.json().catch(() => null);
        if (!offeringsResponse.ok || !Array.isArray(offeringsJson?.data)) {
          throw new Error(offeringsJson?.error || "Unable to load course offerings for this term.");
        }

        let data = offeringsJson.data as CourseOfferingSummary[];
        if (eligibilityResponse) {
          const eligibilityJson = await eligibilityResponse.json().catch(() => null);
          if (!eligibilityResponse.ok || !eligibilityJson?.success || !eligibilityJson.data) {
            throw new Error(eligibilityJson?.error || "Unable to load this student's eligible courses.");
          }
          const snapshot = eligibilityJson.data as AdvisingScheduleBuilderSnapshot;
          if (!Array.isArray(snapshot.eligibleCourses) || (snapshot.schedule && !Array.isArray(snapshot.schedule.selectedCourseDetails))) {
            throw new Error("The student's eligible-course data is incomplete.");
          }
          data = filterCourseOfferingsForStudent(
            data,
            filterToSelectedDraftCourses ? [] : snapshot.eligibleCourses,
            snapshot.schedule?.selectedCourseDetails ?? [],
          );
        }
        if (isCancelled) return;
        setOfferings(data);
        setIsLoading(false);
        setSelectedOfferingId((previous) => {
          if (previous && data.some((offering) => offering.id === previous)) return previous;
          return data[0]?.id ?? "";
        });
      } catch (caught: unknown) {
        if (isCancelled) return;
        setError(caught instanceof Error ? caught.message : "Unable to load course offerings.");
        setIsLoading(false);
      }
    })();

    return () => {
      isCancelled = true;
    };
  }, [selectedTermId, reloadToken, studentId, filterByStudentEligibility, filterToSelectedDraftCourses]);

  const handleRetry = () => {
    setReloadToken((prev) => prev + 1);
  };

  useEffect(() => {
    const handleScheduleUpdated = () => setReloadToken((prev) => prev + 1);
    window.addEventListener("schedule-updated", handleScheduleUpdated);
    return () => window.removeEventListener("schedule-updated", handleScheduleUpdated);
  }, []);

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
      <EmptyState
        title={
          filterToSelectedDraftCourses
            ? "No chosen courses in draft yet"
            : filterByStudentEligibility
              ? "No eligible course offerings"
              : "No course offerings"
        }
      >
        {filterToSelectedDraftCourses
          ? "Create a draft and select mandatory or eligible non-mandatory courses above to view and assign their meeting slots."
          : filterByStudentEligibility
            ? "No published course offerings match this student's eligible or already-selected draft courses for this term."
            : "No published course offerings found for this academic term."}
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
