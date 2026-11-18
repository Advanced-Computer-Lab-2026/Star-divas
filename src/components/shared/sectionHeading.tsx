import React from "react";

export interface SectionHeadingProps {
    id?: string;
    title: string;
    count?: number;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    /** `h2` for page sections (22px semibold); `h3` for nested subsections (17px semibold). */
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
            <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                    <Heading
                        id={id}
                        className={
                            level === "h2"
                                ? "text-title-lg font-semibold tracking-[-0.015em] text-ink"
                                : "text-title-md font-semibold tracking-[-0.011em] text-ink"
                        }
                    >
                        {title}
                    </Heading>
                    {count !== undefined ? (
                        <span className="inline-flex items-center rounded-full border border-hairline bg-canvas px-2.5 py-0.5 text-caption font-semibold tabular-nums text-muted shadow-[0_1px_1px_rgba(0,0,0,0.03)]">
                            {count}
                        </span>
                    ) : null}
                </div>
                {description ? (
                    <p className="mt-1 text-sm leading-[1.45] tracking-[-0.008em] text-body">
                        {description}
                    </p>
                ) : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
        </div>
    );
}

export { SectionHeading };
