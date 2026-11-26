"use client";

/**
 * Material 3 basic dialog that confirms signing out: hero icon, one short centred
 * question, and right-aligned Cancel / Sign out actions. Native <dialog> so
 * focus is trapped and Escape cancels.
 */
import React, { useEffect, useRef } from "react";

interface SignOutDialogProps {
    open: boolean;
    isSigningOut: boolean;
    onCancel: () => void;
    onConfirm: () => void;
}

export default function SignOutDialog({ open, isSigningOut, onCancel, onConfirm }: SignOutDialogProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) {
            dialog.showModal();
            // Focus the dialog itself: Enter can't confirm by accident, and Cancel
            // doesn't get a focus ring that makes it look like an outlined button.
            dialog.focus();
        } else if (!open && dialog.open) {
            dialog.close();
        }
    }, [open]);

    const cancel = () => { if (!isSigningOut) onCancel(); };

    return (
        <dialog
            ref={dialogRef}
            aria-labelledby="sign-out-title"
            tabIndex={-1}
            onCancel={(event) => { event.preventDefault(); cancel(); }}
            onClick={(event) => { if (event.target === event.currentTarget) cancel(); }}
            className="sign-out-dialog fixed inset-0 m-auto w-[min(22rem,calc(100vw_-_2rem))] max-w-none rounded-[28px] border-0 bg-surface-soft p-0 focus:outline-none text-ink shadow-[var(--shadow-popover)] backdrop:bg-overlay"
        >
            <div className="flex flex-col items-center p-6 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-error-surface text-error">
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
                        <path d="M10 17l-5-5 5-5" />
                        <path d="M5 12h11" />
                    </svg>
                </span>
                <h2 id="sign-out-title" className="mt-4 text-balance text-title-lg font-semibold text-ink">
                    Are you sure you want to sign out?
                </h2>
            </div>
            <div className="flex justify-end gap-2 px-6 pb-6">
                {/* M3 hierarchy: Cancel is a low-emphasis text button, the final action is filled. */}
                <button
                    type="button"
                    onClick={cancel}
                    disabled={isSigningOut}
                    className="inline-flex min-h-10 cursor-pointer items-center rounded-full px-3 text-sm font-medium text-primary active:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                >
                    Cancel
                </button>
                <button
                    type="button"
                    onClick={onConfirm}
                    disabled={isSigningOut}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-error px-6 text-sm font-medium text-on-primary active:opacity-90 disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                >
                    {isSigningOut ? (
                        <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-on-primary border-t-transparent" />
                    ) : null}
                    {isSigningOut ? "Signing out…" : "Sign out"}
                </button>
            </div>
        </dialog>
    );
}

export { SignOutDialog };
