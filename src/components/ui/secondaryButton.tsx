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
    md: "min-h-12 rounded-lg px-6 py-4 text-base leading-none",
    sm: "min-h-11 rounded-sm px-4 py-2 text-sm",
};

const TONE_STYLES: Record<SecondaryButtonTone, string> = {
    default: "border-hairline bg-canvas text-ink active:bg-surface-soft",
    danger: "border-error-border bg-canvas text-error active:bg-error-surface",
};

/**
 * Class list for `button-secondary` from docs/DESIGN.md. Exposed so links can
 * share the exact button treatment.
 * - `md`: canvas, hairline outline, 16px / 500, 16px × 24px padding, 12px radius
 * - `sm`: small inline button (6px radius, 44px tall to sit beside text inputs)
 */
export function secondaryButtonClasses({
    size = "md",
    tone = "default",
    className,
}: SecondaryButtonStyleOptions = {}): string {
    return cx(
        "inline-flex min-w-11 max-w-full items-center justify-center gap-2 text-center",
        "border font-medium",
        "cursor-pointer select-none transition-colors duration-[var(--motion-fast)]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border focus-visible:ring-offset-2",
        "disabled:cursor-not-allowed disabled:border-border-strong disabled:bg-canvas disabled:text-muted",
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
