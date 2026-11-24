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
    const [openNavigationGroup, setOpenNavigationGroup] = useState<string | null>(null);
    const [isSigningOut, setIsSigningOut] = useState(false);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const isAuthPage = (AUTH_PATHS as readonly string[]).includes(pathname);
    const navigation = viewer ? navigationForRole(viewer.role, pathname) : {
        homeHref: "/", portalLabel: "University Portal", links: [], primaryLinks: [], groups: [],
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
    const topLinks = navigation.primaryLinks.map(link => <Link key={link.href} href={link.href}
        onClick={() => setOpenNavigationGroup(null)}
        aria-current={isCurrent(link.href) ? "page" : undefined}
        className={`flex min-h-11 items-center whitespace-nowrap rounded-sm px-3 text-sm transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border motion-reduce:transition-none ${isCurrent(link.href) ? "bg-surface-soft font-medium text-ink" : "font-normal text-muted hover:bg-surface-soft hover:text-ink active:text-ink"}`}>
        {link.label}
    </Link>);

    const renderNavigationChevron = (isOpen: boolean) => <svg aria-hidden="true" viewBox="0 0 16 16"
        className={`h-4 w-4 transition-transform duration-[var(--motion-fast)] ease-[var(--motion-ease)] motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}>
        <path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
    </svg>;

    const renderDesktopGroups = () => navigation.groups.map(group => {
        const groupIsCurrent = group.links.some(link => isCurrent(link.href));
        const isOpen = openNavigationGroup === group.label;
        const groupId = group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        const panelId = `${viewer?.role ?? "guest"}-nav-${groupId}-desktop`;

        return <div key={group.label} className="relative">
            <button type="button" aria-expanded={isOpen} aria-controls={panelId}
                onClick={() => setOpenNavigationGroup(current => current === group.label ? null : group.label)}
                className={`flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-sm px-3 text-sm transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border motion-reduce:transition-none ${groupIsCurrent || isOpen ? "bg-surface-soft font-medium text-ink" : "font-normal text-muted hover:bg-surface-soft hover:text-ink active:text-ink"}`}>
                {group.label}
                {renderNavigationChevron(isOpen)}
            </button>
            <div id={panelId} aria-hidden={!isOpen} inert={!isOpen}
                className={`absolute left-0 top-full z-50 mt-1 min-w-56 rounded-md border border-hairline bg-canvas p-2 transition-[opacity,transform] duration-[var(--motion-fast)] ease-[var(--motion-ease)] motion-reduce:transition-opacity ${isOpen ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none -translate-y-1 opacity-0"}`}>
                {group.links.map(link => <Link key={link.href} href={link.href}
                    onClick={() => setOpenNavigationGroup(null)}
                    aria-current={isCurrent(link.href) ? "page" : undefined}
                    className={`flex min-h-11 items-center rounded-sm px-3 py-2 text-sm transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border motion-reduce:transition-none ${isCurrent(link.href) ? "bg-surface-soft font-medium text-ink" : "text-muted hover:bg-surface-soft hover:text-ink active:bg-surface-soft active:text-ink"}`}>
                    {link.label}
                </Link>)}
            </div>
        </div>;
    });

    const renderMobileLink = (link: (typeof navigation.links)[number]) => <Link key={link.href} href={link.href}
        onClick={() => {
            setOpenNavigationGroup(null);
            setIsMobileMenuOpen(false);
        }}
        aria-current={isCurrent(link.href) ? "page" : undefined}
        className={`flex min-h-11 items-center rounded-sm px-4 py-3 text-sm transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)] active:bg-surface-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border motion-reduce:transition-none ${isCurrent(link.href) ? "bg-surface-soft font-medium text-ink" : "font-normal text-muted hover:bg-surface-soft hover:text-ink"}`}>
        {link.label}
    </Link>;

    return <header className={`sticky top-0 z-40 h-16 w-full border-b border-hairline bg-canvas text-ink ${className}`}>
        <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between px-4 md:px-6">
            <div className="flex items-center">
                <Link href={navigation.homeHref} className="flex min-h-11 shrink-0 items-center gap-2 text-base font-medium active:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border">
                    <span className="flex h-8 w-8 items-center justify-center rounded-sm bg-primary text-sm font-medium text-on-primary">G</span>
                    <span>GUC Advising</span>
                </Link>
                <nav className="ml-4 hidden shrink-0 items-center gap-1 xl:flex" aria-label="Main Navigation">
                    {topLinks}
                    {renderDesktopGroups()}
                </nav>
            </div>
            <div className="hidden items-center gap-4 xl:flex">
                {viewer ? <StatusBadge>{navigation.portalLabel}</StatusBadge> : null}
                <SecondaryButton size="sm" onClick={signOut} disabled={isSigningOut}>{isSigningOut ? "Signing out…" : "Sign out"}</SecondaryButton>
            </div>
            <div className="xl:hidden">
                <IconButton label="Open navigation menu" aria-expanded={isMobileMenuOpen} aria-controls="mobile-navigation" onClick={() => {
                    setOpenNavigationGroup(null);
                    setIsMobileMenuOpen(true);
                }}>
                    <MenuIcon open={false} />
                </IconButton>
            </div>
        </div>
        <dialog ref={dialogRef} id="mobile-navigation" aria-label="Navigation menu"
            onCancel={() => setIsMobileMenuOpen(false)} onClose={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none border-0 bg-canvas p-0 text-ink backdrop:bg-overlay">
            <div className="flex h-16 items-center justify-between border-b border-hairline px-4 md:px-6">
                <span className="text-base font-medium">GUC Advising</span>
                <IconButton label="Close navigation menu" onClick={() => setIsMobileMenuOpen(false)}><CloseIcon /></IconButton>
            </div>
            <div className="space-y-4 p-4 md:px-6">
                <nav className="flex flex-col gap-2" aria-label="Mobile Navigation">
                    {navigation.primaryLinks.map(renderMobileLink)}
                    {navigation.groups.map(group => {
                        const isOpen = openNavigationGroup === group.label;
                        const groupId = group.label.toLowerCase().replace(/[^a-z0-9]+/g, "-");
                        const panelId = `${viewer?.role ?? "guest"}-nav-${groupId}-mobile`;

                        return <div key={group.label} className="rounded-sm">
                            <button type="button" aria-expanded={isOpen} aria-controls={panelId}
                                onClick={() => setOpenNavigationGroup(current => current === group.label ? null : group.label)}
                                className={`flex min-h-11 w-full cursor-pointer items-center justify-between rounded-sm px-4 py-3 text-left text-sm transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border motion-reduce:transition-none ${group.links.some(link => isCurrent(link.href)) || isOpen ? "bg-surface-soft font-medium text-ink" : "font-normal text-muted hover:bg-surface-soft hover:text-ink active:bg-surface-soft"}`}>
                                {group.label}
                                {renderNavigationChevron(isOpen)}
                            </button>
                            <div id={panelId} aria-hidden={!isOpen} inert={!isOpen}
                                className={`grid transition-[grid-template-rows,opacity] duration-[var(--motion-fast)] ease-[var(--motion-ease)] motion-reduce:transition-opacity ${isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                                <div className="min-h-0 overflow-hidden">
                                    <div className="mt-1 flex flex-col gap-1 pl-4">
                                        {group.links.map(renderMobileLink)}
                                    </div>
                                </div>
                            </div>
                        </div>;
                    })}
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
