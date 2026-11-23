"use client";

import { useEffect, useState } from "react";
import { cx } from "@/utils/classNames";

const SLIDES = [
    { title: "Your schedule, sorted", text: "See your week, courses and slots in one clear timetable." },
    { title: "Your advisor, close by", text: "Plan the semester together and follow every decision." },
    { title: "Your progress, in view", text: "Track credit hours, grades and your graduation plan." },
    { title: "Every request, tracked", text: "Swaps, slot changes and extra hours, from submission to decision." },
] as const;

const SLIDE_INTERVAL_MS = 5000;
const DAY_ROWS = 6;
const TIME_COLUMNS = 5;

// Wordless timetable illustration: the shape and colours of a week, no details.
const TONES = {
    primary: "bg-primary",
    primaryContainer: "bg-primary-container",
    secondary: "bg-secondary-container",
    tertiary: "bg-tertiary-container",
    tertiaryDim: "bg-tertiary-fixed-dim",
} as const;

// Days run down the left; time runs across. [day row, first time column, columns spanned, tone]
const BLOCKS = [
    [1, 1, 2, "secondary"],
    [2, 2, 3, "primary"],
    [3, 1, 2, "primaryContainer"],
    [3, 4, 2, "tertiaryDim"],
    [4, 3, 2, "secondary"],
    [5, 1, 3, "tertiary"],
    [6, 3, 2, "primaryContainer"],
] as const;

// Which block grows a little on each slide (index into BLOCKS).
const HIGHLIGHT_FOR_SLIDE = [1, 5, 2, 3] as const;

/** Brand panel beside the auth forms: a wordless week illustration with rotating titles underneath. */
export default function AuthSlides() {
    const [active, setActive] = useState(0);

    // Always advances on its own; clicking a dot jumps there and restarts the timer (via `active`).
    useEffect(() => {
        const timer = setTimeout(() => setActive((current) => (current + 1) % SLIDES.length), SLIDE_INTERVAL_MS);
        return () => clearTimeout(timer);
    }, [active]);

    const highlighted = HIGHLIGHT_FOR_SLIDE[active];

    return (
        <aside
            className="relative hidden min-w-0 overflow-hidden border-l border-hairline bg-gradient-to-br from-page-canvas via-surface-hover to-primary-container lg:flex lg:flex-col lg:items-center lg:justify-center lg:px-12 lg:py-section"
            aria-label="About GUC Advising"
            aria-roledescription="carousel"
        >
            <div className="flex w-full max-w-[480px] flex-col items-center text-center">
                <div
                    className="w-full max-w-[420px] rounded-lg border border-hairline bg-canvas p-6 shadow-[var(--shadow-popover)]"
                    aria-hidden="true"
                >
                    <div
                        className="grid h-64 gap-2"
                        style={{
                            gridTemplateColumns: `32px repeat(${TIME_COLUMNS}, minmax(0, 1fr))`,
                            gridTemplateRows: `repeat(${DAY_ROWS}, minmax(0, 1fr))`,
                        }}
                    >
                        {Array.from({ length: DAY_ROWS }, (_, index) => (
                            <span
                                key={`day-${index}`}
                                className="h-2 self-center rounded-full bg-surface-strong"
                                style={{ gridColumn: 1, gridRow: index + 1 }}
                            />
                        ))}
                        {BLOCKS.map(([row, column, span, tone], index) => (
                            <span
                                key={`${row}-${column}`}
                                className={cx(
                                    "rounded-sm motion-safe:transition-[transform,box-shadow] motion-safe:duration-[var(--motion-slow)] motion-safe:ease-out",
                                    TONES[tone],
                                    index === highlighted ? "relative z-10 scale-[1.12] shadow-[var(--shadow-popover)]" : "scale-100"
                                )}
                                style={{ gridRow: row, gridColumn: `${column + 1} / span ${span}` }}
                            />
                        ))}
                    </div>
                </div>

                <div className="relative mt-10 grid w-full" aria-live="off" aria-atomic="true">
                    {SLIDES.map((slide, index) => (
                        <div
                            key={slide.title}
                            aria-hidden={index !== active}
                            className={cx(
                                "col-start-1 row-start-1 motion-safe:transition-[opacity,transform] motion-safe:duration-[var(--motion-slow)] motion-safe:ease-out",
                                index === active ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"
                            )}
                        >
                            <h2 className="text-display-md font-semibold text-ink">{slide.title}</h2>
                            <p className="mx-auto mt-3 max-w-[360px] text-base text-body">{slide.text}</p>
                        </div>
                    ))}
                </div>
            </div>

            <div className="absolute inset-x-0 bottom-8 flex justify-center">
                {SLIDES.map((slide, index) => (
                    <button
                        key={slide.title}
                        type="button"
                        aria-label={`Show slide ${index + 1}: ${slide.title}`}
                        aria-current={index === active}
                        onClick={() => setActive(index)}
                        className="inline-flex h-11 min-w-6 cursor-pointer items-center justify-center rounded-full px-1.5 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                    >
                        <span
                            className={cx(
                                "h-2 rounded-full motion-safe:transition-[width,background-color] motion-safe:duration-[var(--motion-standard)]",
                                index === active ? "w-6 bg-primary" : "w-2 bg-info-pill-border"
                            )}
                        />
                    </button>
                ))}
            </div>
        </aside>
    );
}

export { AuthSlides };
