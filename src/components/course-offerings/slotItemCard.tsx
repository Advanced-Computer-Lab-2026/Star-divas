"use client";

import React, { useId, useState } from "react";
import IconButton, { CloseIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import { cx } from "@/utils/classNames";
import type { SlotFormData } from "./slotBuilderCard";

export interface SlotItemCardProps {
    slot: SlotFormData;
    isSelected?: boolean;
    onSelect?: (slot: SlotFormData) => void;
    onRemove?: (id: string) => void;
    className?: string;
}

/**
 * Configured slot row inside the create-offering form, with Edit and Delete controls:
 * - Content card: canvas, hairline border, 10px radius, 16px padding
 * - Selected state: border-strong outline on surface-soft (shared selection treatment)
 */
export default function SlotItemCard({
    slot,
    isSelected = false,
    onSelect,
    onRemove,
    className = "",
}: SlotItemCardProps) {
    const [isRemoving, setIsRemoving] = useState(false);

    const handleRemoveClick = () => {
        setIsRemoving(true);
        // Graceful fade/collapse before actual deletion
        setTimeout(() => {
            onRemove?.(slot.id);
        }, 180);
    };

    const assignedCount = slot.assignedCount ?? 0;
    const isDeleteBlocked = Boolean(onRemove) && assignedCount > 0;
    const blockedReasonId = useId();

    return (
        <div
            className={cx(
                "relative flex flex-col gap-3 p-4 rounded-md border sm:flex-row sm:flex-wrap sm:items-center sm:justify-between",
                "transition-all duration-[var(--motion-standard)] ease-[var(--motion-ease)]",
                isRemoving ? "opacity-0 -translate-y-1 scale-95" : "opacity-100 translate-y-0 scale-100",
                isSelected
                    ? "border-border-strong bg-surface-soft"
                    : "border-hairline bg-canvas",
                className
            )}
        >
            <div className="flex items-center gap-3">
                <SlotTypeBadge type={slot.type} dot />

                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-sm text-body">
                    <span className="font-medium text-ink">Group {slot.groupNumber}</span>
                    <span className="text-muted">
                        {slot.day}, {slot.startTime} – {slot.endTime}
                    </span>
                    <span className="font-medium text-ink">Room: {slot.room}</span>
                    <span className="text-muted">Max capacity: {slot.maxCapacity}</span>
                </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
                {assignedCount > 0 ? (
                    <StatusBadge tone="neutral">{assignedCount} assigned</StatusBadge>
                ) : null}

                <SecondaryButton
                    size="sm"
                    aria-pressed={isSelected}
                    aria-label={`${isSelected ? "Editing" : "Edit"} ${slot.type} group ${slot.groupNumber}`}
                    onClick={() => onSelect?.(slot)}
                >
                    {isSelected ? "Editing" : "Edit"}
                </SecondaryButton>

                {onRemove ? (
                    <IconButton
                        label={`Delete ${slot.type} group ${slot.groupNumber}`}
                        tone="danger"
                        size="md"
                        disabled={assignedCount > 0}
                        aria-describedby={isDeleteBlocked ? blockedReasonId : undefined}
                        onClick={handleRemoveClick}
                    >
                        <CloseIcon />
                    </IconButton>
                ) : null}
            </div>

            {isDeleteBlocked ? (
                <p id={blockedReasonId} className="text-sm text-muted sm:basis-full">
                    Delete is unavailable while {assignedCount}{" "}
                    {assignedCount === 1 ? "student is" : "students are"} assigned.
                </p>
            ) : null}
        </div>
    );
}

export { SlotItemCard };
