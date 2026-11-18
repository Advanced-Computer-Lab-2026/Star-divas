import React from "react";
import { cx } from "@/utils/classNames";

export type StatusBadgeTone = "default" | "neutral" | "success" | "error" | "info";
export type StatusBadgeSize = "sm" | "md";

export interface StatusBadgeProps {
    tone?: StatusBadgeTone;
    size?: StatusBadgeSize;
    /** Leading status dot. */
    dot?: boolean;
    children: React.ReactNode;
    className?: string;
}

const SIZE_STYLES: Record<StatusBadgeSize, string> = {
    sm: "px-2.5 py-0.5 text-caption font-medium tracking-[0.006em]",
    md: "min-h-9 px-3.5 py-1.5 text-sm font-medium tracking-[-0.006em]",
};

const TONE_STYLES: Record<StatusBadgeTone, { badge: string; dot: string }> = {
    default: {
        badge: "border-neutral-pill-border bg-neutral-pill-bg text-neutral-pill-text",
        dot: "bg-neutral-pill-text",
    },
    neutral: {
        badge: "border-neutral-pill-border bg-neutral-pill-bg text-neutral-pill-text",
        dot: "bg-neutral-pill-text",
    },
    success: {
        badge: "border-success-pill-border bg-success-surface text-success",
        dot: "bg-success",
    },
    error: {
        badge: "border-error-pill-border bg-error-surface text-error",
        dot: "bg-error",
    },
    info: {
        badge: "border-info-pill-border bg-info-surface text-info",
        dot: "bg-info",
    },
};

/** Apple-style rounded-full tinted semantic pill badge with >= 4.5:1 contrast. */
export default function StatusBadge({
    tone = "neutral",
    size = "sm",
    dot = false,
    children,
    className,
}: StatusBadgeProps) {
    const styles = TONE_STYLES[tone];
    return (
        <span
            className={cx(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border leading-snug",
                SIZE_STYLES[size],
                styles.badge,
                className
            )}
        >
            {dot ? <span className={cx("h-1.5 w-1.5 rounded-full", styles.dot)} aria-hidden="true" /> : null}
            {children}
        </span>
    );
}

export { StatusBadge };
