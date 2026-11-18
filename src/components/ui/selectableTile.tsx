import React from "react";
import { cx } from "@/utils/classNames";

export interface SelectableTileProps
    extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed"> {
    selected: boolean;
}

/** Multi-line Apple grouped toggle card (`aria-pressed`); selected uses System Blue tint and border. */
export default function SelectableTile({
    selected,
    className,
    type = "button",
    children,
    ...restProps
}: SelectableTileProps) {
    return (
        <button
            type={type}
            aria-pressed={selected}
            className={cx(
                "flex min-h-11 w-full flex-col gap-1 rounded-lg border p-4 text-left text-sm tracking-[-0.008em]",
                "cursor-pointer select-none transition-[transform,background-color,border-color,box-shadow] duration-[var(--motion-fast)] ease-out",
                "active:scale-[0.985] motion-reduce:active:scale-100",
                "focus-visible:outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]",
                "disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100",
                selected
                    ? "border-primary bg-info-surface/65 ring-1 ring-primary/25 shadow-[var(--shadow-card)]"
                    : "border-hairline bg-canvas shadow-[var(--shadow-card)] hover:bg-surface-hover active:bg-surface-soft",
                className
            )}
            {...restProps}
        >
            {children}
        </button>
    );
}

export { SelectableTile };
