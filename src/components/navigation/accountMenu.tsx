"use client";

/**
 * Avatar button on the app bar that opens an account card (Material 3 menu):
 * a primary-container header with the initials, name, email and role, then
 * "My profile" and "Sign out" items. Sign out asks for confirmation first.
 */
import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { LOGIN_PATH, USER_ROLE_LABELS } from "@/constants";
import type { SessionUser } from "@/types/auth.types";
import { cx } from "@/utils/classNames";
import SignOutDialog from "./signOutDialog";

interface AccountMenuProps {
    viewer: SessionUser;
    isProfileCurrent: boolean;
}

function initials(fullName: string) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

const itemClass = "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition-colors duration-[var(--motion-fast)] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring";

export default function AccountMenu({ viewer, isProfileCurrent }: AccountMenuProps) {
    const [open, setOpen] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [isSigningOut, setIsSigningOut] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const menuId = useId();
    const avatar = initials(viewer.fullName);

    useEffect(() => {
        if (!open) return;
        const onPointer = (event: PointerEvent) => {
            if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
        };
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setOpen(false);
                buttonRef.current?.focus();
            }
        };
        document.addEventListener("pointerdown", onPointer);
        document.addEventListener("keydown", onKey);
        // Focus the menu itself (no item outlined on open); arrow keys then move to the items.
        rootRef.current?.querySelector<HTMLElement>("[role=menu]")?.focus();
        return () => {
            document.removeEventListener("pointerdown", onPointer);
            document.removeEventListener("keydown", onKey);
        };
    }, [open]);

    const onMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]"));
        const index = items.indexOf(document.activeElement as HTMLElement);
        const next = event.key === "ArrowDown" ? (index + 1) % items.length : (index - 1 + items.length) % items.length;
        items[next]?.focus();
    };

    const signOut = async () => {
        if (isSigningOut) return;
        setIsSigningOut(true);
        const response = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
        window.location.assign(response?.ok ? LOGIN_PATH : "/api/auth/logout");
    };

    return (
        <div ref={rootRef} className="relative">
            <button
                ref={buttonRef}
                type="button"
                onClick={() => setOpen((value) => !value)}
                aria-label={`Account menu, ${viewer.fullName}`}
                title="Account"
                aria-haspopup="menu"
                aria-expanded={open}
                aria-controls={menuId}
                className="inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full active:bg-surface-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
            >
                <span className={cx(
                    "flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary transition-shadow duration-[var(--motion-standard)]",
                    (open || isProfileCurrent) && "ring-[3px] ring-primary-container"
                )}>
                    {avatar}
                </span>
            </button>

            <div
                id={menuId}
                role="menu"
                tabIndex={-1}
                aria-label="Account"
                aria-hidden={!open}
                inert={!open}
                data-open={open ? "true" : "false"}
                onKeyDown={onMenuKeyDown}
                className="account-menu absolute right-0 top-14 z-50 focus:outline-none w-[min(18rem,calc(100vw_-_1rem))] origin-top-right overflow-hidden rounded-2xl border border-hairline bg-canvas shadow-[var(--shadow-popover)]"
            >
                {/* Identity header: a soft primary-container band with a larger avatar. */}
                <div className="flex items-center gap-3 bg-primary-container p-4">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-base font-semibold text-on-primary ring-4 ring-canvas">
                        {avatar}
                    </span>
                    <div className="min-w-0">
                        <p className="truncate text-title-md font-semibold text-on-primary-container">{viewer.fullName}</p>
                        <p className="truncate text-caption text-on-primary-container/80">{viewer.email}</p>
                        <span className="mt-1 inline-flex items-center rounded-full bg-canvas px-2 py-0.5 text-caption font-medium text-primary">
                            {USER_ROLE_LABELS[viewer.role]}
                        </span>
                    </div>
                </div>

                <div className="p-2">
                    <Link
                        href="/profile"
                        role="menuitem"
                        aria-current={isProfileCurrent ? "page" : undefined}
                        onClick={() => setOpen(false)}
                        className={cx(itemClass, "text-ink active:bg-surface-hover")}
                    >
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <circle cx="12" cy="8" r="4" />
                            <path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" />
                        </svg>
                        <span className="flex-1">My profile</span>
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                    </Link>

                    <div className="my-1 border-t border-hairline" role="separator" />

                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setOpen(false); setConfirming(true); }}
                        className={cx(itemClass, "text-error active:bg-error-surface")}
                    >
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
                            <path d="M10 17l-5-5 5-5" />
                            <path d="M5 12h11" />
                        </svg>
                        Sign out
                    </button>
                </div>
            </div>

            <SignOutDialog
                open={confirming}
                isSigningOut={isSigningOut}
                onCancel={() => { setConfirming(false); buttonRef.current?.focus(); }}
                onConfirm={signOut}
            />
        </div>
    );
}

export { AccountMenu };
