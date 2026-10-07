"use client";

import React, { useState } from "react";
import IconButton, { CloseIcon } from "@/components/ui/iconButton";
import StatusBadge from "@/components/ui/statusBadge";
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
 * Configured slot row inside the create-offering form. Clickable to edit:
 * - Content card: canvas, hairline border, 10px radius, 16px padding
 * - Selected state: border-strong outline on surface-soft (shared selection treatment)
 * - Neutral type badge; no signature colors on small elements
 */
export default function SlotItemCard({
    slot,
    isSelected = false,
    onSelect,
    onRemove,
    className = "",
}: SlotItemCardProps) {
    const [isRemoving, setIsRemoving] = useState(false);

    const handleRemoveClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        setIsRemoving(true);
        // Graceful fade/collapse before actual deletion
        setTimeout(() => {
            onRemove?.(slot.id);
        }, 180);
    };

    return (
        <div
            role="button"
            tabIndex={0}
            aria-pressed={isSelected}
            onClick={() => onSelect?.(slot)}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect?.(slot);
                }
            }}
            className={cx(
                "relative flex items-center justify-between gap-3 p-4 rounded-md border cursor-pointer select-none",
                "transition-all duration-150 ease-out",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border",
                isRemoving ? "opacity-0 -translate-y-1 scale-95" : "opacity-100 translate-y-0 scale-100",
                isSelected
                    ? "border-border-strong bg-surface-soft"
                    : "border-hairline bg-canvas active:bg-surface-soft",
                className
            )}
        >
            <div className="flex items-center gap-3">
                <StatusBadge tone="default" className="capitalize">
                    {slot.type}
                </StatusBadge>

                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-sm text-body">
                    <span className="font-medium text-ink">Group {slot.groupNumber}</span>
                    <span className="text-muted">
                        {slot.day}, {slot.startTime} – {slot.endTime}
                    </span>
                    <span className="font-medium text-ink">Room: {slot.room}</span>
                    <span className="text-muted">Max capacity: {slot.maxCapacity}</span>
                </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
                <span className="text-sm text-muted">{isSelected ? "Editing" : "Edit"}</span>

                {onRemove ? (
                    <IconButton
                        label={`Remove slot group ${slot.groupNumber}`}
                        tone="danger"
                        onClick={handleRemoveClick}
                    >
                        <CloseIcon />
                    </IconButton>
                ) : null}
            </div>
        </div>
    );
}

export { SlotItemCard };
