"use client";

/**
 * The one app bar for every signed-in page (Material 3 small top app bar, 64px):
 * menu button (opens the navigation drawer with every page) · brand · notifications
 * bell · account avatar (menu with My profile and Sign out, which asks for confirmation). Page links live only in the drawer.
 */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AUTH_PATHS, USER_ROLES } from "@/constants";
import type { SessionUser } from "@/types/auth.types";
import { cx } from "@/utils/classNames";
import { navigationForRole } from "@/utils/navigation.utils";
import { useTrackNavigation } from "@/components/shared/backLink";
import NavigationDrawer from "./navigationDrawer";
import NotificationsMenu from "./notificationsMenu";
import AccountMenu from "./accountMenu";

export interface TopNavProps { className?: string }

const BAR_ONLY_HREFS = new Set(["/profile", "/notifications"]);
/** Desktop width where the drawer pushes the page instead of covering it. */
const PUSH_QUERY = "(min-width: 1024px)";
const DRAWER_STORAGE_KEY = "guc-nav-drawer-open";

export default function TopNav({ className = "" }: TopNavProps) {
    useTrackNavigation();
    const pathname = usePathname();
    const [viewer, setViewer] = useState<SessionUser | null>(null);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [pushMode, setPushMode] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const isAuthPage = (AUTH_PATHS as readonly string[]).includes(pathname);
    const navigation = viewer ? navigationForRole(viewer.role, pathname) : {
        homeHref: "/", portalLabel: "University Portal", links: [],
    };
    // Profile and notifications have their own controls on the bar, so the drawer lists only pages.
    const drawerLinks = navigation.links.filter((link) => !BAR_ONLY_HREFS.has(link.href));

    // Desktop keeps the drawer open across pages (remembered); phones always start closed.
    useEffect(() => {
        const query = window.matchMedia(PUSH_QUERY);
        const apply = () => {
            setPushMode(query.matches);
            setDrawerOpen(query.matches && window.localStorage.getItem(DRAWER_STORAGE_KEY) === "true");
        };
        apply();
        query.addEventListener("change", apply);
        return () => query.removeEventListener("change", apply);
    }, []);

    const setDrawer = (next: boolean) => {
        setDrawerOpen(next);
        if (pushMode) window.localStorage.setItem(DRAWER_STORAGE_KEY, String(next));
    };

    // The body pads itself by the drawer's width while it is pushed open (see globals.css).
    const pushed = pushMode && drawerOpen && !isAuthPage;
    useEffect(() => {
        const root = document.documentElement;
        if (pushed) root.dataset.navOpen = "true";
        else delete root.dataset.navOpen;
        return () => { delete root.dataset.navOpen; };
    }, [pushed]);

    useEffect(() => {
        const updateScroll = () => setIsScrolled(window.scrollY > 4);
        updateScroll();
        window.addEventListener("scroll", updateScroll, { passive: true });
        return () => window.removeEventListener("scroll", updateScroll);
    }, []);

    // Revalidate restored pages and derive navigation from the current account,
    // including on /profile where the URL contains no role information.
    useEffect(() => {
        if (isAuthPage) return;
        const controller = new AbortController();
        const confirmSession = async () => {
            const response = await fetch("/api/auth/me", {
                cache: "no-store", credentials: "same-origin", signal: controller.signal,
            }).catch(() => null);
            if (controller.signal.aborted) return;
            if (response?.status === 401) {
                window.location.replace("/api/auth/logout");
                return;
            }
            if (response?.ok) {
                const result: { user?: SessionUser } = await response.json().catch(() => ({}));
                if (!controller.signal.aborted && result.user && USER_ROLES.includes(result.user.role)) {
                    setViewer(result.user);
                }
            }
        };
        const onPageShow = (event: PageTransitionEvent) => {
            if (event.persisted) void confirmSession();
        };
        void confirmSession();
        window.addEventListener("pageshow", onPageShow);
        return () => {
            controller.abort();
            window.removeEventListener("pageshow", onPageShow);
        };
    }, [isAuthPage, pathname]);

    if (isAuthPage) return null;

    const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
    const currentPage = drawerLinks.find((link) => isCurrent(link.href))?.label;
    const iconButton = "inline-flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-full text-body transition-colors duration-[var(--motion-fast)] active:bg-surface-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring";

    return (
        <header
            className={cx(
                "sticky top-0 z-40 w-full border-b text-ink transition-[background-color,border-color] duration-[var(--motion-standard)]",
                isScrolled ? "border-hairline bg-surface-soft" : "border-transparent bg-page-canvas",
                className
            )}
        >
            {/* Icons sit 12px inside their 48px targets. The bar's column is the page's 1280px column plus 12px each side,
                with 4px/20px padding, so visible icons and the avatar line up with the page's 16px/32px gutter. */}
            <div className="mx-auto flex h-16 max-w-[1344px] items-center gap-1 px-1 md:px-5">
                <button
                    type="button"
                    onClick={() => setDrawer(!drawerOpen)}
                    hidden={pushed}
                    aria-label="Open navigation menu"
                    aria-expanded={drawerOpen}
                    aria-controls="navigation-drawer"
                    className={iconButton}
                >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
                </button>

                <Link
                    href={navigation.homeHref}
                    aria-label="GUC Advising home"
                    hidden={pushed}
                    className="flex min-h-12 min-w-0 items-center gap-3 rounded-full pr-2 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-on-primary">G</span>
                    <span className="hidden min-w-0 flex-col leading-tight sm:flex">
                        <span className="truncate text-title-md font-semibold text-ink">GUC Advising</span>
                        {currentPage ? <span className="truncate text-caption text-muted">{currentPage}</span> : null}
                    </span>
                </Link>

                <div className="ml-auto flex shrink-0 items-center gap-1">
                    {viewer ? (
                        <Link
                            href={navigation.homeHref}
                            aria-label="Home"
                            title="Home"
                            aria-current={pathname === navigation.homeHref ? "page" : undefined}
                            className={cx(iconButton, pathname === navigation.homeHref && "bg-secondary-container text-on-secondary-container")}
                        >
                            <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M3 10.5 12 3l9 7.5" />
                                <path d="M5 9.5V21h5v-6h4v6h5V9.5" />
                            </svg>
                        </Link>
                    ) : null}
                    {viewer ? <NotificationsMenu pathname={pathname} /> : null}
                    {viewer ? <AccountMenu viewer={viewer} isProfileCurrent={isCurrent("/profile")} /> : null}
                </div>
            </div>

            <NavigationDrawer
                open={drawerOpen}
                pushMode={pushMode}
                onClose={() => setDrawer(false)}
                links={drawerLinks}
                portalLabel={navigation.portalLabel}
                homeHref={navigation.homeHref}
                isCurrent={isCurrent}
            />
        </header>
    );
}

export { TopNav };
