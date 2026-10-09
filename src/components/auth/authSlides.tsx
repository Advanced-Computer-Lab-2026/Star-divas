"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import SecondaryButton from "@/components/ui/secondaryButton";
import { cx } from "@/utils/classNames";

const SLIDES = [
    { lead: "Your schedule,", accent: "sorted." },
    { lead: "Your advisor,", accent: "close by." },
    { lead: "Your progress,", accent: "in view." },
    { lead: "Every request,", accent: "tracked." },
] as const;

const SLIDE_INTERVAL_MS = 4500;
const DAYS = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu"] as const;
// Timetable preview: [column, first row, rows spanned, tone].
const BLOCKS = [
    [1, 2, 2, "bg-surface-strong"],
    [2, 1, 2, "bg-primary"],
    [3, 3, 2, "bg-surface-strong"],
    [4, 1, 2, "bg-surface-strong"],
    [4, 4, 2, "bg-primary"],
    [5, 3, 2, "bg-surface-strong"],
    [6, 2, 3, "bg-surface-strong"],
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

/** Brand panel beside the auth forms: a timetable preview and a rotating two-part phrase. */
export default function AuthSlides() {
    const [active, setActive] = useState(0);
    const [paused, setPaused] = useState(false);
    const reducedMotion = useReducedMotion();
    const autoplay = !paused && !reducedMotion;

    useEffect(() => {
        if (!autoplay) return;
        const timer = setInterval(
            () => setActive((current) => (current + 1) % SLIDES.length),
            SLIDE_INTERVAL_MS
        );
        return () => clearInterval(timer);
    }, [autoplay]);

    return (
        <aside
            className="hidden border-l border-hairline bg-surface-soft lg:flex lg:flex-col lg:justify-between lg:p-12"
            aria-label="About GUC Advising"
        >
            <div className="w-full max-w-[440px] rounded-md border border-hairline bg-canvas p-6" aria-hidden="true">
                <div className="grid grid-cols-6 gap-2 text-sm text-muted">
                    {DAYS.map((day) => (
                        <span key={day}>{day}</span>
                    ))}
                </div>
                <div className="mt-3 grid h-48 grid-cols-6 grid-rows-5 gap-2">
                    {BLOCKS.map(([column, row, span, tone]) => (
                        <span
                            key={`${column}-${row}`}
                            className={cx("rounded-sm", tone)}
                            style={{ gridColumn: column, gridRow: `${row} / span ${span}` }}
                        />
                    ))}
                </div>
            </div>

            <div>
                <div className="relative h-32" aria-live={autoplay ? "off" : "polite"}>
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
                            <span className="text-muted">{slide.accent}</span>
                        </p>
                    ))}
                </div>
                <p className="mt-4 text-base text-body">GUC academic advising, in one place.</p>
                <div className="mt-6 flex items-center gap-4">
                    <div className="flex">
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
                    {reducedMotion ? null : (
                        <SecondaryButton size="sm" onClick={() => setPaused((value) => !value)} aria-pressed={paused}>
                            {paused ? "Play" : "Pause"}
                        </SecondaryButton>
                    )}
                </div>
            </div>
        </aside>
    );
}

export { AuthSlides };
