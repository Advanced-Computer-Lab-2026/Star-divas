"use client";

import { useEffect, useState } from "react";
import { cx } from "@/utils/classNames";

const SLIDES = [
    { lead: "Your schedule,", accent: "sorted." },
    { lead: "Your advisor,", accent: "close by." },
    { lead: "Your progress,", accent: "in view." },
    { lead: "Every request,", accent: "tracked." },
] as const;

const SLIDE_INTERVAL_MS = 4500;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu"] as const;
// Timetable preview: [column, first row, rows spanned, tone].
const BLOCKS = [
    [1, 1, 2, "bg-signature-cream"],
    [2, 3, 2, "bg-signature-mustard"],
    [3, 1, 2, "bg-signature-cream"],
    [3, 4, 2, "bg-on-dark/20"],
    [4, 3, 2, "bg-signature-mustard"],
    [5, 2, 3, "bg-on-dark/20"],
] as const;

/** Brand panel beside the auth forms: a timetable preview and a rotating two-part phrase. */
export default function AuthSlides() {
    const [active, setActive] = useState(0);

    useEffect(() => {
        const timer = setInterval(
            () => setActive((current) => (current + 1) % SLIDES.length),
            SLIDE_INTERVAL_MS
        );
        return () => clearInterval(timer);
    }, []);

    return (
        <aside
            className="relative hidden overflow-hidden bg-signature-forest text-on-dark lg:flex lg:flex-col lg:justify-between lg:p-16"
            aria-label="About GUC Advising"
        >
            <svg
                className="pointer-events-none absolute -bottom-40 -right-40 h-[640px] w-[640px] text-signature-mustard opacity-25"
                viewBox="0 0 640 640"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
                aria-hidden="true"
            >
                <circle cx="320" cy="320" r="319" />
                <circle cx="320" cy="320" r="240" />
                <circle cx="320" cy="320" r="160" />
            </svg>

            <div className="relative w-full max-w-[440px] rounded-lg border border-on-dark/15 bg-on-dark/5 p-6" aria-hidden="true">
                <div className="grid grid-cols-5 gap-2 text-sm text-on-dark/60">
                    {DAYS.map((day) => (
                        <span key={day}>{day}</span>
                    ))}
                </div>
                <div className="mt-3 grid h-48 grid-cols-5 grid-rows-5 gap-2">
                    {BLOCKS.map(([column, row, span, tone]) => (
                        <span
                            key={`${column}-${row}`}
                            className={cx("rounded-sm", tone)}
                            style={{ gridColumn: column, gridRow: `${row} / span ${span}` }}
                        />
                    ))}
                </div>
            </div>

            <div className="relative">
                <div className="relative h-36">
                    {SLIDES.map((slide, index) => (
                        <p
                            key={slide.lead}
                            aria-hidden={index !== active}
                            className={cx(
                                "absolute inset-x-0 bottom-0 font-serif text-6xl font-normal leading-tight transition-opacity duration-700 ease-in-out",
                                index === active ? "opacity-100" : "opacity-0"
                            )}
                        >
                            {slide.lead}
                            <br />
                            <span className="italic text-signature-mustard">{slide.accent}</span>
                        </p>
                    ))}
                </div>
                <p className="mt-4 text-base text-on-dark/70">GUC academic advising, in one place.</p>
                <div className="mt-8 flex gap-2">
                    {SLIDES.map((slide, index) => (
                        <button
                            key={slide.lead}
                            type="button"
                            aria-label={`Show slide ${index + 1}: ${slide.lead} ${slide.accent}`}
                            aria-current={index === active}
                            onClick={() => setActive(index)}
                            className={cx(
                                "h-2 cursor-pointer rounded-full transition-all duration-300",
                                index === active ? "w-8 bg-signature-mustard" : "w-2 bg-on-dark/40"
                            )}
                        />
                    ))}
                </div>
            </div>
        </aside>
    );
}

export { AuthSlides };
