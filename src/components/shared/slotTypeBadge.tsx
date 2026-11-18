import React from "react";
import type { SlotType } from "@/constants";
import { cx } from "@/utils/classNames";

export interface SlotTypeBadgeProps {
    type: SlotType | string;
    size?: "sm" | "md";
    dot?: boolean;
    className?: string;
}

const TYPE_STYLES: Record<string, { label: string; pill: string; dot: string }> = {
    lecture: {
        label: "Lecture",
        pill: "border-[#B8D9FF] bg-[#E5F1FF] text-[#0055B3]",
        dot: "bg-[#007AFF]",
    },
    tutorial: {
        label: "Tutorial",
        pill: "border-[#C9C8F5] bg-[#EEEEFB] text-[#3634A3]",
        dot: "bg-[#5856D6]",
    },
    lab: {
        label: "Lab",
        pill: "border-[#BBE6C5] bg-[#E8F8EC] text-[#1D7A34]",
        dot: "bg-[#34C759]",
    },
};

const SIZE_STYLES = {
    sm: "px-2.5 py-0.5 text-caption font-medium tracking-[0.006em]",
    md: "min-h-9 px-3.5 py-1.5 text-sm font-medium",
} as const;

/** Color-coded Apple tinted pill label shared by Course Offerings, Schedule Templates, and Weekly Schedule. */
export default function SlotTypeBadge({
    type,
    size = "sm",
    dot = false,
    className,
}: SlotTypeBadgeProps) {
    const normalizedType = (type || "").toLowerCase().trim();
    const style = TYPE_STYLES[normalizedType] ?? {
        label: type || "Slot",
        pill: "border-neutral-pill-border bg-neutral-pill-bg text-neutral-pill-text",
        dot: "bg-neutral-pill-text",
    };

    return (
        <span
            className={cx(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border leading-snug",
                SIZE_STYLES[size],
                style.pill,
                className
            )}
        >
            {dot ? <span className={cx("h-1.5 w-1.5 rounded-full", style.dot)} aria-hidden="true" /> : null}
            {style.label}
        </span>
    );
}

export { SlotTypeBadge };
