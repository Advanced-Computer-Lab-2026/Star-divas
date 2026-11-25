"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import type { NavigationLink } from "@/utils/navigation.utils";
import { cx } from "@/utils/classNames";

interface NavigationDrawerProps {
    open: boolean;
    onClose: () => void;
    links: NavigationLink[];
    portalLabel: string;
    homeHref: string;
    isCurrent: (href: string) => boolean;
}

/** Material 3 modal navigation drawer: every page for the signed-in role, opened from the app bar's menu button. */
export default function NavigationDrawer({ open, onClose, links, portalLabel, homeHref, isCurrent }: NavigationDrawerProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            ref={dialogRef}
            id="navigation-drawer"
            aria-label="Navigation menu"
            onCancel={onClose}
            onClose={onClose}
            onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
            className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(320px,calc(100vw-56px))] max-w-none rounded-r-2xl border-0 bg-surface-soft p-0 text-ink shadow-[var(--shadow-popover)] backdrop:bg-overlay"
        >
            <div className="flex h-full flex-col overflow-y-auto px-3 py-4">
                <div className="flex items-center justify-between px-4 pb-4">
                    <Link href={homeHref} onClick={onClose} className="flex min-h-12 items-center gap-3 rounded-full focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-on-primary">G</span>
                        <span className="flex flex-col">
                            <span className="text-title-md font-semibold text-ink">GUC Advising</span>
                            <span className="text-caption text-muted">{portalLabel}</span>
                        </span>
                    </Link>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close navigation menu"
                        className="inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-full text-body active:bg-surface-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                    >
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                    </button>
                </div>
                <nav aria-label="Main navigation" className="flex flex-col gap-1">
                    {links.map((link) => {
                        const active = isCurrent(link.href);
                        return (
                            <Link
                                key={link.href}
                                href={link.href}
                                onClick={onClose}
                                aria-current={active ? "page" : undefined}
                                className={cx(
                                    "flex min-h-14 items-center rounded-full px-4 text-sm font-medium transition-colors duration-[var(--motion-fast)]",
                                    "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring",
                                    active
                                        ? "bg-secondary-container text-on-secondary-container"
                                        : "text-body active:bg-surface-strong"
                                )}
                            >
                                {link.label}
                            </Link>
                        );
                    })}
                </nav>
            </div>
        </dialog>
    );
}

export { NavigationDrawer };
