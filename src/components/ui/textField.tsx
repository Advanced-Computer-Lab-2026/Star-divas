import React, { forwardRef, useId } from "react";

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
     * When present, highlights the input border with the `error-border` token.
     */
    error?: string;

    /**
     * Optional control rendered inside the right edge of the input,
     * such as a show/hide password toggle.
     */
    trailing?: React.ReactNode;
}

/**
 * Standard Text Field Component strictly adhering to docs/DESIGN.md:
 * - Background: `bg-canvas` (#ffffff)
 * - Text color: `text-ink` (#181d26, 14px / text-sm)
 * - Placeholder: `placeholder:text-border-strong` (soft muted ink per mockup)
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
            trailing,
            id,
            disabled,
            className = "",
            ...restProps
        },
        ref
    ) => {
        const generatedId = useId();
        const inputId = id ?? generatedId;
        const messageId = `${inputId}-message`;
        const message = error || helperText;

        return (
            <div className="flex min-w-0 flex-col w-full text-left">
                {label ? (
                    <label
                        htmlFor={inputId}
                        className="mb-2 text-sm font-medium text-ink select-none"
                    >
                        {label}
                    </label>
                ) : null}

                <div className="relative">
                <input
                    ref={ref}
                    id={inputId}
                    disabled={disabled}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={message ? messageId : undefined}
                    className={`
            w-full h-11 px-4 py-3
            bg-canvas text-ink text-sm
            rounded-sm border
            transition-all duration-[var(--motion-fast)] ease-[var(--motion-ease)]
            placeholder:text-muted
            focus:outline-none
            disabled:bg-surface-soft disabled:text-muted disabled:cursor-not-allowed
            ${error
                            ? "border-error-border focus:border-error-border focus:ring-1 focus:ring-error-border"
                            : "border-border-strong focus:border-info-border focus:ring-1 focus:ring-info-border"
                        }
            ${trailing ? "pr-16" : ""}
            ${className}
          `.trim().replace(/\s+/g, " ")}
                    {...restProps}
                />
                {trailing ? (
                    <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>
                ) : null}
                </div>

                {error ? (
                    <p id={messageId} className="mt-1 text-sm text-error">{error}</p>
                ) : helperText ? (
                    <p id={messageId} className="mt-1 text-sm text-muted">{helperText}</p>
                ) : null}
            </div>
        );
    }
);

TextField.displayName = "TextField";

export default TextField;
