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
 * Primary Apple System Blue CTA button (`#007AFF`, active `#0062CC`).
 * Use at most one or two per view; pair with `SecondaryButton` for secondary actions.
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
                "inline-flex min-h-12 min-w-0 max-w-full items-center justify-center gap-2 rounded-md px-5 py-3 text-center",
                "bg-primary text-[15px] font-semibold leading-none tracking-[-0.008em] text-on-primary shadow-[0_1px_2px_rgba(0,122,255,0.22)]",
                "cursor-pointer select-none transition-[transform,background-color,box-shadow] duration-[var(--motion-fast)] ease-out",
                "hover:bg-[#006EE6] active:scale-[0.985] active:bg-primary-active motion-reduce:active:scale-100",
                "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)] focus-visible:ring-offset-2",
                "disabled:cursor-not-allowed disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none",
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
