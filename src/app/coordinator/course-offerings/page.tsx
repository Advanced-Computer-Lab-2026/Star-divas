"use client";

import React, { useState, useEffect, useMemo } from "react";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import SelectableTile from "@/components/ui/selectableTile";
import CourseSlotsViewer from "@/components/course-offerings/courseSlotsViewer";
import type { CourseOfferingSummary } from "@/types/courseOffering.types";
import type { AcademicTerm } from "@/types/term.types";
import { pickDefaultTerm } from "@/utils/termDates";
import { formatSeason } from "@/utils/format.utils";

type LoadStatus = "loading" | "ready" | "error";

export default function CoordinatorCourseOfferingsPage() {
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [termsStatus, setTermsStatus] = useState<LoadStatus>("loading");
  const [termsError, setTermsError] = useState<string>("");
  const [selectedTermId, setSelectedTermId] = useState<string>("");

  const [offerings, setOfferings] = useState<CourseOfferingSummary[]>([]);
  const [offeringsStatus, setOfferingsStatus] = useState<LoadStatus>("loading");
  const [offeringsError, setOfferingsError] = useState<string>("");
  const [selectedOfferingId, setSelectedOfferingId] = useState<string>("");

  const [reloadToken, setReloadToken] = useState<number>(0);

  // Load terms
  useEffect(() => {
    let isCancelled = false;

    fetch("/api/schedule-templates?meta=terms", { cache: "no-store", credentials: "same-origin" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (isCancelled) return;

        if (!res.ok || !Array.isArray(json?.data)) {
          throw new Error(json?.error || "Unable to load academic terms.");
        }

        const termList: AcademicTerm[] = json.data;
        setTerms(termList);
        setSelectedTermId((prev) =>
          termList.some((t) => t.id === prev) ? prev : pickDefaultTerm(termList)?.id ?? ""
        );
        setTermsStatus("ready");
      })
      .catch((err: unknown) => {
        if (isCancelled) return;
        setTermsError(err instanceof Error ? err.message : "Unable to load academic terms.");
        setTermsStatus("error");
      });

    return () => {
      isCancelled = true;
    };
  }, [reloadToken]);

  // Load published offerings for selected term
  useEffect(() => {
    if (!selectedTermId) return;

    let isCancelled = false;
    queueMicrotask(() => {
      if (!isCancelled) {
        setOfferingsStatus("loading");
        setOfferingsError("");
      }
    });

    fetch(`/api/course-offerings?term=${encodeURIComponent(selectedTermId)}&isPublished=true`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (isCancelled) return;

        if (!res.ok || !Array.isArray(json?.data)) {
          throw new Error(json?.error || "Unable to load published course offerings.");
        }

        const data: CourseOfferingSummary[] = json.data;
        setOfferings(data);
        setOfferingsStatus("ready");

        // Automatically select the first offering if none is selected or if previous is no longer present
        setSelectedOfferingId((prev) => {
          if (prev && data.some((o) => o.id === prev)) return prev;
          return data.length > 0 ? data[0].id : "";
        });
      })
      .catch((err: unknown) => {
        if (isCancelled) return;
        setOfferingsError(err instanceof Error ? err.message : "Unable to load published course offerings.");
        setOfferingsStatus("error");
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedTermId, reloadToken]);

  const handleRetry = () => {
    setReloadToken((prev) => prev + 1);
  };

  const currentTerm = useMemo(() => {
    return terms.find((t) => t.id === selectedTermId) ?? pickDefaultTerm(terms);
  }, [terms, selectedTermId]);

  const termOptions = useMemo(() => {
    return terms.map((t) => ({
      label: `${formatSeason(t.season)} ${t.academicYear}`,
      value: t.id,
    }));
  }, [terms]);

  const selectedOffering = useMemo(() => {
    return offerings.find((o) => o.id === selectedOfferingId) ?? null;
  }, [offerings, selectedOfferingId]);

  return (
    <PageShell>
      <div className="space-y-section">
        <PageHeader
          kicker="Coordinator workspace"
          title="Course offerings and slots"
          description="Select a chosen course to inspect its available lecture, tutorial, and lab slots with remaining capacities for the active term."
        />

        {termsStatus === "error" ? (
          <Alert tone="error" title="Unable to load academic terms">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span>{termsError}</span>
              <SecondaryButton size="sm" onClick={handleRetry}>
                Retry
              </SecondaryButton>
            </div>
          </Alert>
        ) : null}

        {/* Term and Course Selection Filter Bar */}
        <section aria-labelledby="selection-filter-heading" className="space-y-4">
          <SectionHeading
            id="selection-filter-heading"
            title="Term & course selection"
            description="Choose an academic term and select a course offering to view its slots and remaining capacities."
          />

          <div className="flex flex-col gap-4 rounded-md border border-hairline bg-surface-soft p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center lg:w-auto">
              <div className="w-full sm:w-80">
                <DropDown
                  label="Academic term"
                  placeholder="Select academic term"
                  options={termOptions}
                  value={selectedTermId}
                  onChange={(e) => setSelectedTermId(e.target.value)}
                  disabled={termsStatus !== "ready" || terms.length === 0}
                />
              </div>

              {offerings.length > 0 ? (
                <div className="w-full sm:w-80">
                  <DropDown
                    label="Chosen course"
                    placeholder="Select a course offering"
                    options={offerings.map((o) => ({
                      label: `${o.courseCode} (${o.totalCapacity - o.totalAssigned} seats free)`,
                      value: o.id,
                    }))}
                    value={selectedOfferingId}
                    onChange={(e) => setSelectedOfferingId(e.target.value)}
                  />
                </div>
              ) : null}
            </div>

            {offeringsStatus === "ready" ? (
              <div className="whitespace-nowrap text-sm text-muted">
                Showing <span className="font-medium text-ink">{offerings.length}</span> published {offerings.length === 1 ? "course offering" : "course offerings"}
              </div>
            ) : null}
          </div>
        </section>

        {/* Course Offerings Quick-Picker Cards */}
        {offeringsStatus === "loading" ? (
          <Alert tone="neutral">Loading course offerings…</Alert>
        ) : offeringsStatus === "error" ? (
          <Alert tone="error" title="Unable to load course offerings">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span>{offeringsError}</span>
              <SecondaryButton size="sm" onClick={handleRetry}>
                Retry
              </SecondaryButton>
            </div>
          </Alert>
        ) : offerings.length === 0 ? (
          <EmptyState
            title="No course offerings found"
          >
            No published course offerings are available for {currentTerm ? `${formatSeason(currentTerm.season)} ${currentTerm.academicYear}` : "the selected term"}.
          </EmptyState>
        ) : (
          <section aria-labelledby="course-offerings-list-heading" className="space-y-4">
            <SectionHeading
              id="course-offerings-list-heading"
              title="Available courses in term"
              count={offerings.length}
              description="Click any course below to inspect all its lecture, tutorial, and lab slots."
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {offerings.map((offering) => {
                const isSelected = offering.id === selectedOfferingId;
                const freeSeats = Math.max(0, offering.totalCapacity - offering.totalAssigned);
                return (
                  <SelectableTile
                    key={offering.id}
                    selected={isSelected}
                    onClick={() => setSelectedOfferingId(offering.id)}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-title-md font-medium text-ink">
                        {offering.courseCode}
                      </span>
                      <StatusBadge tone={freeSeats > 0 ? "success" : "neutral"} dot>
                        {freeSeats > 0 ? `${freeSeats} free` : "Full"}
                      </StatusBadge>
                    </span>

                    <span className="mt-2 flex items-center justify-between text-sm text-muted">
                      <span>{offering.totalSlots} slots</span>
                      <span>
                        <span className="font-medium text-ink">{freeSeats}</span> / {offering.totalCapacity} seats
                      </span>
                    </span>
                  </SelectableTile>
                );
              })}
            </div>
          </section>
        )}

        {/* Requirement 75: Course Slots Viewer with remaining capacities */}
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
                <section aria-labelledby="slots-detail-heading" className="space-y-4 pt-2">
                  <SectionHeading
                    id="slots-detail-heading"
                    title={`Timetable slots & capacities: ${selectedOffering?.courseCode || ""}`}
                    description="Inspect available lecture, tutorial, and lab meeting times, group numbers, rooms, and remaining seat counts."
                  />

                  <CourseSlotsViewer
                    key={`slots-viewer-${reloadToken}`}
                    offeringId={selectedOfferingId}
                    onRefresh={handleRetry}
                  />
                </section>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </PageShell>
  );
}
