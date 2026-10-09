"use client";

import React, { useState } from "react";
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

    return (
        <SecondaryButton
            size="md"
            tone="danger"
            onClick={() => setIsConfirming(true)}
            disabled={disabled || isDeleting || isBlocked}
            title={
                isBlocked
                    ? `This offering can't be deleted while ${assignedCount} student ${assignedCount === 1 ? "assignment depends" : "assignments depend"} on it`
                    : "Delete course offering"
            }
        >
            {isDeleting ? "Deleting…" : "Delete offering"}
        </SecondaryButton>
    );
}

export { OfferingDeleteControl };
