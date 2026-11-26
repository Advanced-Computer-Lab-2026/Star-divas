"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import type { NavigationLink } from "@/utils/navigation.utils";
import { cx } from "@/utils/classNames";

interface NavigationDrawerProps {
    open: boolean;
    /** Desktop (≥1024px): a standard drawer that pushes the page; below that a modal drawer over a scrim. */
    pushMode: boolean;
    onClose: () => void;
    links: NavigationLink[];
    portalLabel: string;
    homeHref: string;
    isCurrent: (href: string) => boolean;
}

function DrawerBody({ onClose, onNavigate, links, portalLabel, homeHref, isCurrent }: Omit<NavigationDrawerProps, "open" | "pushMode"> & { onNavigate: () => void }) {
    return (
        <div className="flex h-full flex-col">
            {/* 64px row, same height and icon inset as the app bar, so the two line up. */}
            <div className="flex h-16 shrink-0 items-center justify-between gap-2 pl-4 pr-1">
                <Link
                    href={homeHref}
                    onClick={onNavigate}
                    className="-ml-1 flex min-h-12 min-w-0 items-center gap-3 rounded-xl px-1 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-on-primary">G</span>
                    <span className="flex min-w-0 flex-col leading-tight">
                        <span className="truncate text-title-md font-semibold text-ink">GUC Advising</span>
                        <span className="truncate text-caption text-muted">{portalLabel}</span>
                    </span>
                </Link>
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close navigation menu"
                    className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-body active:bg-surface-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                </button>
            </div>
            <div className="mx-4 border-t border-hairline" />
            <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-3">
                {links.map((link) => {
                    const active = isCurrent(link.href);
                    return (
                        <Link
                            key={link.href}
                            href={link.href}
                            onClick={onNavigate}
                            aria-current={active ? "page" : undefined}
                            className={cx(
                                "flex min-h-12 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors duration-[var(--motion-fast)]",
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
    );
}

/**
 * Material 3 navigation drawer with every page for the signed-in role.
 * Desktop: a standard drawer fixed on the left; while open, `html[data-nav-open]`
 * (set by TopNav) pads the body so the app bar and page slide right and narrow.
 * It stays open across page changes. Phones/tablets: a modal drawer over a scrim.
 */
export default function NavigationDrawer({ open, pushMode, onClose, ...body }: NavigationDrawerProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !pushMode && !dialog.open) {
            dialog.showModal();
            // Focus the drawer itself so no link opens with a focus ring.
            dialog.focus();
        }
        if ((!open || pushMode) && dialog.open) dialog.close();
    }, [open, pushMode]);

    if (pushMode) {
        return (
            <aside
                id="navigation-drawer"
                aria-label="Navigation menu"
                inert={!open}
                className={cx(
                    "fixed inset-y-0 left-0 z-50 w-[var(--nav-drawer-width)] border-r border-hairline bg-surface-soft text-ink",
                    "transition-transform duration-[var(--motion-slow)] ease-[var(--motion-ease)] motion-reduce:transition-none",
                    open ? "translate-x-0" : "-translate-x-full"
                )}
            >
                <DrawerBody {...body} onClose={onClose} onNavigate={() => undefined} />
            </aside>
        );
    }

    return (
        <dialog
            ref={dialogRef}
            id="navigation-drawer"
            aria-label="Navigation menu"
            tabIndex={-1}
            onCancel={onClose}
            onClose={onClose}
            onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
            className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(var(--nav-drawer-width),calc(100vw-56px))] max-w-none rounded-r-2xl border-0 bg-surface-soft p-0 text-ink shadow-[var(--shadow-popover)] focus:outline-none backdrop:bg-overlay"
        >
            <DrawerBody {...body} onClose={onClose} onNavigate={onClose} />
        </dialog>
    );
}

export { NavigationDrawer };
