"use client";

/**
 * Material 3 filled text field: `surface-container-high` container with a 4px top
 * radius, a floating label, a 1px active indicator that becomes 2px primary on focus,
 * optional leading icon, and supporting/error text with an optional character count.
 * Pass `multiline` for a textarea, `as="select"` with `<option>` children for a picker.
 */
import React, { useId } from "react";
import { cx } from "@/utils/classNames";

type BaseProps = {
    label: string;
    supportingText?: string;
    error?: string | null;
    leadingIcon?: React.ReactNode;
    /** Shows "used / max" on the right of the supporting line. */
    maxLength?: number;
    className?: string;
    /** Ref to the underlying input, textarea or select (e.g. to focus it). */
    controlRef?: React.Ref<HTMLElement | null> | React.RefObject<HTMLTextAreaElement | null>;
};

type InputProps = BaseProps & { as?: "input"; multiline?: false } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "className" | "maxLength">;
type TextareaProps = BaseProps & { as?: "input"; multiline: true } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "className" | "maxLength">;
type SelectProps = BaseProps & { as: "select"; multiline?: false } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "className">;

export type FilledTextFieldProps = InputProps | TextareaProps | SelectProps;

export default function FilledTextField(props: FilledTextFieldProps) {
    const { label, supportingText, error, leadingIcon, maxLength, className, as, multiline, controlRef, ...rest } = props;
    const id = useId();
    const helpId = `${id}-help`;
    const value = "value" in rest ? rest.value : undefined;
    const count = typeof value === "string" ? value.length : 0;
    const hasHelp = Boolean(error || supportingText || maxLength);

    const control = cx(
        "peer w-full bg-transparent px-4 pb-2 pt-6 text-base text-ink outline-none placeholder:text-transparent",
        leadingIcon ? "pl-12" : null,
        multiline && "min-h-28 resize-y",
        as === "select" && "cursor-pointer appearance-none pr-10",
    );
    const shared = {
        id,
        ref: controlRef as React.Ref<never>,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": hasHelp ? helpId : undefined,
        className: control,
    };

    return (
        <div className={cx("min-w-0", className)}>
            <div className={cx(
                "group relative rounded-t-[4px] bg-surface-container-high transition-colors duration-[var(--motion-fast)]",
                "border-b focus-within:border-b-2",
                error ? "border-error focus-within:border-error" : "border-border-strong focus-within:border-primary",
            )}>
                {leadingIcon ? (
                    <span aria-hidden="true" className="pointer-events-none absolute left-3 top-4 flex h-6 w-6 items-center justify-center text-muted">
                        {leadingIcon}
                    </span>
                ) : null}
                {as === "select" ? (
                    <select {...(rest as React.SelectHTMLAttributes<HTMLSelectElement>)} {...shared} />
                ) : multiline ? (
                    <textarea {...(rest as React.TextareaHTMLAttributes<HTMLTextAreaElement>)} maxLength={maxLength} placeholder=" " {...shared} />
                ) : (
                    <input {...(rest as React.InputHTMLAttributes<HTMLInputElement>)} maxLength={maxLength} placeholder=" " {...shared} />
                )}
                <label
                    htmlFor={id}
                    className={cx(
                        "pointer-events-none absolute top-2 text-caption transition-all duration-[var(--motion-fast)]",
                        leadingIcon ? "left-12" : "left-4",
                        error ? "text-error" : "text-muted peer-focus:text-primary",
                        as !== "select" && "peer-placeholder-shown:top-4 peer-placeholder-shown:text-base peer-focus:top-2 peer-focus:text-caption",
                    )}
                >
                    {label}
                </label>
                {as === "select" ? (
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute right-3 top-4 h-6 w-6 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 10l5 5 5-5" /></svg>
                ) : null}
            </div>
            {hasHelp ? (
                <div id={helpId} className="flex gap-4 px-4 pt-1 text-caption">
                    <span className={cx("flex-1", error ? "text-error" : "text-muted")} role={error ? "alert" : undefined}>{error || supportingText}</span>
                    {maxLength ? <span className="tabular-nums text-muted">{count}/{maxLength}</span> : null}
                </div>
            ) : null}
        </div>
    );
}

export { FilledTextField };
