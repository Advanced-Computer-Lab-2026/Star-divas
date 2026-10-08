"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import IconButton, { MenuIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { AUTH_PATHS, LOGIN_PATH } from "@/constants/auth";

export interface TopNavProps {
    className?: string;
}

const ADMIN_LINKS = [
    { label: "Course Catalogue", href: "/admin/courses" },
    { label: "Course Offerings", href: "/admin/course-offerings" },
    { label: "Student directory", href: "/coordinator/students" },
    { label: "Schedules", href: "/admin/schedules" },
    { label: "Terms", href: "/admin/terms" },
    { label: "Requests", href: "/admin/requests" },
];

const COORDINATOR_LINKS = [
    { label: "Students", href: "/coordinator/students" },
    { label: "Advisors", href: "/coordinator/advisors" },
    { label: "Schedule Templates", href: "/coordinator/schedule-templates" },
];

const STUDENT_LINKS = [
    { label: "Schedule", href: "/student/schedule" },
    { label: "Academic History", href: "/student/academic-history" },
    { label: "Transcript", href: "/student/transcript" },
    { label: "Preferences", href: "/student/preferences" },
];

/**
 * TopNav Component strictly adhering to docs/DESIGN.md:
 * - Height: 64px (h-16) pinned to top
 * - Background: canvas (#ffffff) with hairline border-b (#dddddd)
 * - Typography: body-md (14px, 400 font-normal)
 * - Gaps: 32px (24px + 8px extra) after wordmark, 24px between links, 16px between right actions
 * - Max width: 1280px centered; 16px gutters below 768px, 24px from 768px
 * - No hover states (default and active/pressed only)
 * - Responsive: collapsible hamburger on mobile (< 768px)
 */
export default function TopNav({ className = "" }: TopNavProps) {
    const pathname = usePathname();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const isAdmin = pathname.startsWith("/admin");
    const isCoordinator = pathname.startsWith("/coordinator");
    const isAdvising =
        isCoordinator || pathname.startsWith("/advising") || pathname.startsWith("/advisor");
    const studentId = pathname.match(/^\/advising\/students\/([^/]+)/)?.[1];
    const navLinks = isAdmin
        ? ADMIN_LINKS
        : isCoordinator
          ? studentId
              ? [
                      {
                        label: "Academic History",
                        href: `/advising/students/${studentId}/academic-history`,
                      },
                      {
                        label: "Transcript",
                        href: `/advising/students/${studentId}/transcript`,
                      },
                      {
                        label: "Schedule Workspace",
                        href: `/advising/students/${studentId}/schedule`,
                      },
                ]
              : COORDINATOR_LINKS
          : isAdvising
            ? studentId
              ? [
                      {
                        label: "Academic History",
                        href: `/advising/students/${studentId}/academic-history`,
                      },
                      {
                        label: "Transcript",
                        href: `/advising/students/${studentId}/transcript`,
                      },
                      {
                        label: "Schedule Workspace",
                        href: `/advising/students/${studentId}/schedule`,
                      },
                ]
              : []
          : pathname === "/"
            ? []
            : STUDENT_LINKS;
    const portalLabel = isAdmin
        ? "Admin Portal"
        : isCoordinator
          ? "Coordinator Portal"
          : isAdvising
            ? "Advising Portal"
            : "Student Portal";
    const homeHref = isAdmin
        ? "/admin/course-offerings"
        : isAdvising
          ? studentId
            ? `/advising/students/${studentId}/academic-history`
            : isCoordinator
              ? "/coordinator/advisors"
              : "/advisor/students"
          : pathname === "/"
            ? "/"
            : "/student/academic-history";
    const signOut = async () => {
        const response = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
        // A full page load drops every page cached for the signed-out user. If the
        // request failed, the GET route clears the cookie itself before redirecting.
        window.location.assign(response?.ok ? LOGIN_PATH : "/api/auth/logout");
    };

    // The browser can show a stored copy of a page without asking the server,
    // for example on Back after signing out. Confirm the session whenever a page
    // loads or is restored; a rejected session is cleared and sent to the login page.
    const isAuthPage = (AUTH_PATHS as readonly string[]).includes(pathname);
    useEffect(() => {
        if (isAuthPage) return;
        let active = true;
        const confirmSession = async () => {
            const response = await fetch("/api/auth/me", { cache: "no-store" }).catch(() => null);
            if (active && response?.status === 401) window.location.replace("/api/auth/logout");
        };
        const onPageShow = (event: PageTransitionEvent) => {
            if (event.persisted) void confirmSession();
        };
        void confirmSession();
        window.addEventListener("pageshow", onPageShow);
        return () => {
            active = false;
            window.removeEventListener("pageshow", onPageShow);
        };
    }, [isAuthPage]);

    // The log-in and password-reset screens have no navigation.
    if (isAuthPage) return null;

    return (
        <header
            className={`
        sticky top-0 z-40 w-full h-16
        bg-canvas border-b border-hairline
        text-ink select-none
        ${className}
      `.trim().replace(/\s+/g, " ")}
        >
            <div className="max-w-[1280px] mx-auto h-full px-4 md:px-6 flex items-center justify-between">
                {/* Left Cluster: Wordmark + Primary Navigation */}
                <div className="flex items-center">
                    {/* Wordmark */}
                    <Link
                        href={homeHref}
                        className="flex items-center gap-2 font-medium text-base text-ink shrink-0 active:opacity-75"
                    >
                        <span className="w-7 h-7 rounded-sm bg-primary text-on-primary flex items-center justify-center text-sm font-medium">
                            G
                        </span>
                        <span>GUC Advising</span>
                    </Link>

                    {/* Gap: 32px between wordmark and links (24px + 8px extra per DESIGN.md) */}
                    <div className="w-8 shrink-0 hidden md:block" aria-hidden="true" />

                    {/* Desktop Navigation Links (24px gap between links per DESIGN.md) */}
                    <nav className="hidden md:flex items-center gap-6" aria-label="Main Navigation">
                        {navLinks.map((link) => {
                            const isActive =
                                pathname === link.href ||
                                (link.href !== "/" && pathname?.startsWith(link.href));

                            return (
                                <Link
                                    key={link.href}
                                    href={link.href}
                                    className={`text-sm font-normal transition-colors active:text-ink ${isActive ? "text-ink font-medium" : "text-muted active:text-ink"}`}
                                >
                                    {link.label}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                {/* Right Cluster: Actions (16px gap between actions per DESIGN.md) */}
                <div className="flex items-center gap-4">
                    <div className="hidden md:flex items-center gap-4">
                        <StatusBadge>{portalLabel}</StatusBadge>
                        <SecondaryButton size="sm" onClick={signOut}>
                            Sign Out
                        </SecondaryButton>
                    </div>

                    {/* Mobile Hamburger Button (< 768px) */}
                    <div className="md:hidden">
                        <IconButton
                            label={isMobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                            aria-expanded={isMobileMenuOpen}
                        >
                            <MenuIcon open={isMobileMenuOpen} />
                        </IconButton>
                    </div>
                </div>
            </div>

            {/* Mobile Navigation Sheet */}
            {isMobileMenuOpen ? (
                <div className="fixed inset-x-0 bottom-0 top-16 md:hidden bg-canvas border-b border-hairline px-4 py-4 space-y-3">
                    <nav className="flex flex-col space-y-2">
                        {navLinks.map((link) => {
                            const isActive =
                                pathname === link.href ||
                                (link.href !== "/" && pathname?.startsWith(link.href));

                            return (
                                <Link
                                    key={link.href}
                                    href={link.href}
                                    onClick={() => setIsMobileMenuOpen(false)}
                                    className={`flex min-h-11 items-center px-4 py-3 rounded-sm text-sm font-normal active:bg-surface-soft ${isActive ? "text-ink font-medium bg-surface-soft" : "text-muted"}`}
                                >
                                    {link.label}
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="pt-4 border-t border-hairline flex items-center justify-between">
                        <span className="text-sm text-muted">{portalLabel}</span>
                        <SecondaryButton size="sm" onClick={signOut}>
                            Sign Out
                        </SecondaryButton>
                    </div>
                </div>
            ) : null}
        </header>
    );
}

export { TopNav };
