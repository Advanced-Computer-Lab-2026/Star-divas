import React from "react";
import { cx } from "@/utils/classNames";

export interface FilterChipProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    selected: boolean;
}

/** Apple Segmented Control item used for filters, tabs, and presets. */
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
                "inline-flex min-h-11 items-center justify-center gap-2 rounded-sm px-3.5 py-2 text-sm tracking-[-0.008em]",
                "cursor-pointer select-none transition-[transform,background-color,color,box-shadow] duration-[var(--motion-fast)] ease-out",
                "active:scale-[0.985] motion-reduce:active:scale-100",
                "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]",
                "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
                selected
                    ? "bg-canvas font-semibold text-ink shadow-[var(--shadow-segment)]"
                    : "bg-transparent font-medium text-muted hover:text-ink active:bg-[#767680]/12",
                className
            )}
            {...restProps}
        >
            {children}
        </button>
    );
}

export interface ChipGroupProps extends React.HTMLAttributes<HTMLDivElement> {
    /** Uses Apple segmented track fill (`bg-[#767680]/12`); `false` uses lighter track inside tinted wells. */
    framed?: boolean;
}

export function ChipGroup({ framed = true, className, children, ...restProps }: ChipGroupProps) {
    return (
        <div
            className={cx(
                "inline-flex max-w-full flex-wrap items-center gap-1 rounded-md p-1",
                framed ? "bg-[#767680]/12" : "bg-[#767680]/10",
                className
            )}
            {...restProps}
        >
            {children}
        </div>
    );
}

export { FilterChip };
