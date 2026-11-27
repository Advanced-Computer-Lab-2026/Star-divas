import React from "react";
import { TIMETABLE_DAYS } from "@/constants";
import type { FreeHourSlot } from "@/types/userProfile.types";

/** Read-only free hours grouped by day as tonal chips. */
export default function ProfileFreeHours({ slots, emptyText }: { slots: FreeHourSlot[]; emptyText: string }) {
    if (slots.length === 0) return <p className="text-sm text-muted">{emptyText}</p>;
    const days = TIMETABLE_DAYS.filter((day) => slots.some((slot) => slot.day === day));
    return (
        <ul className="space-y-3">
            {days.map((day) => (
                <li key={day} className="grid gap-2 sm:grid-cols-[112px_minmax(0,1fr)] sm:items-center">
                    <span className="text-sm font-medium text-ink">{day}</span>
                    <span className="flex flex-wrap gap-2">
                        {slots.filter((slot) => slot.day === day).map((slot) => (
                            <span key={`${slot.start}-${slot.end}`} className="inline-flex h-8 items-center rounded-lg bg-secondary-container px-3 text-sm font-medium tabular-nums text-on-secondary-container">
                                {slot.start} – {slot.end}
                            </span>
                        ))}
                    </span>
                </li>
            ))}
        </ul>
    );
}

export { ProfileFreeHours };
