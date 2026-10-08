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
        title="Eligible destination groups"
        count={groups.length}
        description="Each group is in this term and has exactly the same registered subjects as your current schedule."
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
                id={`swap-group-tab-${group.templateId}`}
                role="tab"
                aria-selected={selected?.templateId === group.templateId}
                aria-controls={`swap-group-panel-${group.templateId}`}
                selected={selected?.templateId === group.templateId}
                onClick={() => setSelectedTemplateId(group.templateId)}
              >
                Group {group.studyGroup}
              </FilterChip>
            ))}
          </ChipGroup>

          {selected ? (
            <div
              id={`swap-group-panel-${selected.templateId}`}
              role="tabpanel"
              aria-labelledby={`swap-group-tab-${selected.templateId}`}
              className="space-y-4"
            >
              <p className="text-sm text-muted">
                {selected.major} · Semester {selected.semester} · Days off:{" "}
                <span className="font-medium text-ink">
                  {selected.daysOff.length ? selected.daysOff.join(", ") : "None"}
                </span>
              </p>
              <WeeklySchedule
                slots={selected.slots}
                title={`Group ${selected.studyGroup} weekly schedule`}
                description="Complete lecture, tutorial, and lab timetable for this destination group."
                regionLabel={`Complete weekly schedule for destination group ${selected.studyGroup}`}
                headingId={`swap-group-schedule-${selected.templateId}`}
                headingLevel="h3"
              />
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

export { EligibleSwapGroupsCard };
