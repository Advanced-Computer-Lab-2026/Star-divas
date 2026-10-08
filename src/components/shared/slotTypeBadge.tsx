import React from "react";
import type { SlotType } from "@/constants";
import { cx } from "@/utils/classNames";

export interface SlotTypeBadgeProps {
    type: SlotType | string;
    size?: "sm" | "md";
    dot?: boolean;
    className?: string;
}

const TYPE_STYLES: Record<string, { badge: string; dot: string; label: string }> = {
    lecture: {
        badge: "border-signature-peach bg-signature-peach/30 text-ink",
        dot: "bg-signature-peach",
        label: "Lecture",
    },
    tutorial: {
        badge: "border-signature-yellow bg-signature-yellow/30 text-ink",
        dot: "bg-signature-yellow",
        label: "Tutorial",
    },
    lab: {
        badge: "border-signature-mint bg-signature-mint/30 text-ink",
        dot: "bg-signature-mint",
        label: "Lab",
    },
};

/**
 * Standardized color-coded badge for timetable slots:
 * - Lecture: signature-peach (warm peach)
 * - Tutorial: signature-yellow (sunny yellow)
 * - Lab: signature-mint (fresh mint green)
 * 
 * Adheres strictly to docs/DESIGN.md tokens and matches the student schedule visual system.
 */
export default function SlotTypeBadge({
    type,
    size = "sm",
    dot = false,
    className = "",
}: SlotTypeBadgeProps) {
    const normalizedType = (type || "").toLowerCase().trim();
    const style = TYPE_STYLES[normalizedType] ?? {
        badge: "border-hairline bg-surface-soft text-ink",
        dot: "bg-ink",
        label: type || "Slot",
    };

    const sizeClass = size === "md" ? "h-11 px-4 text-sm" : "px-2 py-0.5 text-xs sm:text-sm";

    return (
        <span
            className={cx(
                "inline-flex shrink-0 items-center gap-1.5 rounded-sm border font-medium select-none capitalize",
                sizeClass,
                style.badge,
                className
            )}
        >
            {dot ? <span className={cx("h-2 w-2 rounded-full", style.dot)} aria-hidden="true" /> : null}
            {style.label}
        </span>
    );
}

export { SlotTypeBadge };
