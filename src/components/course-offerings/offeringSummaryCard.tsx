"use client";

import React, { useState, useMemo, useId } from "react";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import DisclosureButton from "@/components/ui/disclosureButton";
import StatusBadge from "@/components/ui/statusBadge";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import OfferingDeleteControl from "@/components/course-offerings/offeringDeleteControl";
import type { ICourseOffering, ISlot } from "@/types/courseOffering.types";
import type { SlotType } from "@/constants";
import { cx } from "@/utils/classNames";
import { formatSeason } from "@/utils/format.utils";

export interface OfferingSummaryCardProps {
    offering: ICourseOffering;
    isExpanded?: boolean;
    isSelected?: boolean;
    onToggle?: () => void;
    onSelect?: (offering: ICourseOffering) => void;
    termName?: string;
    onEdit?: (offering: ICourseOffering) => void;
    onDelete?: (offeringId: string) => Promise<void> | void;
    isDeleting?: boolean;
    deleteError?: string | null;
    className?: string;
    /** "row" renders as one row of a shared table (see OFFERING_ROW_COLUMNS) instead of a standalone card. */
    variant?: "card" | "row";
}

/** Column template shared by the table header and every offering row. */
export const OFFERING_ROW_COLUMNS = "grid grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,1.5fr)_5rem_7rem_2rem] items-center gap-4";

function ChevronDownIcon({ className = "h-4 w-4" }: { className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M5 7.5L10 12.5L15 7.5" />
        </svg>
    );
}

/**
 * Course offering summary that expands in place to show details,
 * management actions (Edit, Delete), and timetable slots with remaining capacity.
 * Requirement 23 & 75: Select a course offering and inspect its lecture, tutorial,
 * and lab slots with real-time remaining capacities.
 */
export default function OfferingSummaryCard({
    offering,
    isExpanded: isExpandedProp,
    isSelected: isSelectedProp,
    onToggle,
    onSelect,
    termName,
    onEdit,
    onDelete,
    isDeleting = false,
    deleteError = null,
    className = "",
    variant = "card",
}: OfferingSummaryCardProps) {
    const isExpanded = isExpandedProp ?? isSelectedProp ?? false;
    const detailsId = useId();
    const filterId = useId();

    const [slotTypeFilter, setSlotTypeFilter] = useState<"all" | SlotType>("all");
    const [availableOnly, setAvailableOnly] = useState<boolean>(false);

    const offeringId = offering
        ? String(offering._id || (offering as { id?: string }).id || "")
        : "";

    const totalSlots = offering.slots?.length ?? 0;
    const totalCapacity = offering.slots?.reduce((sum, s) => sum + (s.maxCapacity ?? 0), 0) ?? 0;
    const totalAssigned = offering.slots?.reduce((sum, s) => sum + (s.assignedCount ?? 0), 0) ?? 0;
    const totalRemaining = offering.slots?.reduce((sum, s) => sum + (s.remainingCapacity ?? 0), 0) ?? 0;

    const lectureCount = offering.slots?.filter((s) => s.type === "lecture").length ?? 0;
    const tutorialCount = offering.slots?.filter((s) => s.type === "tutorial").length ?? 0;
    const labCount = offering.slots?.filter((s) => s.type === "lab").length ?? 0;
    const availableSlotsCount = offering.slots?.filter((s) => (s.remainingCapacity ?? 0) > 0).length ?? 0;

    const instructorsText =
        offering.instructors && offering.instructors.length > 0
            ? offering.instructors.join(", ")
            : "No instructors assigned";

    const cohortsText =
        offering.eligibleCohorts && offering.eligibleCohorts.length > 0
            ? offering.eligibleCohorts
                .map((c) => `${c.major} (Semester ${c.semester})`)
                .join(", ")
            : "All majors";

    const displayTerm = termName ?? `${formatSeason(offering.season)} ${offering.academicYear}`;

    const handleHeaderClick = () => {
        if (onToggle) {
            onToggle();
        } else if (onSelect) {
            onSelect(offering);
        }
    };

    const visibleSlots = useMemo(() => {
        if (!offering.slots) return [];
        return offering.slots.filter((slot) => {
            if (slotTypeFilter !== "all" && slot.type !== slotTypeFilter) return false;
            if (availableOnly && (slot.remainingCapacity ?? 0) <= 0) return false;
            return true;
        });
    }, [offering.slots, slotTypeFilter, availableOnly]);

    const isRow = variant === "row";
    const rowHeader = (
        <div
            className={cx(OFFERING_ROW_COLUMNS, "cursor-pointer px-4 py-3.5 text-sm transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover", isExpanded && "bg-surface-hover")}
            onClick={(event) => {
                if ((event.target as HTMLElement).closest("button, a")) return;
                handleHeaderClick();
            }}
        >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
                <h3 className="font-semibold text-ink">
                    <DisclosureButton expanded={isExpanded} controls={detailsId} onClick={handleHeaderClick}>
                        {offering.courseCode}
                    </DisclosureButton>
                </h3>
                <StatusBadge tone={offering.isPublished ? "success" : "neutral"} dot>
                    {offering.isPublished ? "Published" : "Draft"}
                </StatusBadge>
            </div>
            <p className="min-w-0 truncate text-body" title={instructorsText}>{instructorsText}</p>
            <p className="min-w-0 truncate text-body" title={cohortsText}>{cohortsText}</p>
            <p className="tabular-nums text-body">{totalSlots}</p>
            <p className="tabular-nums text-body"><span className="font-medium text-ink">{totalRemaining}</span> / {totalCapacity}</p>
            <span aria-hidden="true" className={cx("flex h-8 w-8 items-center justify-center rounded-full text-muted transition-transform duration-[var(--motion-standard)]", isExpanded && "rotate-180 text-ink")}>
                <ChevronDownIcon className="h-4 w-4" />
            </span>
        </div>
    );

    return (
        <div
            className={isRow ? cx("w-full text-left", className) : cx(
                "w-full rounded-md border text-left transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)] overflow-hidden",
                isExpanded
                    ? "border-border-strong bg-surface-soft"
                    : "border-hairline bg-canvas active:bg-surface-soft",
                className
            )}
        >
            {isRow ? rowHeader : null}
            {/* Header / Clickable summary row */}
            {isRow ? null : <div className="relative p-4 cursor-pointer select-none">
                <div className="flex items-start justify-between gap-4 mb-2">
                    <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-title-md font-normal text-ink">
                            <DisclosureButton expanded={isExpanded} controls={detailsId} onClick={handleHeaderClick}>
                                {offering.courseCode}
                            </DisclosureButton>
                        </h3>
                        <StatusBadge tone={offering.isPublished ? "success" : "neutral"} dot>
                            {offering.isPublished ? "Published" : "Draft"}
                        </StatusBadge>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <span aria-hidden="true" className="hidden sm:inline-block text-sm text-muted">
                            {isExpanded ? "Hide details" : "Show details"}
                        </span>
                        <div
                            className={cx(
                                "flex items-center justify-center w-8 h-8 rounded-full border border-hairline bg-surface-soft text-muted transition-transform duration-[var(--motion-standard)]",
                                isExpanded && "rotate-180 bg-canvas text-ink border-border-strong"
                            )}
                            aria-hidden="true"
                        >
                            <ChevronDownIcon className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                {/* Summary details */}
                <div className="text-sm text-body mb-1">
                    <span className="text-muted font-normal">Instructors: </span>
                    <span className="font-normal text-ink">{instructorsText}</span>
                </div>

                <div className="text-sm text-body mb-3">
                    <span className="text-muted font-normal">Eligible cohorts: </span>
                    <span className="font-normal text-ink">{cohortsText}</span>
                </div>

                <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className="text-muted text-sm">
                        {totalSlots} {totalSlots === 1 ? "timetable slot" : "timetable slots"}
                    </span>
                    <div className="text-sm text-muted">
                        <span className="font-medium text-ink">{totalRemaining}</span> / {totalCapacity} seats free
                        {totalAssigned > 0 ? ` (${totalAssigned} assigned)` : ""}
                    </div>
                </div>
            </div>}

            {/* Smoothly animated expandable details section */}
            <div
                id={detailsId}
                inert={!isExpanded}
                className={`
                    grid transition-all
                    ${isExpanded
                        ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
                        : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
                    }
                `}
            >
                <div className="overflow-hidden">
                    <div
                        className={`
                            border-t border-hairline bg-canvas p-6 space-y-6 transition-opacity
                            ${isExpanded ? "opacity-100 duration-[var(--motion-standard)]" : "opacity-0 duration-[var(--motion-standard)]"}
                        `}
                    >
                        {deleteError ? (
                            <Alert tone="error">{deleteError}</Alert>
                        ) : null}

                        <h4 className="text-base font-medium text-ink">
                            Offering details and management
                        </h4>

                        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                                <dt className="text-caption text-muted">Academic term</dt>
                                <dd className="mt-1 text-sm font-medium text-ink">{displayTerm}</dd>
                            </div>
                            <div>
                                <dt className="text-caption text-muted">Eligible cohorts</dt>
                                <dd className="mt-1 text-sm font-medium text-ink">{cohortsText}</dd>
                            </div>
                            <div>
                                <dt className="text-caption text-muted">Assigned faculty</dt>
                                <dd className="mt-1 text-sm font-medium text-ink">{instructorsText}</dd>
                            </div>
                            <div>
                                <dt className="text-caption text-muted">Seats and enrollment</dt>
                                <dd className="mt-1 text-sm font-medium text-ink">
                                    {totalRemaining} free / {totalCapacity} total ({totalAssigned} assigned)
                                </dd>
                            </div>
                        </dl>

                        {/* Timetable slots and remaining capacities (Requirement 75) */}
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <h4 className="text-base font-medium text-ink">
                                    Timetable slots & remaining capacities
                                </h4>
                                <span className="text-caption text-muted">
                                    {totalSlots} {totalSlots === 1 ? "slot" : "slots"} configured · {totalRemaining} seats free
                                </span>
                            </div>

                            {/* Slot Component & Availability Filter Bar */}
                            {totalSlots > 0 ? (
                                <div className="flex flex-col gap-3 rounded-md border border-hairline bg-surface-soft p-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm text-muted" id={filterId}>Show:</span>
                                        <ChipGroup framed={false} role="group" aria-labelledby={filterId}>
                                            <FilterChip
                                                selected={slotTypeFilter === "all"}
                                                aria-pressed={slotTypeFilter === "all"}
                                                onClick={() => setSlotTypeFilter("all")}
                                            >
                                                All ({totalSlots})
                                            </FilterChip>
                                            <FilterChip
                                                selected={slotTypeFilter === "lecture"}
                                                aria-pressed={slotTypeFilter === "lecture"}
                                                onClick={() => setSlotTypeFilter("lecture")}
                                            >
                                                Lectures ({lectureCount})
                                            </FilterChip>
                                            <FilterChip
                                                selected={slotTypeFilter === "tutorial"}
                                                aria-pressed={slotTypeFilter === "tutorial"}
                                                onClick={() => setSlotTypeFilter("tutorial")}
                                            >
                                                Tutorials ({tutorialCount})
                                            </FilterChip>
                                            <FilterChip
                                                selected={slotTypeFilter === "lab"}
                                                aria-pressed={slotTypeFilter === "lab"}
                                                onClick={() => setSlotTypeFilter("lab")}
                                            >
                                                Labs ({labCount})
                                            </FilterChip>
                                        </ChipGroup>
                                    </div>

                                    <div>
                                        <FilterChip
                                            selected={availableOnly}
                                            aria-pressed={availableOnly}
                                            onClick={() => setAvailableOnly(!availableOnly)}
                                        >
                                            Seats free only ({availableSlotsCount})
                                        </FilterChip>
                                    </div>
                                </div>
                            ) : null}

                            {!offering.slots || offering.slots.length === 0 ? (
                                <EmptyState>
                                    No timetable slots configured for this course offering.
                                </EmptyState>
                            ) : visibleSlots.length === 0 ? (
                                <EmptyState
                                    title="No slots match your filter"
                                    action={
                                        <SecondaryButton
                                            size="sm"
                                            onClick={() => {
                                                setSlotTypeFilter("all");
                                                setAvailableOnly(false);
                                            }}
                                        >
                                            Reset filters
                                        </SecondaryButton>
                                    }
                                >
                                    {availableOnly
                                        ? "Every slot in this category is at maximum capacity."
                                        : "No slots configured for the selected slot type."}
                                </EmptyState>
                            ) : (
                                <ul className="space-y-2">
                                    {visibleSlots.map((slot: ISlot) => {
                                        const remaining = slot.remainingCapacity ?? (slot.maxCapacity - (slot.assignedCount || 0));
                                        const hasSeats = remaining > 0;
                                        return (
                                            <li
                                                key={slot.slotId}
                                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-md border border-hairline bg-canvas text-left text-sm"
                                            >
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <SlotTypeBadge type={slot.type} dot />
                                                    <span className="font-medium text-ink">Group {slot.groupNumber}</span>
                                                    <span className="text-muted" aria-hidden="true">·</span>
                                                    <span className="text-ink">{slot.day}</span>
                                                    <span className="text-muted" aria-hidden="true">·</span>
                                                    <span className="text-muted">{slot.startTime} – {slot.endTime}</span>
                                                    <span className="text-muted" aria-hidden="true">·</span>
                                                    <span className="text-ink font-medium">Room {slot.room}</span>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-4 text-sm shrink-0">
                                                    <div>
                                                        <span className="text-muted">Max: </span>
                                                        <span className="font-medium text-ink">{slot.maxCapacity}</span>
                                                    </div>
                                                    <div>
                                                        <span className="text-muted">Assigned: </span>
                                                        <span className="font-medium text-ink">{slot.assignedCount || 0}</span>
                                                    </div>
                                                    <div>
                                                        <span className="text-muted">Remaining: </span>
                                                        <span className="font-medium text-ink">{remaining}</span>
                                                    </div>
                                                    <StatusBadge tone={hasSeats ? "success" : "neutral"} dot>
                                                        {hasSeats ? `${remaining} free` : "Full"}
                                                    </StatusBadge>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>

                        {onEdit || (onDelete && offeringId) ? (
                            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-hairline pt-4">
                                {onEdit ? (
                                    <SecondaryButton
                                        size="md"
                                        onClick={() => onEdit(offering)}
                                        disabled={isDeleting}
                                    >
                                        Edit offering
                                    </SecondaryButton>
                                ) : null}

                                {onDelete && offeringId ? (
                                    <OfferingDeleteControl
                                        onConfirm={() => onDelete(offeringId)}
                                        assignedCount={totalAssigned}
                                        isDeleting={isDeleting}
                                    />
                                ) : null}
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    );
}

export { OfferingSummaryCard };
