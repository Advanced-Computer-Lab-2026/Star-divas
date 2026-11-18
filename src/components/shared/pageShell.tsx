import React from "react";
import { cx } from "@/utils/classNames";

/** Apple HIG grouped page frame: `#F2F2F7` canvas, 1280px column, 16px/24px gutters, 40px vertical band padding. */
export default function PageShell({
    children,
    className,
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 bg-page-canvas px-4 py-section text-ink md:px-6">
            <div className={cx("mx-auto min-w-0 w-full max-w-[1280px]", className)}>{children}</div>
        </main>
    );
}

export { PageShell };
