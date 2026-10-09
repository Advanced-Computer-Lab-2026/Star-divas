import React from "react";

export interface PasswordToggleProps {
    shown: boolean;
    onToggle: () => void;
    /** What the toggle reveals, used in the accessible name. */
    fieldLabel?: string;
}

/** Show/hide control for `TextField`'s `trailing` slot; 44px tall to match the input. */
export default function PasswordToggle({ shown, onToggle, fieldLabel = "password" }: PasswordToggleProps) {
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-pressed={shown}
            aria-label={`Show ${fieldLabel}`}
            className="inline-flex h-11 cursor-pointer items-center rounded-sm px-3 text-sm font-medium text-muted active:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border"
        >
            {shown ? "Hide" : "Show"}
        </button>
    );
}

export { PasswordToggle };
