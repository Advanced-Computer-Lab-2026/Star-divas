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
    sm: "px-2 py-1 text-sm font-medium",
    md: "h-11 px-4 text-sm font-medium",
};

const TONE_STYLES: Record<StatusBadgeTone, { badge: string; dot: string }> = {
    default: { badge: "border-hairline bg-surface-soft text-ink", dot: "bg-ink" },
    neutral: { badge: "border-hairline bg-surface-soft text-muted", dot: "bg-muted" },
    success: { badge: "border-success-border bg-canvas text-success", dot: "bg-success" },
    error: { badge: "border-error-border bg-error-surface text-error", dot: "bg-error" },
    info: { badge: "border-info-border bg-canvas text-info", dot: "bg-info" },
};

/** Small neutral or semantic label; signature colors are reserved for full cards. */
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
                "inline-flex shrink-0 items-center gap-2 rounded-sm border",
                SIZE_STYLES[size],
                styles.badge,
                className
            )}
        >
            {dot ? <span className={cx("h-2 w-2 rounded-full", styles.dot)} aria-hidden="true" /> : null}
            {children}
        </span>
    );
}

export { StatusBadge };
