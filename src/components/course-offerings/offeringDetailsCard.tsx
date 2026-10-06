"use client";

import React from "react";
import type { ICourseOffering, ISlot } from "@/types/courseOffering.types";

export interface OfferingDetailsCardProps {
    offering: ICourseOffering | null;
    termName?: string;
    className?: string;
}

/**
 * OfferingDetailsCard Component strictly adhering to docs/DESIGN.md & docs/admin-course-offerings-ui.jpg:
 * - Right section expanded view displaying all details and slots of the selected offering (Requirement 23).
 * - Displays course title, publication status, instructors, term, eligible cohorts, capacity stats.
 * - Shows an elegant slots table with type badges, days, times, rooms, and remaining capacity.
 * - Flat card with hairline border, 12px radius (rounded-lg), 24px padding (p-6).
 * - No hover classes (active/pressed state only).
 */
export default function OfferingDetailsCard({
    offering,
    termName,
    className = "",
}: OfferingDetailsCardProps) {
    if (!offering) {
        return (
            <div
                className={`
          flex flex-col items-center justify-center min-h-[420px] p-8
          bg-canvas border border-hairline rounded-lg text-center
          ${className}
        `.trim().replace(/\s+/g, " ")}
            >
                <div className="w-12 h-12 rounded-full bg-surface-soft border border-hairline flex items-center justify-center text-muted mb-4">
                    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />
                    </svg>
                </div>
                <h3 className="text-base font-medium text-ink mb-1">No Course Offering Selected</h3>
                <p className="text-sm text-muted max-w-sm">
                    Select a course offering from the left list to inspect its term details, assigned faculty, and timetable slot schedule.
                </p>
            </div>
        );
    }

    const totalSlots = offering.slots?.length ?? 0;
    const totalCapacity = offering.slots?.reduce((sum, s) => sum + (s.maxCapacity ?? 0), 0) ?? 0;
    const totalAssigned = offering.slots?.reduce((sum, s) => sum + (s.assignedCount ?? 0), 0) ?? 0;
    const totalRemaining = offering.slots?.reduce((sum, s) => sum + (s.remainingCapacity ?? 0), 0) ?? 0;

    const instructorsText =
        offering.instructors && offering.instructors.length > 0
            ? offering.instructors.join(", ")
            : "None assigned";

    const cohortsText =
        offering.eligibleCohorts && offering.eligibleCohorts.length > 0
            ? offering.eligibleCohorts
                .map((c) => `${c.major} (Sem ${c.semester})`)
                .join(", ")
            : "All majors & semesters";

    const displayTerm = termName ?? offering.season + " " + offering.academicYear;

    return (
        <div
            className={`
        flex flex-col bg-canvas border border-hairline rounded-lg p-6 text-left
        transition-colors duration-200
        ${className}
      `.trim().replace(/\s+/g, " ")}
        >
            {/* Top Header: Course Code & Name + Publication Status Badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-5 border-b border-hairline gap-3">
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs uppercase tracking-wider text-muted font-medium">
                            Requirement 23 • Course Offering Details
                        </span>
                    </div>
                    <h2 className="text-xl font-medium text-ink tracking-tight">
                        {offering.courseCode}
                    </h2>
                </div>

                {/* Publication Status Pill */}
                <div className="self-start sm:self-auto">
                    <span
                        className={`
              inline-flex items-center gap-1.5 px-3 py-1 rounded-sm text-sm font-medium
              ${offering.isPublished
                                ? "bg-success/10 text-success border border-success-border/40"
                                : "bg-surface-soft text-muted border border-hairline"
                            }
            `}
                    >
                        <span
                            className={`w-2 h-2 rounded-full ${offering.isPublished ? "bg-success" : "bg-muted"
                                }`}
                        />
                        <span>{offering.isPublished ? "Published Offering" : "Draft (Unpublished)"}</span>
                    </span>
                </div>
            </div>

            {/* Key Information Summary Grid (matching docs/admin-course-offerings-ui.jpg) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-surface-soft border border-hairline rounded-md mb-6">
                <div>
                    <span className="block text-xs uppercase tracking-wider font-medium text-muted mb-1">
                        Professors & Instructors
                    </span>
                    <span className="text-sm font-normal text-ink leading-relaxed">
                        {instructorsText}
                    </span>
                </div>

                <div>
                    <span className="block text-xs uppercase tracking-wider font-medium text-muted mb-1">
                        Academic Term & Year
                    </span>
                    <span className="text-sm font-normal text-ink">
                        {displayTerm}
                    </span>
                    <span className="block text-xs text-muted mt-0.5">
                        Year: {offering.academicYear} • Season: {offering.season}
                    </span>
                </div>

                <div>
                    <span className="block text-xs uppercase tracking-wider font-medium text-muted mb-1">
                        Eligible Cohorts
                    </span>
                    <span className="text-sm font-normal text-ink leading-relaxed">
                        {cohortsText}
                    </span>
                </div>
            </div>

            {/* Capacity Overview Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-hairline">
                <div className="flex items-center gap-4 text-sm">
                    <div>
                        <span className="text-muted">Total Capacity: </span>
                        <span className="font-medium text-ink">{totalCapacity}</span>
                    </div>
                    <div>
                        <span className="text-muted">Assigned: </span>
                        <span className="font-medium text-ink">{totalAssigned}</span>
                    </div>
                    <div>
                        <span className="text-muted">Remaining Free: </span>
                        <span className="font-medium text-success">{totalRemaining}</span>
                    </div>
                </div>

                <div className="text-sm text-muted">
                    {totalSlots} configured {totalSlots === 1 ? "slot" : "slots"}
                </div>
            </div>

            {/* Timetable Slots Table / Cards (matching mockup's "Elegant slots table") */}
            <div>
                <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-medium text-muted uppercase tracking-wider">
                        Timetable Slots Schedule
                    </h3>
                    <span className="text-xs text-muted font-normal">
                        Lecture, Tutorial & Lab Groups
                    </span>
                </div>

                {(!offering.slots || offering.slots.length === 0) ? (
                    <div className="p-6 text-center bg-surface-soft border border-hairline rounded-md text-sm text-muted">
                        No timetable slots configured for this offering.
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        {offering.slots.map((slot: ISlot, index: number) => (
                            <div
                                key={slot.slotId || `${slot.type}-${slot.groupNumber}-${index}`}
                                className="
                  flex flex-col sm:flex-row sm:items-center justify-between
                  p-3.5 bg-canvas border border-hairline rounded-md gap-3
                  transition-colors duration-150
                "
                            >
                                <div className="flex items-center gap-3">
                                    {/* Slot Type Badge (clean neutral per DESIGN.md) */}
                                    <span className="px-2.5 py-1 text-sm font-medium text-ink bg-surface-soft border border-hairline rounded-sm capitalize select-none shrink-0 min-w-[72px] text-center">
                                        {slot.type}
                                    </span>

                                    {/* Group Number & Schedule Details */}
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-sm text-body">
                                        <span className="font-medium text-ink">
                                            Group {slot.groupNumber}
                                        </span>
                                        <span className="text-muted">
                                            {slot.day} {slot.startTime} – {slot.endTime}
                                        </span>
                                        <span className="font-normal text-ink">
                                            {slot.room}
                                        </span>
                                    </div>
                                </div>

                                {/* Capacity Metrics on the right */}
                                <div className="flex items-center gap-4 text-sm text-right shrink-0">
                                    <div>
                                        <span className="text-muted">Max: </span>
                                        <span className="font-medium text-ink">{slot.maxCapacity}</span>
                                    </div>
                                    <div>
                                        <span className="text-muted">Remaining: </span>
                                        <span className="font-medium text-ink">{slot.remainingCapacity}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export { OfferingDetailsCard };
