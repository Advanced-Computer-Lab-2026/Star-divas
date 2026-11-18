import React from "react";
import { cx } from "@/utils/classNames";

export type AlertTone = "error" | "success" | "info" | "neutral";

export interface AlertProps {
    tone?: AlertTone;
    title?: string;
    children?: React.ReactNode;
    className?: string;
    /** Defaults to `alert` for errors and `status` for every other tone. */
    role?: "alert" | "status";
}

const TONE_STYLES: Record<AlertTone, string> = {
    error: "border-error-pill-border bg-error-surface text-error",
    success: "border-success-pill-border bg-success-surface text-success",
    info: "border-info-pill-border bg-info-surface text-info",
    neutral: "border-hairline bg-canvas text-body shadow-[var(--shadow-card)]",
};

/** Block-level Apple grouped feedback banner: errors, confirmations, notices, and loading states. */
export default function Alert({
    tone = "neutral",
    title,
    children,
    className,
    role,
}: AlertProps) {
    return (
        <div
            role={role ?? (tone === "error" ? "alert" : "status")}
            className={cx("rounded-lg border p-4 text-sm leading-[1.45] tracking-[-0.008em]", TONE_STYLES[tone], className)}
        >
            {title ? <p className="font-semibold text-ink">{title}</p> : null}
            {children ? <div className={title ? "mt-1.5" : undefined}>{children}</div> : null}
        </div>
    );
}

export { Alert };
