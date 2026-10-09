"use client";

import React, { useId, useState } from "react";
import SecondaryButton from "@/components/ui/secondaryButton";

export interface OfferingDeleteControlProps {
    onConfirm: () => void;
    assignedCount?: number;
    isDeleting?: boolean;
    disabled?: boolean;
}

/** Inline two-step delete for a course offering, shared by the summary card and the edit form. */
export default function OfferingDeleteControl({
    onConfirm,
    assignedCount = 0,
    isDeleting = false,
    disabled = false,
}: OfferingDeleteControlProps) {
    const [isConfirming, setIsConfirming] = useState(false);
    const isBlocked = assignedCount > 0;
    const blockedReasonId = useId();

    if (isConfirming) {
        return (
            <div className="flex flex-wrap items-center gap-2">
                <SecondaryButton
                    size="md"
                    tone="danger"
                    onClick={() => {
                        setIsConfirming(false);
                        onConfirm();
                    }}
                    disabled={disabled || isDeleting}
                >
                    Confirm delete
                </SecondaryButton>
                <SecondaryButton
                    size="md"
                    onClick={() => setIsConfirming(false)}
                    disabled={disabled || isDeleting}
                >
                    Cancel
                </SecondaryButton>
            </div>
        );
    }

    const button = (
        <SecondaryButton
            size="md"
            tone="danger"
            onClick={() => setIsConfirming(true)}
            disabled={disabled || isDeleting || isBlocked}
            aria-describedby={isBlocked ? blockedReasonId : undefined}
        >
            {isDeleting ? "Deleting…" : "Delete offering"}
        </SecondaryButton>
    );

    if (!isBlocked) return button;

    return (
        <div className="flex flex-wrap items-center gap-2">
            {button}
            <p id={blockedReasonId} className="text-sm text-muted">
                Delete is unavailable while {assignedCount}{" "}
                {assignedCount === 1 ? "student is" : "students are"} assigned.
            </p>
        </div>
    );
}

export { OfferingDeleteControl };
