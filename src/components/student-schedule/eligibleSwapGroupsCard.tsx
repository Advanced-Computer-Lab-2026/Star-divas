"use client";

/**
 * File overview: Lets a normal student inspect each Requirement 34 destination
 * group and its complete read-only weekly timetable.
 */
import { useState } from "react";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SectionHeading from "@/components/shared/sectionHeading";
import type { EligibleSwapGroup } from "@/types/schedule.types";
import WeeklySchedule from "./weeklySchedule";

export default function EligibleSwapGroupsCard({ groups }: { groups: EligibleSwapGroup[] }) {
  const [selectedTemplateId, setSelectedTemplateId] = useState(groups[0]?.templateId ?? "");
  const selected = groups.find((group) => group.templateId === selectedTemplateId) ?? groups[0];

  return (
    <section aria-labelledby="swap-groups-title" className="space-y-4">
      <SectionHeading
        id="swap-groups-title"
        title="Compare destination groups"
        count={groups.length}
        description="Start here. Every option has exactly the same courses as your current schedule."
        level="h3"
      />

      {groups.length === 0 ? (
        <EmptyState title="No eligible destination groups">
          No other published standard group currently has the same complete course set.
        </EmptyState>
      ) : (
        <div className="space-y-4 rounded-md border border-hairline bg-canvas p-6">
          <ChipGroup role="tablist" aria-label="Destination groups" framed={false}>
            {groups.map((group) => (
              <FilterChip
                key={group.templateId}
                role="tab"
                aria-selected={selected?.templateId === group.templateId}
                aria-controls="swap-group-panel"
                selected={selected?.templateId === group.templateId}
                onClick={() => setSelectedTemplateId(group.templateId)}
              >
                Group {group.studyGroup}
              </FilterChip>
            ))}
          </ChipGroup>

          {selected ? (
            <div id="swap-group-panel" role="tabpanel" aria-live="polite" className="space-y-4">
              <dl className="grid rounded-md border border-hairline bg-surface-soft sm:grid-cols-3">
                <div className="border-b border-hairline p-4 sm:border-b-0 sm:border-r">
                  <dt className="text-caption text-muted">Group</dt>
                  <dd className="mt-1 text-sm font-medium text-ink tabular-nums">{selected.studyGroup}</dd>
                </div>
                <div className="border-b border-hairline p-4 sm:border-b-0 sm:border-r">
                  <dt className="text-caption text-muted">Cohort</dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{selected.major} · Semester {selected.semester}</dd>
                </div>
                <div className="p-4">
                  <dt className="text-caption text-muted">Days off</dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{selected.daysOff.length ? selected.daysOff.join(", ") : "None"}</dd>
                </div>
              </dl>
              <WeeklySchedule
                slots={selected.slots}
                title={`Group ${selected.studyGroup} weekly schedule`}
                description="Complete lecture, tutorial, and lab timetable for this destination group."
                regionLabel={`Complete weekly schedule for destination group ${selected.studyGroup}`}
                headingId={`swap-group-schedule-${selected.templateId}`}
                level="h3"
              />
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

export { EligibleSwapGroupsCard };
