"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

const DEPTH_KEY = "guc-nav-depth";

/** Counts page changes in this tab so BackLink knows when there is an in-app page to return to. Mounted once in TopNav. */
export function useTrackNavigation() {
  const pathname = usePathname();
  useEffect(() => {
    try {
      sessionStorage.setItem(DEPTH_KEY, String(Number(sessionStorage.getItem(DEPTH_KEY) ?? "0") + 1));
    } catch {
      /* storage unavailable: BackLink falls back to its href */
    }
  }, [pathname]);
}

function hasInAppHistory() {
  try {
    return Number(sessionStorage.getItem(DEPTH_KEY) ?? "0") > 1 && window.history.length > 1;
  } catch {
    return false;
  }
}

/**
 * Small "← Back" link above a page title. Returns to the previous page in this app when
 * there is one (e.g. the student list or the student's page), otherwise follows `href`.
 */
export default function BackLink({ href, label = "Back" }: { href: string; label?: string }) {
  const router = useRouter();
  return (
    <Link
      href={href}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        if (hasInAppHistory()) {
          event.preventDefault();
          router.back();
        }
      }}
      className="-ml-2 mb-3 inline-flex min-h-9 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-muted transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover hover:text-ink focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
      {label}
    </Link>
  );
}

export { BackLink };
