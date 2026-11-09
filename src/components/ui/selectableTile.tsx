import React from "react";
import { cx } from "@/utils/classNames";

export interface SelectableTileProps
    extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-pressed"> {
    selected: boolean;
}

/** Multi-line toggle card (e.g. pick a slot); selected uses the standard border-strong / surface-soft treatment. */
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
                "flex min-h-11 w-full flex-col gap-1 rounded-md border p-4 text-left text-sm",
                "cursor-pointer select-none transition-colors duration-[var(--motion-fast)]",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border focus-visible:ring-offset-2",
                "disabled:cursor-not-allowed disabled:text-border-strong",
                selected ? "border-border-strong bg-surface-soft" : "border-hairline bg-canvas active:bg-surface-soft",
                className
            )}
            {...restProps}
        >
            {children}
        </button>
    );
}

export { SelectableTile };
