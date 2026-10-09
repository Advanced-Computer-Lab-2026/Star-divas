import React from "react";

export interface SectionHeadingProps {
    id?: string;
    title: string;
    count?: number;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    /** `h2` for page sections (title-lg); `h3` for sections nested in another section (base / medium). */
    level?: "h2" | "h3";
}

export default function SectionHeading({
    id,
    title,
    count,
    description,
    actions,
    level = "h2",
}: SectionHeadingProps) {
    const Heading = level;
    return (
        <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
                <div className="flex items-baseline gap-2">
                    <Heading
                        id={id}
                        className={level === "h2" ? "text-title-lg font-normal text-ink" : "text-base font-medium text-ink"}
                    >
                        {title}
                    </Heading>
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
