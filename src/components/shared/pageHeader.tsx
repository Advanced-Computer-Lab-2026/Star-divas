import React from "react";

export interface PageHeaderProps {
    kicker?: string;
    title: string;
    description?: React.ReactNode;
    /** Secondary details under the description, such as notices or identity lines. */
    meta?: React.ReactNode;
    actions?: React.ReactNode;
}

/** Apple HIG Display Large Title page header with optical tracking and subtle hairline divider. */
export default function PageHeader({
    kicker,
    title,
    description,
    meta,
    actions,
}: PageHeaderProps) {
    return (
        <header className="flex flex-col gap-4 border-b border-hairline pb-6 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0">
                {kicker ? (
                    <p className="mb-1.5 text-caption font-semibold uppercase tracking-[0.04em] text-muted">
                        {kicker}
                    </p>
                ) : null}
                <h1 className="text-[32px] font-bold leading-[1.15] tracking-[-0.022em] text-ink md:text-[34px]">
                    {title}
                </h1>
                {description ? (
                    <p className="mt-2 max-w-3xl text-[15px] leading-[1.45] tracking-[-0.008em] text-body">
                        {description}
                    </p>
                ) : null}
                {meta ? <div className="mt-2.5 space-y-1 text-sm text-muted tabular-nums">{meta}</div> : null}
            </div>
            {actions ? <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2.5 md:justify-end">{actions}</div> : null}
        </header>
    );
}

export { PageHeader };
