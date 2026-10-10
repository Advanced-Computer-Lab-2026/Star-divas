"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { cx } from "@/utils/classNames";

const SLIDES = [
    { lead: "Your schedule,", accent: "sorted." },
    { lead: "Your advisor,", accent: "close by." },
    { lead: "Your progress,", accent: "in view." },
    { lead: "Every request,", accent: "tracked." },
] as const;

const SLIDE_INTERVAL_MS = 4500;
const DAYS = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu"] as const;

// DESIGN.md demo-grid cards: full pastel meeting cards with uneven heights.
const TONES = {
    peach: "border-signature-peach bg-signature-peach",
    mint: "border-signature-mint bg-signature-mint",
    yellow: "border-signature-yellow bg-signature-yellow",
    mustard: "border-signature-mustard bg-signature-mustard",
} as const;

// [day column, first row, rows spanned, tone, course, kind]
const MEETINGS = [
    [1, 1, 2, "mint", "CSEN 703", "Lab"],
    [2, 2, 3, "peach", "CSEN 701", "Lecture"],
    [3, 1, 2, "yellow", "MATH 501", "Tutorial"],
    [3, 4, 2, "mustard", "DMET 502", "Lecture"],
    [4, 3, 2, "mint", "CSEN 702", "Lab"],
    [5, 1, 3, "peach", "CSEN 704", "Lecture"],
    [6, 3, 2, "yellow", "CSEN 703", "Tutorial"],
] as const;

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(onChange: () => void) {
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
}

function useReducedMotion() {
    return useSyncExternalStore(
        subscribeToReducedMotion,
        () => window.matchMedia(REDUCED_MOTION_QUERY).matches,
        () => true
    );
}

/** Brand panel beside the auth forms: a colorful week preview, a coral "next class" card and a rotating phrase. */
export default function AuthSlides() {
    const [active, setActive] = useState(0);
    const reducedMotion = useReducedMotion();

    useEffect(() => {
        if (reducedMotion) return;
        const timer = setInterval(
            () => setActive((current) => (current + 1) % SLIDES.length),
            SLIDE_INTERVAL_MS
        );
        return () => clearInterval(timer);
    }, [reducedMotion]);

    return (
        <aside
            className="hidden border-l border-signature-cream bg-signature-cream lg:flex lg:flex-col lg:justify-between lg:gap-10 lg:p-12"
            aria-label="About GUC Advising"
        >
            <div className="relative w-full max-w-[640px] pb-16" aria-hidden="true">
                <div className="rounded-md border border-hairline bg-canvas p-6">
                    <div className="flex items-center justify-between">
                        <p className="text-base font-medium text-ink">This week</p>
                        <p className="text-sm text-muted">Winter 2026/2027</p>
                    </div>
                    <div className="mt-4 grid grid-cols-6 gap-2 text-sm text-muted">
                        {DAYS.map((day) => (
                            <span key={day}>{day}</span>
                        ))}
                    </div>
                    <div className="mt-2 grid h-60 grid-cols-6 grid-rows-5 gap-2">
                        {MEETINGS.map(([column, row, span, tone, course, kind]) => (
                            <div
                                key={`${column}-${row}`}
                                className={cx("flex min-w-0 flex-col gap-1 overflow-hidden rounded-md border p-2 text-ink", TONES[tone])}
                                style={{ gridColumn: column, gridRow: `${row} / span ${span}` }}
                            >
                                <span className="text-sm font-medium leading-tight">{course}</span>
                                <span className="text-sm leading-tight">{kind}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="absolute bottom-0 right-0 w-72 rounded-md border border-signature-coral bg-signature-coral p-6 text-on-primary">
                    <p className="text-sm">Next class</p>
                    <p className="mt-2 text-title-md font-normal">CSEN 701 lecture</p>
                    <p className="mt-2 text-sm">Sunday · 08:15–09:45 · C7.201</p>
                </div>
            </div>

            <div>
                <div className="relative h-32" aria-live="off">
                    {SLIDES.map((slide, index) => (
                        <p
                            key={slide.lead}
                            aria-hidden={index !== active}
                            className={cx(
                                "absolute inset-x-0 bottom-0 text-display-md font-normal text-ink motion-safe:transition-opacity motion-safe:duration-700",
                                index === active ? "opacity-100" : "opacity-0"
                            )}
                        >
                            {slide.lead}
                            <br />
                            <span className="text-body">{slide.accent}</span>
                        </p>
                    ))}
                </div>
                <p className="mt-4 text-base text-body">GUC academic advising, in one place.</p>
                <div className="mt-6 flex">
                    {SLIDES.map((slide, index) => (
                        <button
                            key={slide.lead}
                            type="button"
                            aria-label={`Show slide ${index + 1}: ${slide.lead} ${slide.accent}`}
                            aria-current={index === active}
                            onClick={() => setActive(index)}
                            className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-border"
                        >
                            <span
                                className={cx(
                                    "h-2 rounded-full motion-safe:transition-all motion-safe:duration-300",
                                    index === active ? "w-6 bg-ink" : "w-2 bg-border-strong"
                                )}
                            />
                        </button>
                    ))}
                </div>
            </div>
        </aside>
    );
}

export { AuthSlides };
