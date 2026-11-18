"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import IconButton, { CloseIcon, MenuIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { AUTH_PATHS, LOGIN_PATH, USER_ROLES } from "@/constants";
import type { SessionUser } from "@/types/auth.types";
import { cx } from "@/utils/classNames";
import { navigationForRole } from "@/utils/navigation.utils";

export interface TopNavProps { className?: string }

export default function TopNav({ className = "" }: TopNavProps) {
    const pathname = usePathname();
    const [viewer, setViewer] = useState<SessionUser | null>(null);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isSigningOut, setIsSigningOut] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const isAuthPage = (AUTH_PATHS as readonly string[]).includes(pathname);
    const expandedTopLinks = viewer?.role === "advisingStudent" || viewer?.role === "coordinator";
    const topBarWidth = viewer?.role === "coordinator" ? "max-w-[1536px]" : "max-w-[1280px]";
    const navigation = viewer ? navigationForRole(viewer.role, pathname) : {
        homeHref: "/", portalLabel: "University Portal", links: [],
    };

    const signOut = async () => {
        if (isSigningOut) return;
        setIsSigningOut(true);
        const response = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
        window.location.assign(response?.ok ? LOGIN_PATH : "/api/auth/logout");
    };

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

    useEffect(() => {
        const dialog = dialogRef.current;
        if (isMobileMenuOpen && !isAuthPage) dialog?.showModal();
        else dialog?.close();
    }, [isMobileMenuOpen, isAuthPage]);

    useEffect(() => {
        const desktop = window.matchMedia("(min-width: 1280px)");
        const onChange = () => { if (desktop.matches) setIsMobileMenuOpen(false); };
        desktop.addEventListener("change", onChange);
        return () => desktop.removeEventListener("change", onChange);
    }, []);

    if (isAuthPage) return null;

    const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
    const topLinks = navigation.links.map(link => {
        const active = isCurrent(link.href);
        return (
            <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                    "inline-flex min-h-11 items-center whitespace-nowrap rounded-sm px-1.5 text-xs tracking-[-0.004em]",
                    "transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)]",
                    "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]",
                    active
                        ? "bg-[#007AFF]/10 font-semibold text-[#0062CC]"
                        : "font-medium text-muted hover:bg-[#767680]/8 hover:text-ink active:bg-[#767680]/14"
                )}
            >
                {link.label}
            </Link>
        );
    });

    return (
        <header
            className={cx(
                "apple-glass-nav sticky top-0 z-40 h-16 w-full text-ink transition-shadow duration-[var(--motion-standard)]",
                expandedTopLinks && "xl:h-auto",
                isScrolled && "shadow-[0_1px_0_rgba(60,60,67,0.12),0_4px_16px_rgba(0,0,0,0.04)]",
                className
            )}
        >
            <div className={cx("mx-auto flex h-full items-center justify-between gap-4 px-4 md:px-6", topBarWidth, expandedTopLinks && "xl:h-16")}>
                <div className="flex min-w-0 items-center">
                    <Link
                        href={navigation.homeHref}
                        className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-sm pr-1 text-[15px] font-semibold tracking-[-0.014em] text-ink active:opacity-75 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]"
                    >
                        <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-primary text-sm font-semibold text-on-primary shadow-[0_1px_2px_rgba(0,122,255,0.28)]">
                            G
                        </span>
                        <span>GUC Advising</span>
                    </Link>
                    {!expandedTopLinks && (
                        <nav className="ml-6 hidden items-center gap-1 xl:flex" aria-label="Main Navigation">
                            {topLinks}
                        </nav>
                    )}
                </div>
                <div className="hidden shrink-0 items-center gap-3 xl:flex">
                    {viewer ? <StatusBadge tone="neutral">{navigation.portalLabel}</StatusBadge> : null}
                    <SecondaryButton size="sm" onClick={signOut} disabled={isSigningOut}>
                        {isSigningOut ? "Signing out…" : "Sign out"}
                    </SecondaryButton>
                </div>
                <div className="xl:hidden">
                    <IconButton
                        label="Open navigation menu"
                        aria-expanded={isMobileMenuOpen}
                        aria-controls="mobile-navigation"
                        onClick={() => setIsMobileMenuOpen(true)}
                    >
                        <MenuIcon open={false} />
                    </IconButton>
                </div>
            </div>
            {expandedTopLinks && (
                <div className={cx("mx-auto hidden px-4 pb-2.5 md:px-6 xl:block", topBarWidth)}>
                    <nav
                        className={cx(
                            "flex flex-wrap items-center gap-y-1",
                            viewer?.role === "coordinator" ? "justify-between gap-x-0.5" : "gap-x-1.5"
                        )}
                        aria-label="Main Navigation"
                    >
                        {topLinks}
                    </nav>
                </div>
            )}
            <dialog
                ref={dialogRef}
                id="mobile-navigation"
                aria-label="Navigation menu"
                onCancel={() => setIsMobileMenuOpen(false)}
                onClose={() => setIsMobileMenuOpen(false)}
                className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-page-canvas p-0 text-ink backdrop:bg-overlay"
            >
                <div className="apple-glass-nav sticky top-0 z-10 flex h-16 items-center justify-between px-4 md:px-6">
                    <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-primary text-sm font-semibold text-on-primary shadow-[0_1px_2px_rgba(0,122,255,0.28)]">
                            G
                        </span>
                        <span className="text-[15px] font-semibold tracking-[-0.014em] text-ink">GUC Advising</span>
                    </div>
                    <IconButton label="Close navigation menu" onClick={() => setIsMobileMenuOpen(false)}>
                        <CloseIcon />
                    </IconButton>
                </div>
                <div className="space-y-4 p-4 md:px-6">
                    <nav
                        className="flex flex-col divide-y divide-hairline overflow-hidden rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)]"
                        aria-label="Mobile Navigation"
                    >
                        {navigation.links.map(link => {
                            const active = isCurrent(link.href);
                            return (
                                <Link
                                    key={link.href}
                                    href={link.href}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                    aria-current={active ? "page" : undefined}
                                    className={cx(
                                        "flex min-h-11 items-center justify-between px-4 py-3 text-[15px] tracking-[-0.008em]",
                                        "transition-colors duration-[var(--motion-fast)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-info-border",
                                        active
                                            ? "bg-[#007AFF]/10 font-semibold text-[#0062CC]"
                                            : "font-normal text-ink active:bg-surface-soft"
                                    )}
                                >
                                    <span>{link.label}</span>
                                    {active ? (
                                        <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                                    ) : null}
                                </Link>
                            );
                        })}
                    </nav>
                    <div className="flex items-center justify-between gap-4 rounded-lg border border-hairline bg-canvas px-4 py-3 shadow-[var(--shadow-card)]">
                        <span className="text-sm font-medium text-muted">{viewer ? navigation.portalLabel : null}</span>
                        <SecondaryButton size="sm" onClick={signOut} disabled={isSigningOut}>
                            {isSigningOut ? "Signing out…" : "Sign out"}
                        </SecondaryButton>
                    </div>
                </div>
            </dialog>
        </header>
    );
}

export { TopNav };
