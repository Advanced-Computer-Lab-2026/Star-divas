"use client";

import React, { useState } from "react";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import type { ICourseOffering, ISlot } from "@/types/courseOffering.types";
import { cx } from "@/utils/classNames";

export interface OfferingDetailsCardProps {
    offering: ICourseOffering | null;
    termName?: string;
    onEdit?: (offering: ICourseOffering) => void;
    onDelete?: (offeringId: string) => Promise<void> | void;
    onDeleteSlot?: (slotId: string) => Promise<void> | void;
    isDeleting?: boolean;
    isDeletingSlot?: string | null;
    deleteError?: string | null;
    publishError?: string | null;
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

/**
 * Expanded view of the selected course offering:
 * - Publication status, instructors, term, eligible cohorts, capacity stats
 * - Timetable slots with neutral type badges, days, times, rooms, and remaining capacity
 * - Flat content card: hairline border, 10px radius (rounded-md), 24px padding
 */
export default function OfferingDetailsCard({
    offering,
    termName,
    onEdit,
    onDelete,
    isDeleting = false,
    deleteError,
    publishError,
    className = "",
}: OfferingDetailsCardProps) {
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
    const activeError = deleteError || publishError;

    const offeringId = offering
        ? String(offering._id || (offering as { id?: string }).id || "")
        : "";

    if (!offering) {
        return (
            <EmptyState
                align="center"
                title="No course offering selected"
                className={cx("lg:min-h-[420px] justify-center", className)}
            >
                Select a course offering from the list to inspect its term details,
                assigned faculty, and timetable slots.
            </EmptyState>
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
            className={cx(
                "flex flex-col bg-canvas border border-hairline rounded-md p-6 text-left",
                className
            )}
        >
            {activeError ? (
                <Alert tone="error" className="mb-6">
                    {activeError}
                </Alert>
            ) : null}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-6 border-b border-hairline gap-3">
                <div>
                    <p className="text-caption text-muted mb-1">Course offering</p>
                    <h2 className="text-title-md font-normal text-ink">{offering.courseCode}</h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                        size="md"
                        tone={offering.isPublished ? "success" : "neutral"}
                        dot
                        className="self-start sm:self-auto"
                    >
                        {offering.isPublished ? "Published" : "Draft (unpublished)"}
                    </StatusBadge>

                    {onEdit ? (
                        <SecondaryButton
                            size="sm"
                            onClick={() => {
                                setIsConfirmingDelete(false);
                                onEdit(offering);
                            }}
                            disabled={isDeleting}
                        >
                            Edit offering
                        </SecondaryButton>
                    ) : null}

                    {onDelete ? (
                        isConfirmingDelete ? (
                            <div className="flex items-center gap-2">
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
                                onClick={() => setIsConfirmingDelete(true)}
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-surface-soft border border-hairline rounded-md mb-6">
                <DetailItem label="Instructors">
                    <span className="text-sm text-ink">{instructorsText}</span>
                </DetailItem>

                <DetailItem label="Academic term">
                    <span className="block text-sm text-ink">{displayTerm}</span>
                    <span className="block text-sm text-muted mt-1">
                        Year {offering.academicYear} · {offering.season}
                    </span>
                </DetailItem>

                <DetailItem label="Eligible cohorts">
                    <span className="text-sm text-ink">{cohortsText}</span>
                </DetailItem>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-hairline">
                <div className="flex flex-wrap items-center gap-4 text-sm">
                    <div>
                        <span className="text-muted">Total capacity: </span>
                        <span className="font-medium text-ink">{totalCapacity}</span>
                    </div>
                    <div>
                        <span className="text-muted">Assigned: </span>
                        <span className="font-medium text-ink">{totalAssigned}</span>
                    </div>
                    <div>
                        <span className="text-muted">Remaining: </span>
                        <span className="font-medium text-success">{totalRemaining}</span>
                    </div>
                </div>

                <div className="text-sm text-muted">
                    {totalSlots} configured {totalSlots === 1 ? "slot" : "slots"}
                </div>
            </div>

            <div>
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                    <h3 className="text-base font-medium text-ink">Timetable slots</h3>
                    <span className="text-sm text-muted">Lecture, tutorial & lab groups</span>
                </div>

                {(!offering.slots || offering.slots.length === 0) ? (
                    <EmptyState>No timetable slots configured for this offering.</EmptyState>
                ) : (
                    <div className="space-y-3">
                        {offering.slots.map((slot: ISlot, index: number) => (
                            <div
                                key={slot.slotId || `${slot.type}-${slot.groupNumber}-${index}`}
                                className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-canvas border border-hairline rounded-md gap-3"
                            >
                                <div className="flex items-center gap-3">
                                    <StatusBadge tone="default" className="capitalize min-w-[72px] justify-center">
                                        {slot.type}
                                    </StatusBadge>

                                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-sm text-body">
                                        <span className="font-medium text-ink">
                                            Group {slot.groupNumber}
                                        </span>
                                        <span className="text-muted">
                                            {slot.day} {slot.startTime} – {slot.endTime}
                                        </span>
                                        <span className="text-ink">{slot.room}</span>
                                    </div>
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
                                        <div className="flex items-center gap-2">
                                            <span
                                                className="text-xs text-muted px-2 py-0.5 rounded bg-surface-soft border border-hairline select-none"
                                                title="Slot has assigned students"
                                            >
                                                {slot.assignedCount} assigned
                                            </span>
                                        </div>
                                    ) : null}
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
