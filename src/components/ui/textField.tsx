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
 * Apple HIG inset TextField (`rounded-[10px]`, 44px height, soft gray input well transitioning to crisp white on focus).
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
                        className="mb-1.5 text-sm font-medium tracking-[-0.008em] text-ink select-none"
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
            w-full h-11 px-3.5 py-2.5
            bg-[#F7F7FA] text-ink text-sm tracking-[-0.008em]
            rounded-md border
            transition-[background-color,border-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--motion-ease)]
            placeholder:text-muted
            hover:bg-surface-soft/75 focus:bg-canvas focus:outline-none
            disabled:bg-surface-soft disabled:text-muted disabled:opacity-70 disabled:cursor-not-allowed
            ${error
                                ? "border-error-border bg-error-surface/40 focus:border-error-border focus:ring-[3px] focus:ring-[rgba(215,0,21,0.22)]"
                                : "border-[rgba(60,60,67,0.24)] focus:border-primary focus:ring-[3px] focus:ring-[rgba(0,122,255,0.35)]"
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
                    <p id={messageId} className="mt-1.5 text-caption font-medium text-error">{error}</p>
                ) : helperText ? (
                    <p id={messageId} className="mt-1.5 text-caption text-muted">{helperText}</p>
                ) : null}
            </div>
        );
    }
);

TextField.displayName = "TextField";

export default TextField;
