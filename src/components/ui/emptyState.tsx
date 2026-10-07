import React from "react";
import { cx } from "@/utils/classNames";

export interface EmptyStateProps {
    title?: string;
    children?: React.ReactNode;
    action?: React.ReactNode;
    align?: "start" | "center";
    className?: string;
}

export default function EmptyState({
    title,
    children,
    action,
    align = "start",
    className,
}: EmptyStateProps) {
    return (
        <div
            className={cx(
                "rounded-md border border-hairline bg-surface-soft p-6 text-sm text-muted",
                align === "center" && "flex flex-col items-center text-center",
                className
            )}
        >
            {title ? <p className="text-base font-medium text-ink">{title}</p> : null}
            {children ? <div className={title ? "mt-2" : undefined}>{children}</div> : null}
            {action ? <div className="mt-4">{action}</div> : null}
        </div>
    );
}

export { EmptyState };
