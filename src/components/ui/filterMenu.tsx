"use client";

/**
 * "Filters" button that sits beside a SearchField and opens a dropdown panel holding
 * the page's filter controls. The panel keeps its children mounted while closed so
 * filter state and in-flight requests are untouched.
 */
import React, { useEffect, useId, useRef, useState } from "react";
import { cx } from "@/utils/classNames";

interface FilterMenuProps {
    /** Number of filters that differ from their default; shown on the button. */
    activeCount?: number;
    /** Resets every filter; shows "Clear all" when provided. */
    onClear?: () => void;
    children: React.ReactNode;
    /** Grid columns inside the panel on wider screens. */
    columns?: 1 | 2;
    /** Inside a form whose filters apply on submit: "Done" submits the form (labelled "Apply"). */
    submitOnDone?: boolean;
    /** Filters apply only when confirmed: "Done" becomes "Apply" and calls this (use when the menu sits inside another form). */
    onApply?: () => void;
}

export default function FilterMenu({ activeCount = 0, onClear, children, columns = 2, submitOnDone = false, onApply }: FilterMenuProps) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const panelId = useId();

    useEffect(() => {
        if (!open) return;
        const onPointer = (event: PointerEvent) => {
            const target = event.target as Element;
            // Dropdown option lists may render outside the panel's box; keep the panel open for those.
            if (rootRef.current?.contains(target) || target.closest?.("[role=listbox],[role=option]")) return;
            setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) setOpen(false); };
        document.addEventListener("pointerdown", onPointer);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("pointerdown", onPointer);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-expanded={open}
                aria-controls={panelId}
                className={cx(
                    "inline-flex h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-[var(--motion-fast)]",
                    "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring",
                    open || activeCount > 0
                        ? "border-transparent bg-secondary-container text-on-secondary-container"
                        : "border-border-strong bg-canvas text-ink active:bg-surface-strong"
                )}
            >
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M4 6h16M7 12h10M10 18h4" />
                </svg>
                Filters
                {activeCount > 0 ? (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-caption font-semibold text-on-primary tabular-nums">
                        {activeCount}
                        <span className="sr-only"> active</span>
                    </span>
                ) : null}
            </button>

            <div
                id={panelId}
                role="region"
                aria-label="Filters"
                hidden={!open}
                className="absolute right-0 top-14 z-30 w-[min(640px,calc(100vw-32px))] rounded-2xl border border-hairline bg-canvas p-4 shadow-[var(--shadow-popover)]"
            >
                <div className={cx("grid gap-4", columns === 2 && "sm:grid-cols-2")}>{children}</div>
                <div className="mt-4 flex items-center justify-end gap-2 border-t border-hairline pt-4">
                    {onClear ? (
                        <button
                            type="button"
                            onClick={onClear}
                            disabled={activeCount === 0}
                            className="inline-flex min-h-10 cursor-pointer items-center rounded-full px-4 text-sm font-medium text-primary active:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                        >
                            Clear all
                        </button>
                    ) : null}
                    <button
                        type={submitOnDone ? "submit" : "button"}
                        onClick={() => { onApply?.(); setOpen(false); }}
                        className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-primary px-5 text-sm font-medium text-on-primary active:bg-primary-active focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                    >
                        {submitOnDone || onApply ? "Apply" : "Done"}
                    </button>
                </div>
            </div>
        </div>
    );
}

export { FilterMenu };
