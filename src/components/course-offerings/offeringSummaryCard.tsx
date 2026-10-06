"use client";

import React from "react";
import type { ICourseOffering } from "@/types/courseOffering.types";

export interface OfferingSummaryCardProps {
    offering: ICourseOffering;
    isSelected: boolean;
    onSelect: (offering: ICourseOffering) => void;
    className?: string;
}

/**
 * OfferingSummaryCard Component strictly adhering to docs/DESIGN.md & docs/admin-course-offerings-ui.jpg:
 * - Left section selectable card displaying a course offering summary.
 * - Flat card with hairline border, 10px radius (rounded-md) or 12px (rounded-lg).
 * - Radio selection indicator in top-right corner.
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
            className={`
        relative w-full p-4 rounded-md text-left cursor-pointer select-none
        transition-colors duration-150 ease-out
        ${
            isSelected
                ? "bg-canvas border-2 border-primary ring-1 ring-primary/20"
                : "bg-canvas border border-hairline active:bg-surface-soft"
        }
        ${className}
      `.trim().replace(/\s+/g, " ")}
        >
            {/* Header: Title + Radio Selector Indicator */}
            <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                    <h3 className="text-base font-medium text-ink tracking-tight leading-snug">
                        {offering.courseCode}
                    </h3>
                </div>

                {/* Radio selection circle */}
                <div
                    className={`
            w-5 h-5 rounded-full shrink-0 flex items-center justify-center
            border transition-colors duration-150 mt-0.5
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
                <span className="font-normal text-ink truncate inline-block max-w-[260px] align-bottom">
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
            <div className="pt-2.5 border-t border-hairline flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                    <span
                        className={`
              inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-sm font-medium
              ${
                  offering.isPublished
                      ? "bg-success/10 text-success border border-success-border/30"
                      : "bg-surface-soft text-muted border border-hairline"
              }
            `}
                    >
                        <span
                            className={`w-1.5 h-1.5 rounded-full ${
                                offering.isPublished ? "bg-success" : "bg-muted"
                            }`}
                        />
                        <span>{offering.isPublished ? "Published" : "Draft"}</span>
                    </span>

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
