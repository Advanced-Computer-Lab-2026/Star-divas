"use client";

import React, { useState } from "react";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import type { ICourseOffering } from "@/types/courseOffering.types";
import { cx } from "@/utils/classNames";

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

function DetailItem({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div>
            <span className="block text-caption text-muted mb-1">{label}</span>
            {children}
        </div>
    );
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
 * OfferingSummaryCard Component strictly adhering to docs/DESIGN.md:
 * - Card displaying a course offering summary with in-place expandable details.
 * - Flat card with hairline border and 10px radius (rounded-md).
 * - Click anywhere on header to toggle expanded details.
 * - Displays course code, instructors, cohorts, publication status, capacity stats,
 *   management actions (Edit, Delete), and timetable slots when expanded.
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
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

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
                .map((c) => `${c.major} (Sem ${c.semester})`)
                .join(", ")
            : "All majors";

    const displayTerm = termName ?? `${offering.season} ${offering.academicYear}`;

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
                    ? "border-border-strong bg-canvas shadow-xs"
                    : "border-hairline bg-canvas hover:border-border-strong/60 active:bg-surface-soft",
                className
            )}
        >
            {/* Header / Clickable summary row */}
            <div
                role="button"
                tabIndex={0}
                onClick={handleHeaderClick}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleHeaderClick();
                    }
                }}
                aria-expanded={isExpanded}
                className="p-5 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border"
            >
                <div className="flex items-start justify-between gap-4 mb-2">
                    <div className="flex flex-wrap items-center gap-3">
                        <h3 className="text-lg font-medium text-ink">
                            {offering.courseCode}
                        </h3>
                        <StatusBadge tone={offering.isPublished ? "success" : "neutral"} dot>
                            {offering.isPublished ? "Published" : "Draft"}
                        </StatusBadge>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                        <span className="hidden sm:inline-block text-xs font-medium text-muted">
                            {isExpanded ? "Click to collapse" : "Click to view details"}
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
                            border-t border-hairline bg-surface-soft/40 p-5 sm:p-6 space-y-6 transition-opacity
                            ${isExpanded ? "opacity-100 duration-500" : "opacity-0 duration-500"}
                        `}
                    >
                        {deleteError ? (
                            <Alert tone="error">{deleteError}</Alert>
                        ) : null}

                        {/* Actions Toolbar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-hairline">
                            <div>
                                <span className="text-xs uppercase tracking-wider font-semibold text-muted">
                                    Offering Details & Management
                                </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                {onEdit ? (
                                    <SecondaryButton
                                        size="sm"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setIsConfirmingDelete(false);
                                            onEdit(offering);
                                        }}
                                        disabled={isDeleting}
                                    >
                                        Edit offering
                                    </SecondaryButton>
                                ) : null}

                                {onDelete && offeringId ? (
                                    isConfirmingDelete ? (
                                        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                            <SecondaryButton
                                                size="sm"
                                                tone="danger"
                                                onClick={() => {
                                                    setIsConfirmingDelete(false);
                                                    onDelete(offeringId);
                                                }}
                                                disabled={isDeleting}
                                            >
                                                {isDeleting ? "Deleting..." : "Confirm delete"}
                                            </SecondaryButton>
                                            <SecondaryButton
                                                size="sm"
                                                onClick={() => setIsConfirmingDelete(false)}
                                                disabled={isDeleting}
                                            >
                                                Cancel
                                            </SecondaryButton>
                                        </div>
                                    ) : (
                                        <SecondaryButton
                                            size="sm"
                                            tone="danger"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setIsConfirmingDelete(true);
                                            }}
                                            disabled={isDeleting || totalAssigned > 0}
                                            title={
                                                totalAssigned > 0
                                                    ? `Cannot delete course offering: ${totalAssigned} student assignment(s) depend on it`
                                                    : "Delete course offering"
                                            }
                                        >
                                            Delete offering
                                        </SecondaryButton>
                                    )
                                ) : null}
                            </div>
                        </div>

                        {/* Meta Breakdown Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-md border border-hairline bg-canvas">
                            <DetailItem label="Academic term">
                                <span className="font-medium text-ink">{displayTerm}</span>
                            </DetailItem>
                            <DetailItem label="Eligible cohorts">
                                <span className="text-body text-ink">{cohortsText}</span>
                            </DetailItem>
                            <DetailItem label="Assigned faculty">
                                <span className="text-body text-ink">{instructorsText}</span>
                            </DetailItem>
                            <DetailItem label="Seats & enrollment">
                                <span className="text-body text-ink">
                                    {totalRemaining} free / {totalCapacity} total ({totalAssigned} assigned)
                                </span>
                            </DetailItem>
                        </div>

                        {/* Timetable slots */}
                        <div>
                            <div className="flex items-baseline justify-between mb-3">
                                <h4 className="text-sm font-semibold uppercase tracking-wider text-ink">
                                    Timetable slots
                                </h4>
                                <span className="text-xs text-muted">
                                    {totalSlots} {totalSlots === 1 ? "slot" : "slots"} configured
                                </span>
                            </div>

                            {!offering.slots || offering.slots.length === 0 ? (
                                <div className="p-4 rounded-md border border-hairline bg-canvas text-sm text-muted">
                                    No timetable slots configured for this course offering.
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {offering.slots.map((slot) => (
                                        <div
                                            key={slot.slotId}
                                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-md border border-hairline bg-canvas text-left text-sm"
                                        >
                                            <div className="flex flex-wrap items-center gap-2">
                                                <StatusBadge tone="neutral">
                                                    {slot.type.charAt(0).toUpperCase() + slot.type.slice(1)}
                                                </StatusBadge>
                                                <span className="font-medium text-ink">Group {slot.groupNumber}</span>
                                                <span className="text-muted">·</span>
                                                <span className="text-ink">{slot.day}</span>
                                                <span className="text-muted">·</span>
                                                <span className="text-muted">{slot.startTime} – {slot.endTime}</span>
                                                <span className="text-muted">·</span>
                                                <span className="text-ink font-medium">Room {slot.room}</span>
                                            </div>

                                            <div className="flex items-center gap-4 text-sm shrink-0">
                                                <div>
                                                    <span className="text-muted">Max: </span>
                                                    <span className="font-medium text-ink">{slot.maxCapacity}</span>
                                                </div>
                                                <div>
                                                    <span className="text-muted">Remaining: </span>
                                                    <span className="font-medium text-ink">{slot.remainingCapacity}</span>
                                                </div>
                                                {(slot.assignedCount ?? 0) > 0 ? (
                                                    <span
                                                        className="text-xs text-muted px-2 py-0.5 rounded bg-surface-soft border border-hairline select-none"
                                                        title="Slot has assigned students"
                                                    >
                                                        {slot.assignedCount} assigned
                                                    </span>
                                                ) : null}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Bottom collapse action */}
                        <div className="flex justify-end pt-2">
                            <SecondaryButton
                                size="sm"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleHeaderClick();
                                }}
                            >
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
