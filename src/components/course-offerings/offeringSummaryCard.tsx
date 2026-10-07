"use client";

import React from "react";
import StatusBadge from "@/components/ui/statusBadge";
import type { ICourseOffering } from "@/types/courseOffering.types";
import { cx } from "@/utils/classNames";

export interface OfferingSummaryCardProps {
    offering: ICourseOffering;
    isSelected: boolean;
    onSelect: (offering: ICourseOffering) => void;
    className?: string;
}

/**
 * OfferingSummaryCard Component strictly adhering to docs/DESIGN.md & docs/admin-course-offerings-ui.jpg:
 * - Left section selectable card displaying a course offering summary.
 * - Flat card with hairline border and 10px radius (rounded-md).
 * - Selected state: border-strong outline on surface-soft, plus the radio indicator.
 * - Displays course code, course title, instructors, eligible cohorts, and capacity stats.
 * - No hover styles (active/pressed state only: active:bg-surface-soft).
 */
export default function OfferingSummaryCard({
    offering,
    isSelected,
    onSelect,
    className = "",
}: OfferingSummaryCardProps) {
    const totalSlots = offering.slots?.length ?? 0;
    const totalCapacity = offering.slots?.reduce((sum, s) => sum + (s.maxCapacity ?? 0), 0) ?? 0;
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

    return (
        <div
            role="button"
            tabIndex={0}
            onClick={() => onSelect(offering)}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(offering);
                }
            }}
            aria-pressed={isSelected}
            className={cx(
                "relative w-full p-4 rounded-md border text-left cursor-pointer select-none",
                "transition-colors duration-150 ease-out",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border",
                isSelected
                    ? "border-border-strong bg-surface-soft"
                    : "border-hairline bg-canvas active:bg-surface-soft",
                className
            )}
        >
            {/* Header: Title + Radio Selector Indicator */}
            <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                    <h3 className="text-base font-medium text-ink">
                        {offering.courseCode}
                    </h3>
                </div>

                {/* Radio selection circle */}
                <div
                    className={`
            w-5 h-5 rounded-full shrink-0 flex items-center justify-center
            border transition-colors duration-150
            ${
                isSelected
                    ? "border-primary bg-primary text-on-primary"
                    : "border-border-strong bg-canvas"
            }
          `}
                    aria-hidden="true"
                >
                    {isSelected ? (
                        <div className="w-2 h-2 rounded-full bg-on-primary" />
                    ) : null}
                </div>
            </div>

            {/* Instructors Row */}
            <div className="text-sm text-body mb-1">
                <span className="text-muted font-normal">Instructors: </span>
                <span className="font-normal text-ink">
                    {instructorsText}
                </span>
            </div>

            {/* Eligible Cohorts Row */}
            <div className="text-sm text-body mb-3">
                <span className="text-muted font-normal">Eligible cohorts: </span>
                <span className="font-normal text-ink">
                    {cohortsText}
                </span>
            </div>

            {/* Footer Meta Row: Status & Capacity Badge */}
            <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2">
                    <StatusBadge tone={offering.isPublished ? "success" : "neutral"} dot>
                        {offering.isPublished ? "Published" : "Draft"}
                    </StatusBadge>

                    <span className="text-muted text-sm">
                        {totalSlots} {totalSlots === 1 ? "slot" : "slots"}
                    </span>
                </div>

                <div className="text-sm text-muted">
                    <span className="font-medium text-ink">{totalRemaining}</span> / {totalCapacity} seats free
                </div>
            </div>
        </div>
    );
}

export { OfferingSummaryCard };
