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
    error: "border-error-border bg-error-surface text-error",
    success: "border-success-border bg-canvas text-success",
    info: "border-info-border bg-canvas text-info",
    neutral: "border-hairline bg-surface-soft text-muted",
};

/** Block-level feedback: errors, confirmations, demo notices, and loading states. */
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
            className={cx("rounded-md border p-4 text-sm", TONE_STYLES[tone], className)}
        >
            {title ? <p className="font-medium text-ink">{title}</p> : null}
            {children ? <div className={title ? "mt-2" : undefined}>{children}</div> : null}
        </div>
    );
}

export { Alert };
