import React from "react";
import BackLink from "./backLink";

export interface PageHeaderProps {
    kicker?: string;
    title: string;
    description?: React.ReactNode;
    /** Secondary details under the description, such as notices or identity lines. */
    meta?: React.ReactNode;
    actions?: React.ReactNode;
    /** Small back link above the kicker for pages opened from another page (e.g. a student's details). */
    back?: { href: string; label?: string };
    className?: string;
}

/** Page title block (docs/DESIGN-TEMPLATE.md §2): caption kicker, display-md title, 16px subtitle 8px below. No divider: content follows directly. */
export default function PageHeader({
    kicker,
    title,
    description,
    meta,
    actions,
    back,
    className,
}: PageHeaderProps) {
    return (
        <header className={`flex flex-col gap-4 md:flex-row md:items-end md:justify-between ${className ?? ""}`}>
            <div className="min-w-0">
                {back ? <div><BackLink href={back.href} label={back.label} /></div> : null}
                {kicker ? (
                    <p className="mb-2 text-caption font-medium uppercase tracking-[0.06em] text-muted">
                        {kicker}
                    </p>
                ) : null}
                <h1 className="text-display-md font-semibold text-ink">
                    {title}
                </h1>
                {description ? (
                    <p className="mt-2 max-w-3xl text-base text-body">
                        {description}
                    </p>
                ) : null}
                {meta ? <div className="mt-2 space-y-1 text-sm text-muted tabular-nums">{meta}</div> : null}
            </div>
            {actions ? <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2 md:justify-end">{actions}</div> : null}
        </header>
    );
}

export { PageHeader };
