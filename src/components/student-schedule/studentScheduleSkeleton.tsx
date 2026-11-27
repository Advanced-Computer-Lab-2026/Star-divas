import { SPACING, TIMETABLE_DAYS } from "@/constants";

const SKELETON_TIME_COLUMNS = 5;

/** Deterministic slot-card placements across the 6-day × 5-slot grid so the skeleton feels natural. */
const SKELETON_SLOTS: ReadonlyArray<ReadonlyArray<boolean>> = [
  [true, false, true, true, false],
  [false, true, true, false, true],
  [true, true, false, true, false],
  [false, false, false, false, false],
  [true, false, true, false, true],
  [false, true, false, true, false],
];

export default function StudentScheduleSkeleton({
  isStaffView = false,
}: {
  isStaffView?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading schedule"
      className="space-y-section"
    >
      <span className="sr-only">Loading the latest schedule…</span>

      <section aria-hidden="true" className="space-y-4">
        {isStaffView ? (
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-6 w-44 rounded-xs" />
              <div className="skeleton-shimmer h-4 w-72 max-w-full rounded-xs" />
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="skeleton-shimmer h-6 w-20 rounded-full" />
              <div className="skeleton-shimmer h-6 w-20 rounded-full" />
              <div className="skeleton-shimmer h-6 w-16 rounded-full" />
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto rounded-md border border-hairline bg-canvas shadow-[var(--shadow-card)]">
          <table
            className="w-full table-fixed border-collapse text-left"
            style={{ minWidth: `calc(${SPACING.xxl} * ${2.75 + SKELETON_TIME_COLUMNS * 4})` }}
          >
            <thead>
              <tr className="border-b border-hairline bg-surface-hover">
                <th
                  scope="col"
                  className="px-4 py-3 text-caption font-medium text-muted"
                  style={{ width: `calc(${SPACING.xxl} * 2.75)` }}
                >
                  Day
                </th>
                {Array.from({ length: SKELETON_TIME_COLUMNS }, (_, colIndex) => (
                  <th
                    key={colIndex}
                    scope="col"
                    className="border-l border-hairline px-4 py-3 align-top"
                  >
                    <div className="skeleton-shimmer h-4 w-16 rounded-xs" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TIMETABLE_DAYS.map((day, dayIndex) => {
                const rowSlots = SKELETON_SLOTS[dayIndex] ?? [];
                const isDayOff = rowSlots.every((filled) => !filled);
                return (
                  <tr key={day} className="border-b border-hairline last:border-b-0">
                    <th
                      scope="row"
                      className="bg-surface-hover px-4 py-3 align-top text-sm font-medium text-ink"
                    >
                      <span>{day}</span>
                      {isDayOff ? (
                        <div className="skeleton-shimmer mt-1.5 h-3 w-12 rounded-xs" />
                      ) : null}
                    </th>
                    {Array.from({ length: SKELETON_TIME_COLUMNS }, (_, colIndex) => (
                      <td
                        key={colIndex}
                        className={`border-l border-hairline p-2 align-top ${
                          isDayOff ? "bg-surface-soft" : "bg-canvas"
                        }`}
                        style={{ height: `calc(${SPACING.lg} * 3)` }}
                      >
                        {rowSlots[colIndex] ? (
                          <div className="rounded-sm border border-hairline bg-surface-soft p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="skeleton-shimmer h-3.5 w-16 rounded-xs" />
                              <div className="skeleton-shimmer h-4 w-12 rounded-full" />
                            </div>
                            <div className="skeleton-shimmer mt-2 h-3 w-24 rounded-xs" />
                            <div className="skeleton-shimmer mt-1.5 h-3 w-16 rounded-xs" />
                          </div>
                        ) : null}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {isStaffView ? (
        <section
          aria-hidden="true"
          className="space-y-4 rounded-xl border border-hairline bg-canvas p-5 shadow-[var(--shadow-card)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-2">
              <div className="skeleton-shimmer h-5 w-48 rounded-xs" />
              <div className="skeleton-shimmer h-3.5 w-72 max-w-full rounded-xs" />
            </div>
            <div className="skeleton-shimmer h-10 w-32 rounded-full" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="rounded-lg border border-hairline bg-surface-soft p-4">
                <div className="skeleton-shimmer h-4 w-24 rounded-xs" />
                <div className="skeleton-shimmer mt-2.5 h-3.5 w-40 rounded-xs" />
                <div className="skeleton-shimmer mt-2 h-3 w-28 rounded-xs" />
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
