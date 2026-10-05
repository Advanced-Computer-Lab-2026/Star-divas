import React, { forwardRef } from "react";

export interface TextFieldProps
    extends React.InputHTMLAttributes<HTMLInputElement> {
    /**
     * Optional label displayed above the input field.
     */
    label?: string;

    /**
     * Optional helper text displayed underneath the input.
     */
    helperText?: string;

    /**
     * Optional validation error message.
     * When present, highlights the input border in signature coral.
     */
    error?: string;
}

/**
 * Standard Text Field Component strictly adhering to docs/DESIGN.md:
 * - Background: `bg-canvas` (#ffffff)
 * - Text color: `text-ink` (#181d26, 14px / text-sm)
 * - Placeholder: `placeholder:text-muted/60` (soft muted ink per mockup)
 * - Border: 1px hairline `border-hairline` (#dddddd)
 * - Corner radius: `rounded-sm` (6px)
 * - Height: 44px (`h-11`) with `px-4 py-3`
 * - Focus state: `focus:border-info-border focus:ring-1 focus:ring-info-border` (#458fff)
 */
export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
    (
        {
            label,
            helperText,
            error,
            id,
            disabled,
            className = "",
            ...restProps
        },
        ref
    ) => {
        // Fallback unique id for label association if none provided
        const inputId = id ?? (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);

        return (
            <div className="flex flex-col w-full text-left">
                {label ? (
                    <label
                        htmlFor={inputId}
                        className="mb-1.5 text-xs font-medium text-ink select-none"
                    >
                        {label}
                    </label>
                ) : null}

                <input
                    ref={ref}
                    id={inputId}
                    disabled={disabled}
                    className={`
            w-full h-11 px-4 py-3
            bg-canvas text-ink text-sm
            rounded-sm border
            transition-all duration-150 ease-in-out
            placeholder:text-muted/60
            focus:outline-none
            disabled:bg-surface-soft disabled:text-muted disabled:cursor-not-allowed
            ${error
                            ? "border-signature-coral focus:border-signature-coral focus:ring-1 focus:ring-signature-coral"
                            : "border-hairline focus:border-info-border focus:ring-1 focus:ring-info-border"
                        }
            ${className}
          `.trim().replace(/\s+/g, " ")}
                    {...restProps}
                />

                {error ? (
                    <p className="mt-1 text-xs text-signature-coral">{error}</p>
                ) : helperText ? (
                    <p className="mt-1 text-xs text-muted">{helperText}</p>
                ) : null}
            </div>
        );
    }
);

TextField.displayName = "TextField";

export default TextField;
