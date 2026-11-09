import React from "react";
import { cx } from "@/utils/classNames";

export interface CreateSomethingButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    /**
     * The text displayed on the button (e.g., "Create Course Offering").
     * Overridden if `children` is provided.
     */
    label?: string;

    /**
     * Optional custom leading icon.
     * If omitted and `showIcon` is true, a standard plus (+) icon is shown.
     */
    icon?: React.ReactNode;

    /**
     * Whether to display the leading plus icon.
     * Defaults to `true`.
     */
    showIcon?: boolean;

    /**
     * Shows a loading spinner and disables interactions.
     */
    isLoading?: boolean;
}

function DefaultPlusIcon({ className = "w-4 h-4" }: { className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <line x1="8" y1="3" x2="8" y2="13" />
            <line x1="3" y1="8" x2="13" y2="8" />
        </svg>
    );
}

function SpinnerIcon({ className = "w-4 h-4 animate-spin" }: { className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
        >
            <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
            />
            <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
        </svg>
    );
}

/**
 * Primary CTA (docs/DESIGN.md -> button-primary). Use at most one per viewport;
 * pair it with `SecondaryButton` for every other action.
 *
 * - Background: `bg-primary`, text: `text-on-primary`, 16px / 500
 * - Corners: `rounded-lg` (12px)
 * - Padding: 16px × 24px with a 16px line box, giving the documented 48px touch target
 * - Active state: `active:bg-primary-active`; no hover state
 */
export default function CreateSomethingButton({
    label = "Create",
    children,
    icon,
    showIcon = true,
    isLoading = false,
    disabled,
    className = "",
    type = "button",
    ...restProps
}: CreateSomethingButtonProps) {
    const isButtonDisabled = disabled || isLoading;

    return (
        <button
            type={type}
            disabled={isButtonDisabled}
            aria-busy={isLoading || undefined}
            className={cx(
                "inline-flex min-h-12 min-w-0 max-w-full items-center justify-center gap-2 rounded-lg px-6 py-4 text-center",
                "bg-primary text-base font-medium leading-none text-on-primary",
                "cursor-pointer select-none transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)]",
                "active:bg-primary-active",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border focus-visible:ring-offset-2",
                "disabled:cursor-not-allowed disabled:pointer-events-none disabled:opacity-50",
                className
            )}
            {...restProps}
        >
            {isLoading ? (
                <SpinnerIcon className="h-4 w-4 animate-spin text-on-primary" />
            ) : showIcon ? (
                icon ?? <DefaultPlusIcon className="h-4 w-4 text-on-primary" />
            ) : null}

            <span>{children ?? label}</span>
        </button>
    );
}

export { CreateSomethingButton };
