"use client";

import React from "react";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import OfferingDeleteControl from "@/components/course-offerings/offeringDeleteControl";
import type { ICourseOffering } from "@/types/courseOffering.types";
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
}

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
 * management actions (Edit, Delete), and timetable slots.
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
}: OfferingSummaryCardProps) {
    const isExpanded = isExpandedProp ?? isSelectedProp ?? false;

    const offeringId = offering
        ? String(offering._id || (offering as { id?: string }).id || "")
        : "";

    const totalSlots = offering.slots?.length ?? 0;
    const totalCapacity = offering.slots?.reduce((sum, s) => sum + (s.maxCapacity ?? 0), 0) ?? 0;
    const totalAssigned = offering.slots?.reduce((sum, s) => sum + (s.assignedCount ?? 0), 0) ?? 0;
    const totalRemaining = offering.slots?.reduce((sum, s) => sum + (s.remainingCapacity ?? 0), 0) ?? 0;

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

    return (
        <div
            className={cx(
                "w-full rounded-md border text-left transition-colors duration-150 ease-out overflow-hidden",
                isExpanded
                    ? "border-border-strong bg-surface-soft"
                    : "border-hairline bg-canvas active:bg-surface-soft",
                className
            )}
        >
            {/* Header / Clickable summary row */}
            <div
                role="button"
                tabIndex={0}
                onClick={handleHeaderClick}
                onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleHeaderClick();
                    }
                }}
                aria-expanded={isExpanded}
                className="p-4 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border"
            >
                <div className="flex items-start justify-between gap-4 mb-2">
                    <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-title-md font-normal text-ink">
                            {offering.courseCode}
                        </h3>
                        <StatusBadge tone={offering.isPublished ? "success" : "neutral"} dot>
                            {offering.isPublished ? "Published" : "Draft"}
                        </StatusBadge>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden sm:inline-block text-sm text-muted">
                            {isExpanded ? "Hide details" : "Show details"}
                        </span>
                        <div
                            className={cx(
                                "flex items-center justify-center w-8 h-8 rounded-full border border-hairline bg-surface-soft text-muted transition-transform duration-200",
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
            </div>

            {/* Smoothly animated expandable details section */}
            <div
                inert={!isExpanded}
                className={`
                    grid transition-all
                    ${isExpanded
                        ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-500 ease-out"
                        : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-500 ease-in-out"
                    }
                `}
            >
                <div className="overflow-hidden">
                    <div
                        className={`
                            border-t border-hairline bg-canvas p-6 space-y-6 transition-opacity
                            ${isExpanded ? "opacity-100 duration-500" : "opacity-0 duration-500"}
                        `}
                    >
                        {deleteError ? (
                            <Alert tone="error">{deleteError}</Alert>
                        ) : null}

                        {/* Actions toolbar */}
                        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-hairline">
                            <h4 className="text-base font-medium text-ink">
                                Offering details and management
                            </h4>

                            <div className="flex flex-wrap items-center gap-2">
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
                        </div>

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

                        {/* Timetable slots */}
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <h4 className="text-base font-medium text-ink">
                                    Timetable slots
                                </h4>
                                <span className="text-caption text-muted">
                                    {totalSlots} {totalSlots === 1 ? "slot" : "slots"} configured
                                </span>
                            </div>

                            {!offering.slots || offering.slots.length === 0 ? (
                                <EmptyState>
                                    No timetable slots configured for this course offering.
                                </EmptyState>
                            ) : (
                                <ul className="space-y-2">
                                    {offering.slots.map((slot) => (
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
                                                    <span className="text-muted">Remaining: </span>
                                                    <span className="font-medium text-ink">{slot.remainingCapacity}</span>
                                                </div>
                                                {(slot.assignedCount ?? 0) > 0 ? (
                                                    <StatusBadge tone="neutral">
                                                        {slot.assignedCount} assigned
                                                    </StatusBadge>
                                                ) : null}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        <div className="flex justify-end">
                            <SecondaryButton size="md" onClick={handleHeaderClick}>
                                Collapse details
                            </SecondaryButton>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export { OfferingSummaryCard };
