import React from "react";
import { cx } from "@/utils/classNames";

export type IconButtonSize = "md" | "sm";
export type IconButtonTone = "default" | "danger";

export interface IconButtonProps
    extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
    /** Accessible name; icon buttons have no visible text. */
    label: string;
    /**
     * - `md`: 44px circular control with a hairline outline
     * - `sm`: 44px borderless variant for controls nested inside tags
     */
    size?: IconButtonSize;
    tone?: IconButtonTone;
}

const SIZE_STYLES: Record<IconButtonSize, string> = {
    md: "h-11 w-11",
    sm: "h-11 w-11",
};

const SIZE_BORDER: Record<IconButtonSize, string> = {
    md: "border shadow-[var(--shadow-card)]",
    sm: "border-0",
};

const TONE_STYLES: Record<IconButtonTone, string> = {
    default: "border-hairline bg-canvas text-ink hover:bg-surface-hover active:bg-surface-soft disabled:text-border-strong disabled:shadow-none",
    danger: "border-error-pill-border bg-error-surface text-error hover:bg-error-pill-border/50 active:bg-error-pill-border disabled:text-border-strong disabled:shadow-none",
};

export default function IconButton({
    label,
    size = "md",
    tone = "default",
    className,
    type = "button",
    children,
    ...restProps
}: IconButtonProps) {
    return (
        <button
            type={type}
            aria-label={label}
            title={label}
            className={cx(
                "inline-flex shrink-0 items-center justify-center rounded-full",
                "cursor-pointer select-none transition-[transform,background-color,border-color] duration-[var(--motion-fast)] ease-out",
                "active:scale-[0.96] motion-reduce:active:scale-100",
                "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring",
                "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100",
                SIZE_STYLES[size],
                SIZE_BORDER[size],
                TONE_STYLES[tone],
                className
            )}
            {...restProps}
        >
            {children}
        </button>
    );
}

export function CloseIcon({ className = "h-4 w-4" }: { className?: string }) {
    return (
        <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
    );
}

export function ArrowIcon({
    direction,
    className = "h-4 w-4",
}: {
    direction: "up" | "down";
    className?: string;
}) {
    return (
        <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {direction === "up" ? <path d="M8 13V3M4 7l4-4 4 4" /> : <path d="M8 3v10M4 9l4 4 4-4" />}
        </svg>
    );
}

export function MenuIcon({ open, className = "h-5 w-5" }: { open: boolean; className?: string }) {
    return (
        <svg className={className} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M5 5L15 15M15 5L5 15" /> : <path d="M3 6h14M3 10h14M3 14h14" />}
        </svg>
    );
}

export { IconButton };
