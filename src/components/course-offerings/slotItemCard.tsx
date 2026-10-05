"use client";

import React, { useState } from "react";
import type { SlotFormData } from "./slotBuilderCard";
import type { SlotType } from "@/constants";

export interface SlotItemCardProps {
    slot: SlotFormData;
    isSelected?: boolean;
    onSelect?: (slot: SlotFormData) => void;
    onRemove?: (id: string) => void;
    className?: string;
}

const TYPE_STYLES: Record<SlotType, { badge: string; border: string }> = {
    lecture: {
        badge: "bg-signature-peach text-ink",
        border: "border-signature-peach/50",
    },
    tutorial: {
        badge: "bg-signature-yellow text-ink",
        border: "border-signature-yellow/50",
    },
    lab: {
        badge: "bg-signature-mint text-ink",
        border: "border-signature-mint/50",
    },
};

/**
 * Visual card displaying a configured slot (Requirement 22 & 23).
 * Clickable to edit, with graceful delete transition and pastel tags.
 */
export default function SlotItemCard({
    slot,
    isSelected = false,
    onSelect,
    onRemove,
    className = "",
}: SlotItemCardProps) {
    const [isRemoving, setIsRemoving] = useState(false);
    const style = TYPE_STYLES[slot.type] ?? TYPE_STYLES.lecture;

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
        group relative flex items-center justify-between
        p-3.5 bg-canvas border rounded-sm cursor-pointer select-none
        transition-all duration-200 ease-out
        ${style.border}
        ${
            isRemoving
                ? "opacity-0 -translate-y-1 scale-95"
                : "opacity-100 translate-y-0 scale-100"
        }
        ${
            isSelected
                ? "ring-2 ring-primary border-primary bg-surface-soft/60 shadow-xs"
                : "hover:border-border-strong hover:bg-surface-soft/30 hover:shadow-xs"
        }
        ${className}
      `.trim().replace(/\s+/g, " ")}
        >
            <div className="flex items-center gap-3">
                {/* Type Badge */}
                <span
                    className={`
            px-2.5 py-1 text-xs font-medium rounded-xs capitalize select-none shrink-0
            ${style.badge}
          `}
                >
                    {slot.type}
                </span>

                {/* Slot Details */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-xs text-body">
                    <span className="font-medium text-ink">Group {slot.groupNumber}</span>
                    <span className="text-muted">
                        {slot.day}, {slot.startTime} – {slot.endTime}
                    </span>
                    <span className="font-medium text-ink">Room: {slot.room}</span>
                    <span className="text-muted">Max Capacity: {slot.maxCapacity}</span>
                </div>
            </div>

            {/* Actions: Edit Hint & Remove (✕) Button */}
            <div className="flex items-center gap-2.5 ml-2 shrink-0">
                <span className="text-[11px] text-muted/60 opacity-0 group-hover:opacity-100 transition-opacity">
                    Click to edit
                </span>

                {onRemove ? (
                    <button
                        type="button"
                        onClick={handleRemoveClick}
                        aria-label={`Remove slot Group ${slot.groupNumber}`}
                        className="
              w-6 h-6 flex items-center justify-center
              text-muted hover:text-signature-coral hover:bg-signature-coral/10
              rounded-full text-xs font-bold transition-all duration-150 cursor-pointer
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
