"use client";

import React, { useState, useEffect, useMemo, useId } from "react";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import CourseSlotAssignmentForm from "@/components/course-offerings/courseSlotAssignmentForm";
import type {
  CourseSlotsCapacityResponse,
  CourseSlotCapacityDetail,
} from "@/types/courseOffering.types";
import type { SlotType } from "@/constants";
import { formatSeason } from "@/utils/format.utils";
import { cx } from "@/utils/classNames";

export interface CourseSlotsViewerProps {
  offeringId?: string;
  termId?: string;
  courseCode?: string;
  studentId?: string;
  initialData?: CourseSlotsCapacityResponse | null;
  className?: string;
  onRefresh?: () => void;
}

type SlotFilterType = "all" | SlotType;

export default function CourseSlotsViewer({
  offeringId,
  termId,
  courseCode,
  studentId,
  initialData,
  className = "",
  onRefresh,
}: CourseSlotsViewerProps) {
  const [data, setData] = useState<CourseSlotsCapacityResponse | null>(initialData ?? null);
  const [isLoading, setIsLoading] = useState<boolean>(!initialData && Boolean(offeringId || (termId && courseCode)));
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState<number>(0);
  const [fadeState, setFadeState] = useState<"visible" | "fading-out">("visible");
  const targetKey = `${offeringId || ""}:${termId || ""}:${courseCode || ""}`;
  const [currentKey, setCurrentKey] = useState<string>(targetKey);

  // When course selection changes while data exists, transition to fade-out during render
  if (targetKey !== currentKey) {
    setCurrentKey(targetKey);
    if (data) {
      setFadeState("fading-out");
    }
  }

  const [typeFilter, setTypeFilter] = useState<SlotFilterType>("all");
  const [availableOnly, setAvailableOnly] = useState<boolean>(false);

  const filterGroupId = useId();

  useEffect(() => {
    // If initialData is supplied and no reload was requested, skip fetch
    if (initialData && reloadToken === 0) return;

    if (!offeringId && (!termId || !courseCode)) {
      return;
    }

    let isCancelled = false;
    let inTimer: NodeJS.Timeout | null = null;

    const endpoint = offeringId
      ? `/api/course-offerings/${encodeURIComponent(offeringId)}/slots`
      : `/api/course-offerings/slots?termId=${encodeURIComponent(termId!)}&courseCode=${encodeURIComponent(courseCode!)}`;

    // Allow 200ms for fade-out to finish smoothly before swapping data
    const fadeOutDelay = new Promise<void>((resolve) => {
      setTimeout(resolve, 200);
    });

    const fetchPromise = fetch(endpoint, { cache: "no-store", credentials: "same-origin" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || "Unable to load course slots.");
        }
        return json.data as CourseSlotsCapacityResponse;
      });

    Promise.all([fetchPromise, fadeOutDelay])
      .then(([newData]) => {
        if (isCancelled) return;
        setData(newData);
        setTypeFilter("all");
        setAvailableOnly(false);
        setError(null);
        setIsLoading(false);

        // Trigger smooth fade-in once new data is mounted at opacity 0
        inTimer = setTimeout(() => {
          if (!isCancelled) {
            setFadeState("visible");
          }
        }, 40);
      })
      .catch((err: unknown) => {
        if (isCancelled) return;
        setError(err instanceof Error ? err.message : "Unable to load course slots.");
        setIsLoading(false);
        setFadeState("visible");
      });

    return () => {
      isCancelled = true;
      if (inTimer) clearTimeout(inTimer);
    };
  }, [offeringId, termId, courseCode, reloadToken, initialData]);

  const handleRetry = () => {
    setReloadToken((prev) => prev + 1);
    if (onRefresh) onRefresh();
  };

  const filteredSlots = useMemo(() => {
    if (!data?.slots) return [];
    return data.slots.filter((slot) => {
      if (typeFilter !== "all" && slot.type !== typeFilter) return false;
      if (availableOnly && !slot.hasRemainingCapacity) return false;
      return true;
    });
  }, [data, typeFilter, availableOnly]);

  if (isLoading && !data) {
    return <Alert tone="neutral">Loading available course slots with remaining capacities…</Alert>;
  }

  if (error && !data) {
    return (
      <Alert tone="error" title="Unable to load course slots">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span>{error}</span>
          <SecondaryButton size="sm" onClick={handleRetry}>
            Retry
          </SecondaryButton>
        </div>
      </Alert>
    );
  }

  if (!data) {
    return (
      <EmptyState title="No course selected">
        Select a course offering above to view its available lecture, tutorial, and lab slots with remaining capacities.
      </EmptyState>
    );
  }

  const { summary } = data;
  const displayTerm = `${formatSeason(data.season)} ${data.academicYear}`;
  const instructorsText =
    data.instructors && data.instructors.length > 0
      ? data.instructors.join(", ")
      : "No instructors assigned";
  const cohortsText =
    data.eligibleCohorts && data.eligibleCohorts.length > 0
      ? data.eligibleCohorts
          .map((c) => `${c.major} (Sem ${c.semester})`)
          .join(", ")
      : "All cohorts";

  const effectiveTermId = termId || data.termId;

  return (
    <div
      className={cx(
        "space-y-6 rounded-md border border-hairline bg-canvas p-6 transition-all duration-[var(--motion-slow)] ease-[var(--motion-ease)]",
        fadeState === "fading-out"
          ? "opacity-0 -translate-y-1 duration-[var(--motion-standard)] ease-[var(--motion-ease)] pointer-events-none"
          : "opacity-100 translate-y-0 duration-[var(--motion-slow)] ease-[var(--motion-ease)]",
        className
      )}
    >
      {error ? (
        <Alert tone="error" title="Unable to refresh course slots">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            <SecondaryButton size="sm" onClick={handleRetry}>
              Retry
            </SecondaryButton>
          </div>
        </Alert>
      ) : null}
      {/* Header and metadata */}
      <div className="flex flex-col gap-4 border-b border-hairline pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-title-md font-normal text-ink">
              {data.courseCode}
              {data.courseTitle ? ` · ${data.courseTitle}` : ""}
            </h3>
            <StatusBadge tone={data.isPublished ? "success" : "neutral"} dot>
              {data.isPublished ? "Published" : "Draft"}
            </StatusBadge>
            {data.creditHours !== undefined ? (
              <StatusBadge tone="neutral">
                {data.creditHours} {data.creditHours === 1 ? "credit hour" : "credit hours"}
              </StatusBadge>
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-body">
            <div>
              <span className="text-muted">Academic term: </span>
              <span className="text-ink">{displayTerm}</span>
            </div>
            <div>
              <span className="text-muted">Instructors: </span>
              <span className="text-ink">{instructorsText}</span>
            </div>
            <div>
              <span className="text-muted">Cohorts: </span>
              <span className="text-ink">{cohortsText}</span>
            </div>
          </div>
        </div>

        {/* Capacity summary pill */}
        <div className="shrink-0 rounded-md border border-hairline bg-surface-soft p-3 text-right sm:text-left">
          <div className="text-caption text-muted">Total seats remaining</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-title-md font-medium text-ink">
              {summary.totalRemainingCapacity}
            </span>
            <span className="text-sm text-muted">/ {summary.totalMaxCapacity} seats free</span>
          </div>
          <div className="mt-1 text-sm text-muted">
            {summary.totalAssignedCount} students assigned
          </div>
        </div>
      </div>

      {/* Requirement 76: Slot Assignment Form for Staff Workspace */}
      {studentId && effectiveTermId ? (
        <CourseSlotAssignmentForm
          studentId={studentId}
          termId={effectiveTermId}
          courseCode={data.courseCode}
          courseTitle={data.courseTitle}
          slots={data.slots}
          onAssigned={handleRetry}
        />
      ) : null}

      {/* Overview capacity cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-md border border-hairline bg-surface-soft p-4">
          <div className="text-caption text-muted">Lectures</div>
          <div className="mt-1 text-title-md font-medium text-ink">
            {summary.lectureSlotCount}
          </div>
          <div className="text-sm text-muted">slots configured</div>
        </div>

        <div className="rounded-md border border-hairline bg-surface-soft p-4">
          <div className="text-caption text-muted">Tutorials</div>
          <div className="mt-1 text-title-md font-medium text-ink">
            {summary.tutorialSlotCount}
          </div>
          <div className="text-sm text-muted">slots configured</div>
        </div>

        <div className="rounded-md border border-hairline bg-surface-soft p-4">
          <div className="text-caption text-muted">Labs</div>
          <div className="mt-1 text-title-md font-medium text-ink">
            {summary.labSlotCount}
          </div>
          <div className="text-sm text-muted">slots configured</div>
        </div>

        <div className="rounded-md border border-hairline bg-surface-soft p-4">
          <div className="text-caption text-muted">Available slots</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-title-md font-medium text-ink">
              {summary.availableSlotsCount}
            </span>
            <span className="text-sm text-muted">/ {summary.totalSlots}</span>
          </div>
          <div className="text-sm text-muted">
            {summary.fullSlotsCount > 0 ? `${summary.fullSlotsCount} fully booked` : "None fully booked"}
          </div>
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-col gap-4 rounded-md border border-hairline bg-surface-soft p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted" id={filterGroupId}>Component:</span>
          <ChipGroup framed={false} role="group" aria-labelledby={filterGroupId}>
            <FilterChip
              selected={typeFilter === "all"}
              aria-pressed={typeFilter === "all"}
              onClick={() => setTypeFilter("all")}
            >
              All slots ({summary.totalSlots})
            </FilterChip>
            <FilterChip
              selected={typeFilter === "lecture"}
              aria-pressed={typeFilter === "lecture"}
              onClick={() => setTypeFilter("lecture")}
            >
              Lectures ({summary.lectureSlotCount})
            </FilterChip>
            <FilterChip
              selected={typeFilter === "tutorial"}
              aria-pressed={typeFilter === "tutorial"}
              onClick={() => setTypeFilter("tutorial")}
            >
              Tutorials ({summary.tutorialSlotCount})
            </FilterChip>
            <FilterChip
              selected={typeFilter === "lab"}
              aria-pressed={typeFilter === "lab"}
              onClick={() => setTypeFilter("lab")}
            >
              Labs ({summary.labSlotCount})
            </FilterChip>
          </ChipGroup>
        </div>

        <div className="flex items-center gap-2">
          <FilterChip
            selected={availableOnly}
            aria-pressed={availableOnly}
            onClick={() => setAvailableOnly(!availableOnly)}
          >
            Seats free only ({summary.availableSlotsCount})
          </FilterChip>

          <SecondaryButton size="sm" onClick={handleRetry}>
            Refresh
          </SecondaryButton>
        </div>
      </div>

      {/* Slots List / Grid */}
      {filteredSlots.length === 0 ? (
        <EmptyState
          title={
            availableOnly
              ? "No slots with free seats"
              : "No slots found for this filter"
          }
          action={
            typeFilter !== "all" || availableOnly ? (
              <SecondaryButton
                size="sm"
                onClick={() => {
                  setTypeFilter("all");
                  setAvailableOnly(false);
                }}
              >
                Clear filters
              </SecondaryButton>
            ) : undefined
          }
        >
          {availableOnly
            ? "Every slot in this category is currently at maximum capacity."
            : "No slots match the selected component type."}
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredSlots.map((slot: CourseSlotCapacityDetail) => {
            const hasSeats = slot.remainingCapacity > 0;
            return (
              <div
                key={slot.slotId}
                className="flex flex-col justify-between rounded-md border border-hairline bg-canvas p-4 transition-colors text-left"
              >
                <div>
                  {/* Slot Top Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <SlotTypeBadge type={slot.type} />
                      <span className="font-medium text-ink">Group {slot.groupNumber}</span>
                    </div>

                    <StatusBadge tone={hasSeats ? "success" : "neutral"} dot>
                      {hasSeats ? `${slot.remainingCapacity} free` : "Full (0 seats)"}
                    </StatusBadge>
                  </div>

                  {/* Timetable and Room Details */}
                  <div className="mt-3 space-y-1 text-sm">
                    <div className="text-ink">
                      <span className="font-normal">{slot.day}</span>
                      <span className="mx-1 text-muted" aria-hidden="true">·</span>
                      <span className="text-muted">{slot.startTime} – {slot.endTime}</span>
                    </div>
                    <div className="text-muted">
                      Room: <span className="text-ink font-medium">{slot.room}</span>
                    </div>
                  </div>
                </div>

                {/* Capacity and Utilization Breakdown */}
                <div className="mt-4 border-t border-hairline pt-3">
                  <div className="flex items-center justify-between text-caption">
                    <span className="text-muted">Capacity</span>
                    <span className="font-medium text-ink">
                      {slot.assignedCount} / {slot.maxCapacity} assigned
                    </span>
                  </div>

                  {/* Capacity Bar */}
                  <div
                    role="progressbar"
                    aria-label={`Seat utilization for ${slot.type} group ${slot.groupNumber}`}
                    aria-valuenow={slot.assignedCount}
                    aria-valuemin={0}
                    aria-valuemax={slot.maxCapacity}
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface-soft"
                  >
                    <div
                      className={cx(
                        "h-full transition-all duration-[var(--motion-slow)]",
                        hasSeats ? "bg-success" : "bg-border-strong"
                      )}
                      style={{ width: `${Math.min(100, slot.utilizationPercent)}%` }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-sm">
                    <span className="text-muted text-sm">
                      Utilization: <span className="text-ink">{slot.utilizationPercent}%</span>
                    </span>
                    <span
                      className={cx(
                        "font-medium text-sm",
                        hasSeats ? "text-success" : "text-muted"
                      )}
                    >
                      {slot.remainingCapacity} seats left
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
