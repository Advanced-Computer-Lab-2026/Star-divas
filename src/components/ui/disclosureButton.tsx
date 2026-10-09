import React from "react";
import { cx } from "@/utils/classNames";

export interface DisclosureButtonProps
    extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-expanded" | "aria-controls"> {
    expanded: boolean;
    controls: string;
}

/**
 * Text-only toggle for an expandable card, placed inside the card's heading.
 * Its hit area stretches over the nearest `relative` ancestor, so the whole header row is clickable.
 */
export default function DisclosureButton({
    expanded,
    controls,
    className,
    type = "button",
    children,
    ...restProps
}: DisclosureButtonProps) {
    return (
        <button
            type={type}
            aria-expanded={expanded}
            aria-controls={controls}
            className={cx(
                "inline-flex min-h-11 cursor-pointer items-center text-left focus-visible:outline-none",
                "after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-info-border",
                className
            )}
            {...restProps}
        >
            {children}
        </button>
    );
}

export { DisclosureButton };
