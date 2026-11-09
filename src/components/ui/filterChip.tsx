import React from "react";
import { cx } from "@/utils/classNames";

export interface FilterChipProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    selected: boolean;
}

/** Single-choice chip used for filters, tabs, and presets. */
export default function FilterChip({
    selected,
    className,
    type = "button",
    children,
    ...restProps
}: FilterChipProps) {
    return (
        <button
            type={type}
            className={cx(
                "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm border px-4 py-2 text-sm",
                "cursor-pointer select-none transition-colors duration-[var(--motion-fast)]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border",
                "disabled:cursor-not-allowed disabled:text-border-strong",
                selected
                    ? "border-border-strong bg-canvas font-medium text-ink"
                    : "border-transparent bg-transparent text-muted active:bg-surface-strong",
                className
            )}
            {...restProps}
        >
            {children}
        </button>
    );
}

export interface ChipGroupProps extends React.HTMLAttributes<HTMLDivElement> {
    /** Draws the soft rail; disable when the group already sits on a soft surface. */
    framed?: boolean;
}

export function ChipGroup({ framed = true, className, children, ...restProps }: ChipGroupProps) {
    return (
        <div
            className={cx(
                "flex flex-wrap gap-2",
                framed && "rounded-md border border-hairline bg-surface-soft p-2",
                className
            )}
            {...restProps}
        >
            {children}
        </div>
    );
}

export { FilterChip };
