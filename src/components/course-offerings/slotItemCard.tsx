"use client";

import React, { useState } from "react";
import type { SlotFormData } from "./slotBuilderCard";

export interface SlotItemCardProps {
    slot: SlotFormData;
    isSelected?: boolean;
    onSelect?: (slot: SlotFormData) => void;
    onRemove?: (id: string) => void;
    className?: string;
}

/**
 * Visual card displaying a configured slot (Requirement 22 & 23).
 * Clickable to edit, conforming to docs/DESIGN.md:
 * - Neutral surface: bg-canvas with border-hairline (#dddddd)
 * - 14px typography (body-md / caption)
 * - No signature colors on small badges (neutral bg-surface-soft with border-hairline)
 * - rounded-sm (6px) radius for inline badge and card
 * - Flat card with no shadows
 * - Default and active/pressed states only (no hover)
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
            onClick={() => onSelect?.(slot)}
            onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect?.(slot);
                }
            }}
            className={`
        relative flex items-center justify-between
        p-3.5 bg-canvas border border-hairline rounded-sm cursor-pointer select-none
        transition-colors duration-150 ease-out
        ${
            isRemoving
                ? "opacity-0 -translate-y-1 scale-95"
                : "opacity-100 translate-y-0 scale-100"
        }
        ${
            isSelected
                ? "ring-1 ring-info-border border-info-border bg-surface-soft"
                : "active:bg-surface-soft"
        }
        ${className}
      `.trim().replace(/\s+/g, " ")}
        >
            <div className="flex items-center gap-3">
                {/* Neutral Type Badge (14px, rounded-sm, neutral surface) */}
                <span className="px-2.5 py-1 text-sm font-medium text-ink bg-surface-soft border border-hairline rounded-sm capitalize select-none shrink-0">
                    {slot.type}
                </span>

                {/* Slot Details (14px body text, modest weights) */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-sm text-body">
                    <span className="font-medium text-ink">Group {slot.groupNumber}</span>
                    <span className="text-muted">
                        {slot.day}, {slot.startTime} – {slot.endTime}
                    </span>
                    <span className="font-medium text-ink">Room: {slot.room}</span>
                    <span className="text-muted">Max Capacity: {slot.maxCapacity}</span>
                </div>
            </div>

            {/* Actions: Edit Hint & Remove (✕) Button */}
            <div className="flex items-center gap-3 ml-2 shrink-0">
                <span className="text-sm text-muted">
                    Edit
                </span>

                {onRemove ? (
                    <button
                        type="button"
                        onClick={handleRemoveClick}
                        aria-label={`Remove slot Group ${slot.groupNumber}`}
                        className="
              w-7 h-7 flex items-center justify-center
              text-muted active:text-error active:bg-surface-strong
              rounded-sm text-sm font-medium transition-colors duration-150 cursor-pointer
            "
                    >
                        ✕
                    </button>
                ) : null}
            </div>
        </div>
    );
}

export { SlotItemCard };
