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
                "rounded-lg border border-hairline bg-canvas p-7 text-sm leading-[1.45] tracking-[-0.008em] text-muted shadow-[var(--shadow-card)]",
                align === "center" && "flex flex-col items-center text-center",
                className
            )}
        >
            {title ? (
                <p className="text-title-md font-semibold tracking-[-0.011em] text-ink">
                    {title}
                </p>
            ) : null}
            {children ? <div className={title ? "mt-1.5" : undefined}>{children}</div> : null}
            {action ? <div className="mt-4">{action}</div> : null}
        </div>
    );
}

export { EmptyState };
