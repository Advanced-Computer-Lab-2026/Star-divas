"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import IconButton, { CloseIcon, MenuIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { AUTH_PATHS, LOGIN_PATH, USER_ROLES } from "@/constants";
import type { SessionUser } from "@/types/auth.types";
import { navigationForRole } from "@/utils/navigation.utils";

export interface TopNavProps { className?: string }

export default function TopNav({ className = "" }: TopNavProps) {
    const pathname = usePathname();
    const [viewer, setViewer] = useState<SessionUser | null>(null);
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isSigningOut, setIsSigningOut] = useState(false);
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
    const topLinks = navigation.links.map(link => <Link key={link.href} href={link.href}
        aria-current={isCurrent(link.href) ? "page" : undefined}
        className={`flex min-h-11 items-center whitespace-nowrap text-sm active:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border ${isCurrent(link.href) ? "font-medium text-ink" : "font-normal text-muted"}`}>
        {link.label}
    </Link>);

    return <header className={`sticky top-0 z-40 h-16 w-full border-b border-hairline bg-canvas text-ink ${expandedTopLinks ? "xl:h-auto" : ""} ${className}`}>
        <div className={`mx-auto flex h-full ${topBarWidth} items-center justify-between px-4 md:px-6 ${expandedTopLinks ? "xl:h-16" : ""}`}>
            <div className="flex items-center">
                <Link href={navigation.homeHref} className="flex min-h-11 shrink-0 items-center gap-2 text-base font-medium active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border">
                    <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-primary text-sm font-medium text-on-primary">G</span>
                    <span>GUC Advising</span>
                </Link>
                {!expandedTopLinks && <nav className="ml-6 hidden items-center gap-4 xl:flex" aria-label="Main Navigation">
                    {topLinks}
                </nav>}
            </div>
            <div className="hidden items-center gap-4 xl:flex">
                {viewer ? <StatusBadge>{navigation.portalLabel}</StatusBadge> : null}
                <SecondaryButton size="sm" onClick={signOut} disabled={isSigningOut}>{isSigningOut ? "Signing out…" : "Sign out"}</SecondaryButton>
            </div>
            <div className="xl:hidden">
                <IconButton label="Open navigation menu" aria-expanded={isMobileMenuOpen} aria-controls="mobile-navigation" onClick={() => setIsMobileMenuOpen(true)}>
                    <MenuIcon open={false} />
                </IconButton>
            </div>
        </div>
        {expandedTopLinks && <div className={`mx-auto hidden ${topBarWidth} px-4 pb-3 md:px-6 xl:block`}>
            <nav className={`flex flex-wrap items-center gap-y-1 ${viewer?.role === "coordinator" ? "justify-between gap-x-2" : "gap-x-4"}`} aria-label="Main Navigation">
                {topLinks}
            </nav>
        </div>}
        <dialog ref={dialogRef} id="mobile-navigation" aria-label="Navigation menu"
            onCancel={() => setIsMobileMenuOpen(false)} onClose={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-canvas p-0 text-ink backdrop:bg-overlay">
            <div className="flex h-16 items-center justify-between border-b border-hairline px-4 md:px-6">
                <span className="text-base font-medium">GUC Advising</span>
                <IconButton label="Close navigation menu" onClick={() => setIsMobileMenuOpen(false)}><CloseIcon /></IconButton>
            </div>
            <div className="space-y-4 p-4 md:px-6">
                <nav className="flex flex-col gap-2" aria-label="Mobile Navigation">
                    {navigation.links.map(link => <Link key={link.href} href={link.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        aria-current={isCurrent(link.href) ? "page" : undefined}
                        className={`flex min-h-11 items-center rounded-sm px-4 py-3 text-sm active:bg-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border ${isCurrent(link.href) ? "bg-surface-soft font-medium text-ink" : "font-normal text-muted"}`}>
                        {link.label}
                    </Link>)}
                </nav>
                <div className="flex items-center justify-between gap-4 border-t border-hairline pt-4">
                    <span className="text-sm text-muted">{viewer ? navigation.portalLabel : null}</span>
                    <SecondaryButton size="sm" onClick={signOut} disabled={isSigningOut}>{isSigningOut ? "Signing out…" : "Sign out"}</SecondaryButton>
                </div>
            </div>
        </dialog>
    </header>;
}

export { TopNav };
