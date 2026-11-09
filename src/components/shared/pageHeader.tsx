import React from "react";

export interface PageHeaderProps {
    kicker?: string;
    title: string;
    description?: React.ReactNode;
    /** Secondary details under the description, such as notices or identity lines. */
    meta?: React.ReactNode;
    actions?: React.ReactNode;
}

/** Hero stack from docs/DESIGN.md: kicker → title → lede → meta at 8px steps. */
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
                {kicker ? <p className="mb-2 text-caption text-muted">{kicker}</p> : null}
                <h1 className="text-display-md font-normal text-ink">{title}</h1>
                {description ? (
                    <p className="mt-2 max-w-3xl text-sm text-body">{description}</p>
                ) : null}
                {meta ? <div className="mt-2 space-y-1 text-sm text-muted">{meta}</div> : null}
            </div>
            {actions ? <div className="flex min-w-0 max-w-full flex-wrap gap-2 md:justify-end">{actions}</div> : null}
        </header>
    );
}

export { PageHeader };
