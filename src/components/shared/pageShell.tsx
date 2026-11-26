import React from "react";
import { cx } from "@/utils/classNames";

/** Page frame (docs/DESIGN-TEMPLATE.md §3): 1280px column, 16px/32px gutters, 40px top/bottom. The app bar aligns to the same column. */
export default function PageShell({
    children,
    className,
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 bg-page-canvas px-4 py-section text-ink md:px-8">
            <div className={cx("mx-auto min-w-0 w-full max-w-[1280px]", className)}>{children}</div>
        </main>
    );
}

export { PageShell };
