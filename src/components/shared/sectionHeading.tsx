import React from "react";

export interface SectionHeadingProps {
    id?: string;
    title: string;
    count?: number;
    description?: React.ReactNode;
    actions?: React.ReactNode;
}

export default function SectionHeading({
    id,
    title,
    count,
    description,
    actions,
}: SectionHeadingProps) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
                <div className="flex items-baseline gap-2">
                    <h2 id={id} className="text-title-lg font-normal text-ink">
                        {title}
                    </h2>
                    {count !== undefined ? (
                        <span className="text-sm font-medium text-muted">{count}</span>
                    ) : null}
                </div>
                {description ? <p className="mt-1 text-sm text-body">{description}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-end gap-2">{actions}</div> : null}
        </div>
    );
}

export { SectionHeading };
