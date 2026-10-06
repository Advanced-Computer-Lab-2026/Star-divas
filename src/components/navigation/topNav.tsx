"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export interface TopNavProps {
    className?: string;
}

const ADMIN_LINKS = [
    { label: "Course Offerings", href: "/admin/course-offerings" },
    { label: "Schedules", href: "/admin/schedules" },
    { label: "Terms", href: "/admin/terms" },
    { label: "Requests", href: "/admin/requests" },
];

const STUDENT_LINKS = [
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
 * - Max width: 1280px centered with 24px gutters
 * - No hover states (default and active/pressed only)
 * - Responsive: collapsible hamburger on mobile (< 768px)
 */
export default function TopNav({ className = "" }: TopNavProps) {
    const pathname = usePathname();
    const router = useRouter();
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const isAdmin = pathname.startsWith("/admin");
    const isAdvising = pathname.startsWith("/advising");
    const studentId = pathname.match(/^\/advising\/students\/([^/]+)/)?.[1];
    const navLinks = isAdmin
        ? ADMIN_LINKS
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
          : STUDENT_LINKS;
    const portalLabel = isAdmin
        ? "Admin Portal"
        : isAdvising
          ? "Advising Portal"
          : "Student Portal";
    const homeHref = isAdmin
        ? "/admin/course-offerings"
        : isAdvising
          ? studentId
            ? `/advising/students/${studentId}/academic-history`
            : "/"
          : "/student/academic-history";
    const signOut = async () => {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
        router.push("/");
        router.refresh();
    };

    return (
        <header
            className={`
        sticky top-0 z-40 w-full h-16
        bg-canvas border-b border-hairline
        text-ink select-none
        ${className}
      `.trim().replace(/\s+/g, " ")}
        >
            <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 flex items-center justify-between">
                {/* Left Cluster: Wordmark + Primary Navigation */}
                <div className="flex items-center">
                    {/* Wordmark */}
                    <Link
                        href={homeHref}
                        className="flex items-center gap-2 font-medium text-base text-ink tracking-tight shrink-0 active:opacity-75"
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
                                    className={`
                    text-sm font-normal transition-colors
                    active:text-ink
                    ${isActive ? "text-ink font-medium" : "text-muted active:text-ink"}
                  `}
                                >
                                    {link.label}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                {/* Right Cluster: Actions (16px gap between actions per DESIGN.md) */}
                <div className="flex items-center gap-4">
                    {/* Role / Status Badge */}
                    <span className="hidden sm:inline-flex items-center px-2.5 py-1 text-sm font-normal text-muted bg-surface-soft border border-hairline rounded-sm">
                        {portalLabel}
                    </span>

                    {/* Sign Out / Action Outline Button */}
                    <div className="hidden sm:block">
                        <button
                            type="button"
                            onClick={signOut}
                            className="
                px-4 py-2 text-sm font-medium text-ink bg-canvas
                border border-hairline rounded-lg
                active:bg-surface-soft cursor-pointer
              "
                        >
                            Sign Out
                        </button>
                    </div>

                    {/* Mobile Hamburger Button (< 768px) */}
                    <button
                        type="button"
                        onClick={() => setIsMobileMenuOpen((prev) => !prev)}
                        aria-label="Toggle navigation menu"
                        aria-expanded={isMobileMenuOpen}
                        className="
              md:hidden w-10 h-10 flex items-center justify-center
              text-ink bg-canvas border border-hairline rounded-sm
              active:bg-surface-soft cursor-pointer
            "
                    >
                        <svg
                            className="w-5 h-5"
                            viewBox="0 0 20 20"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                        >
                            {isMobileMenuOpen ? (
                                <path d="M5 5L15 15M15 5L5 15" />
                            ) : (
                                <path d="M3 6h14M3 10h14M3 14h14" />
                            )}
                        </svg>
                    </button>
                </div>
            </div>

            {/* Mobile Navigation Sheet */}
            {isMobileMenuOpen ? (
                <div className="fixed inset-x-0 bottom-0 top-16 md:hidden bg-canvas border-b border-hairline px-4 py-4 space-y-3 shadow-none">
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
                                    className={`
                    min-h-11 px-3 py-3 rounded-sm text-sm font-normal
                    active:bg-surface-soft
                    ${isActive ? "text-ink font-medium bg-surface-soft" : "text-muted"}
                  `}
                                >
                                    {link.label}
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="pt-3 border-t border-hairline flex items-center justify-between">
                        <span className="text-sm text-muted">{portalLabel}</span>
                        <button
                            type="button"
                            onClick={signOut}
                            className="
                px-3 py-1.5 text-sm font-medium text-ink bg-canvas
                border border-hairline rounded-lg active:bg-surface-soft
              "
                        >
                            Sign Out
                        </button>
                    </div>
                </div>
            ) : null}
        </header>
    );
}

export { TopNav };
