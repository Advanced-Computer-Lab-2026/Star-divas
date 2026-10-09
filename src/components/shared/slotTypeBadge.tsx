import React from "react";
import type { SlotType } from "@/constants";
import StatusBadge from "@/components/ui/statusBadge";

export interface SlotTypeBadgeProps {
    type: SlotType | string;
    size?: "sm" | "md";
    dot?: boolean;
    className?: string;
}

const TYPE_LABELS: Record<string, string> = {
    lecture: "Lecture",
    tutorial: "Tutorial",
    lab: "Lab",
};

/** Neutral slot-type label shared by Course Offerings, Schedule Templates and the student schedule. */
export default function SlotTypeBadge({
    type,
    size = "sm",
    dot = false,
    className,
}: SlotTypeBadgeProps) {
    const normalizedType = (type || "").toLowerCase().trim();
    const label = TYPE_LABELS[normalizedType] ?? (type || "Slot");

    return (
        <StatusBadge tone="default" size={size} dot={dot} className={className}>
            {label}
        </StatusBadge>
    );
}

export { SlotTypeBadge };
