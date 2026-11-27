"use client";

import React, { forwardRef, useId, useImperativeHandle, useRef, useState } from "react";

export interface SearchFieldProps
    extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
    /** Label above the bar; also used as the placeholder when none is given. */
    label?: string;
    helperText?: string;
    /** Buttons shown on the same row as the bar (for example Search / Clear); the hint sits under both. */
    action?: React.ReactNode;
}

/**
 * Material 3 "contained" search bar: a pill-shaped tonal surface with a leading
 * search icon and a trailing clear button that appears once text is typed.
 * Clearing fires the field's normal `onChange` with an empty value.
 */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(
    ({ label, helperText, action, id, disabled, placeholder, value, defaultValue, onChange, className = "", ...restProps }, ref) => {
        const generatedId = useId();
        const inputId = id ?? generatedId;
        const messageId = `${inputId}-message`;
        const inputRef = useRef<HTMLInputElement>(null);
        useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);
        const [uncontrolledValue, setUncontrolledValue] = useState(String(defaultValue ?? ""));
        const currentValue = value !== undefined ? String(value) : uncontrolledValue;

        const clear = () => {
            const input = inputRef.current;
            if (!input) return;
            // Use the native setter so React's onChange runs exactly as if the user deleted the text.
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
            input.dispatchEvent(new Event("input", { bubbles: true }));
            input.focus();
        };

        return (
            <div className="flex w-full min-w-0 flex-col text-left">
                {label ? (
                    <label htmlFor={inputId} className="mb-1.5 select-none text-sm font-medium text-ink">
                        {label}
                    </label>
                ) : null}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                    <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-body"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                    >
                        <circle cx="11" cy="11" r="7" />
                        <path d="m20 20-3.5-3.5" />
                    </svg>
                    <input
                        ref={inputRef}
                        id={inputId}
                        type="search"
                        role="searchbox"
                        disabled={disabled}
                        value={value}
                        defaultValue={value === undefined ? defaultValue : undefined}
                        placeholder={placeholder ?? label}
                        aria-describedby={helperText ? messageId : undefined}
                        onChange={(event) => {
                            if (value === undefined) setUncontrolledValue(event.target.value);
                            onChange?.(event);
                        }}
                        className={`h-12 w-full rounded-full border border-transparent bg-surface-container-high pl-12 pr-12 text-base text-ink transition-[background-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--motion-ease)] placeholder:text-body focus:bg-surface-strong focus:outline-none focus:ring-[3px] focus:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-60 ${className}`.trim()}
                        {...restProps}
                    />
                    {currentValue && !disabled ? (
                        <button
                            type="button"
                            onClick={clear}
                            aria-label={`Clear ${label ? label.toLowerCase() : "search"}`}
                            className="absolute right-1 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-body active:bg-surface-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                        >
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                                <path d="M6 6l12 12M18 6 6 18" />
                            </svg>
                        </button>
                    ) : null}
                </div>
                {action ? <div className="flex shrink-0 gap-2">{action}</div> : null}
                </div>
                {helperText ? <p id={messageId} className="mt-1.5 text-caption text-muted">{helperText}</p> : null}
            </div>
        );
    }
);

SearchField.displayName = "SearchField";

export default SearchField;
