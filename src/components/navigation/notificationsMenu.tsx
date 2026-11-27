"use client";

/**
 * App-bar bell: shows the signed-in user's unread count and opens the
 * Notifications page directly. Reuses GET /api/notifications?limit=1 for the count.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { cx } from "@/utils/classNames";

const POLL_MS = 60_000;
/** Window event (detail: unread count) the Notifications page fires after loading or marking read. */
export const NOTIFICATIONS_UNREAD_EVENT = "notifications:unread";

export default function NotificationsMenu({ pathname }: { pathname: string }) {
    const [unread, setUnread] = useState(0);
    const active = pathname === "/notifications";

    // Keep the badge current: on every page change and once a minute.
    useEffect(() => {
        let cancelled = false;
        const refreshCount = async () => {
            const response = await fetch("/api/notifications?limit=1", { cache: "no-store", credentials: "same-origin" }).catch(() => null);
            const body = response?.ok ? await response.json().catch(() => null) : null;
            if (!cancelled && typeof body?.data?.unreadCount === "number") setUnread(body.data.unreadCount);
        };
        const onUnread = (event: Event) => {
            const count = (event as CustomEvent<number>).detail;
            if (typeof count === "number") setUnread(count);
        };
        void refreshCount();
        const timer = setInterval(refreshCount, POLL_MS);
        window.addEventListener(NOTIFICATIONS_UNREAD_EVENT, onUnread);
        return () => { cancelled = true; clearInterval(timer); window.removeEventListener(NOTIFICATIONS_UNREAD_EVENT, onUnread); };
    }, [pathname]);

    return (
        <Link
            href="/notifications"
            aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
            title="Notifications"
            aria-current={active ? "page" : undefined}
            className={cx(
                "relative inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition-colors duration-[var(--motion-fast)]",
                "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring",
                active ? "bg-secondary-container text-on-secondary-container" : "text-body active:bg-surface-strong"
            )}
        >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
                <path d="M10.3 20a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            {unread > 0 ? (
                <span className="absolute right-2 top-2 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-error px-1 text-[11px] font-semibold leading-none text-on-primary tabular-nums">
                    {unread > 99 ? "99+" : unread}
                </span>
            ) : null}
        </Link>
    );
}

export { NotificationsMenu };
