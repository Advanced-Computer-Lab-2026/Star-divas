"use client";

import React, { useState } from "react";
import IconButton, { CloseIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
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
                    <span className="text-muted">
                        Max capacity: {slot.maxCapacity}
                        {slot.assignedCount !== undefined && slot.assignedCount > 0
                            ? ` (${slot.assignedCount} assigned)`
                            : ""}
                    </span>
                </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
                <SecondaryButton
                    size="sm"
                    onClick={(e) => {
                        e.stopPropagation();
                        onSelect?.(slot);
                    }}
                >
                    {isSelected ? "Editing" : "Edit"}
                </SecondaryButton>

                {onRemove ? (
                    <div className="flex items-center gap-2">
                        {(slot.assignedCount ?? 0) > 0 ? (
                            <span
                                className="text-xs text-muted px-2 py-0.5 rounded bg-surface-soft border border-hairline select-none"
                                title="Slot has assigned students"
                            >
                                {slot.assignedCount} assigned
                            </span>
                        ) : null}
                        <IconButton
                            label={`Delete slot group ${slot.groupNumber}`}
                            tone="danger"
                            size="sm"
                            disabled={(slot.assignedCount ?? 0) > 0}
                            title={
                                (slot.assignedCount ?? 0) > 0
                                    ? "Slot cannot be deleted while students are assigned to it"
                                    : `Delete slot group ${slot.groupNumber}`
                            }
                            onClick={handleRemoveClick}
                        >
                            <CloseIcon />
                        </IconButton>
                    </div>
                ) : null}
            </div>
        </div>
    );
}

export { SlotItemCard };
