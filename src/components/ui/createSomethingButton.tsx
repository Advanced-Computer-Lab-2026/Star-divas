import React from "react";

export type CreateButtonSize = "sm" | "md" | "lg";

export interface CreateSomethingButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    /**
     * The text displayed on the button (e.g., "Create Course Offering").
     * Overridden if `children` is provided.
     */
    label?: string;

    /**
     * Size variant of the button:
     * - `sm`: compact (12px text, 6px/12px padding)
     * - `md`: standard toolbar/header (14px text, 8px/16px padding - default)
     * - `lg`: large hero/marketing (16px text, 14px/24px padding)
     */
    size?: CreateButtonSize;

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

const SIZE_STYLES: Record<CreateButtonSize, { button: string; icon: string }> = {
    sm: {
        button: "px-6 py-4 text-base rounded-lg gap-2.5 min-h-[48px]",
        icon: "w-4 h-4",
    },
    md: {
        button: "px-6 py-4 text-base rounded-lg gap-2.5 min-h-[48px]",
        icon: "w-4 h-4",
    },
    lg: {
        button: "px-6 py-4 text-base rounded-lg gap-2.5 min-h-[48px]",
        icon: "w-4 h-4",
    },
};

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
 * Standard Primary Creation CTA Component (docs/DESIGN.md -> button-primary).
 * 
 * Configured with:
 * - Background: `bg-primary` (#181d26)
 * - Text: `text-on-primary` (#ffffff, 16px / text-base, font-medium)
 * - Corners: `rounded-lg` (12px)
 * - Padding: 16px vertical × 24px horizontal (`px-6 py-4`, min 48px touch target)
 * - Active state: `active:bg-primary-active` (#0d1218)
 * - No hover state per DESIGN.md no-hover policy
 */
export default function CreateSomethingButton({
    label = "Create",
    children,
    size = "md",
    icon,
    showIcon = true,
    isLoading = false,
    disabled,
    className = "",
    type = "button",
    ...restProps
}: CreateSomethingButtonProps) {
    const isButtonDisabled = disabled || isLoading;
    const currentSize = SIZE_STYLES[size] ?? SIZE_STYLES.md;

    return (
        <button
            type={type}
            disabled={isButtonDisabled}
            className={`
        inline-flex items-center justify-center
        bg-primary text-on-primary
        font-medium leading-none
        cursor-pointer select-none
        transition-colors duration-150 ease-in-out
        active:bg-primary-active
        focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border focus-visible:ring-offset-2
        disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none
        ${currentSize.button}
        ${className}
      `.trim().replace(/\s+/g, " ")}
            {...restProps}
        >
            {isLoading ? (
                <SpinnerIcon className={`${currentSize.icon} text-on-primary`} />
            ) : showIcon ? (
                icon ?? <DefaultPlusIcon className={`${currentSize.icon} text-on-primary`} />
            ) : null}

            <span>{children ?? label}</span>
        </button>
    );
}

export { CreateSomethingButton };
