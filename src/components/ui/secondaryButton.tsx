import React from "react";
import { cx } from "@/utils/classNames";

export type SecondaryButtonSize = "md" | "sm";
export type SecondaryButtonTone = "default" | "danger";

interface SecondaryButtonStyleOptions {
    size?: SecondaryButtonSize;
    tone?: SecondaryButtonTone;
    className?: string;
}

const SIZE_STYLES: Record<SecondaryButtonSize, string> = {
    md: "min-h-11 rounded-md px-5 py-2.5 text-[15px] leading-none tracking-[-0.008em]",
    sm: "min-h-11 rounded-md px-3.5 py-2 text-sm tracking-[-0.006em]",
};

const TONE_STYLES: Record<SecondaryButtonTone, string> = {
    default: "border-hairline bg-canvas text-ink shadow-[var(--shadow-card)] hover:bg-surface-hover active:bg-surface-soft",
    danger: "border-error-pill-border bg-error-surface text-error hover:bg-error-pill-border/50 active:bg-error-pill-border",
};

/**
 * Class list for Apple HIG secondary push button. Exposed so links can share the exact button treatment.
 */
export function secondaryButtonClasses({
    size = "md",
    tone = "default",
    className,
}: SecondaryButtonStyleOptions = {}): string {
    return cx(
        "inline-flex min-w-11 max-w-full items-center justify-center gap-2 text-center",
        "border font-medium",
        "cursor-pointer select-none transition-[transform,background-color,border-color,color,box-shadow] duration-[var(--motion-fast)] ease-out",
        "active:scale-[0.985] motion-reduce:active:scale-100",
        "focus-visible:outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-focus-ring",
        "disabled:cursor-not-allowed disabled:border-hairline disabled:bg-surface-soft disabled:text-muted disabled:opacity-60 disabled:shadow-none disabled:active:scale-100",
        SIZE_STYLES[size],
        TONE_STYLES[tone],
        className
    );
}

export interface SecondaryButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    size?: SecondaryButtonSize;
    tone?: SecondaryButtonTone;
}

export default function SecondaryButton({
    size,
    tone,
    className,
    type = "button",
    children,
    ...restProps
}: SecondaryButtonProps) {
    return (
        <button
            type={type}
            className={secondaryButtonClasses({ size, tone, className })}
            {...restProps}
        >
            {children}
        </button>
    );
}

export { SecondaryButton };
