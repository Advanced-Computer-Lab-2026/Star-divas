"use client";

import React, { useMemo, useState } from "react";
import type { ScheduleTemplateSummary } from "@/types/scheduleTemplate.types";
import StatusBadge from "@/components/ui/statusBadge";
import SecondaryButton from "@/components/ui/secondaryButton";
import EmptyState from "@/components/ui/emptyState";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import { cx } from "@/utils/classNames";
import TemplateStudentAssigner from "./templateStudentAssigner";

export interface TermFilterOption {
  id: string;
  label: string;
  academicYear?: string;
  season?: string;
}

export interface TemplateListCardProps {
  templates: ScheduleTemplateSummary[];
  terms?: TermFilterOption[];
  selectedTermId?: string;
  onTermChange?: (termId: string) => void;
  selectedSemester?: string;
  onSemesterChange?: (semester: string) => void;
  selectedGroup?: string;
  onGroupChange?: (group: string) => void;
  onEditTemplate?: (template: ScheduleTemplateSummary) => void;
  isLoading?: boolean;
  error?: string | null;
  onRefresh?: () => void;
}

export default function TemplateListCard({
  templates,
  terms = [],
  selectedTermId,
  onTermChange,
  selectedSemester,
  onSemesterChange,
  selectedGroup,
  onGroupChange,
  onEditTemplate,
  isLoading,
  error,
}: TemplateListCardProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Uncontrolled fallbacks if not controlled by parent
  const [internalTerm, setInternalTerm] = useState<string>("all");
  const [internalSemester, setInternalSemester] = useState<string>("all");
  const [internalGroup, setInternalGroup] = useState<string>("all");

  const activeTerm = selectedTermId !== undefined ? selectedTermId : internalTerm;
  const handleTermChange = onTermChange ?? setInternalTerm;

  const activeSemester = selectedSemester !== undefined ? selectedSemester : internalSemester;
  const handleSemesterChange = onSemesterChange ?? setInternalSemester;

  const activeGroup = selectedGroup !== undefined ? selectedGroup : internalGroup;
  const handleGroupChange = onGroupChange ?? setInternalGroup;

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  // Unique study groups discovered from templates + common 1..5 defaults
  const availableGroups = useMemo(() => {
    const set = new Set<number>([1, 2, 3, 4, 5]);
    templates.forEach((t) => set.add(t.studyGroup));
    return Array.from(set).sort((a, b) => a - b);
  }, [templates]);

  const termOptions = useMemo(() => {
    return [
      { label: "All terms", value: "all" },
      ...terms.map((t) => ({ label: t.label, value: t.id })),
    ];
  }, [terms]);

  const semesterOptions = useMemo(() => {
    return [
      { label: "All semesters", value: "all" },
      ...Array.from({ length: 10 }, (_, i) => ({
        label: `Semester ${i + 1}`,
        value: String(i + 1),
      })),
    ];
  }, []);

  const groupOptions = useMemo(() => {
    return [
      { label: "All groups", value: "all" },
      ...availableGroups.map((g) => ({
        label: `Group ${g}`,
        value: String(g),
      })),
    ];
  }, [availableGroups]);

  // Client-side filtering by active filters
  const filteredTemplates = useMemo(() => {
    return templates.filter((tpl) => {
      if (activeTerm !== "all" && tpl.term !== activeTerm) {
        return false;
      }
      if (activeSemester !== "all" && String(tpl.semester) !== activeSemester) {
        return false;
      }
      if (activeGroup !== "all" && String(tpl.studyGroup) !== activeGroup) {
        return false;
      }
      return true;
    });
  }, [templates, activeTerm, activeSemester, activeGroup]);

  // Group filtered templates by term for the "All terms" display
  const termGroups = useMemo(() => {
    const groupsMap = new Map<
      string,
      { termId: string; termLabel: string; templates: ScheduleTemplateSummary[] }
    >();

    for (const tpl of filteredTemplates) {
      const key = tpl.term || `${tpl.season} ${tpl.academicYear}`;
      const label = `${tpl.season} ${tpl.academicYear}`;
      if (!groupsMap.has(key)) {
        groupsMap.set(key, { termId: tpl.term, termLabel: label, templates: [] });
      }
      groupsMap.get(key)!.templates.push(tpl);
    }

    return Array.from(groupsMap.values());
  }, [filteredTemplates]);

  const renderTemplateRow = (tpl: ScheduleTemplateSummary) => {
    const isExpanded = expandedId === tpl.id;
    return (
      <div key={tpl.id} className="py-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <span className="text-base font-medium text-ink">
                {tpl.major} Semester {tpl.semester} &mdash; Group {tpl.studyGroup}
              </span>
              <StatusBadge tone={tpl.isPublished ? "success" : "neutral"} dot>
                {tpl.isPublished ? "Published" : "Draft"}
              </StatusBadge>
            </div>
            <div className="text-sm text-muted">
              {tpl.faculty} &middot; {tpl.season} {tpl.academicYear} &middot;{" "}
              {tpl.totalSlots} weekly slots
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onEditTemplate ? (
              <SecondaryButton size="sm" onClick={() => onEditTemplate(tpl)}>
                Edit template
              </SecondaryButton>
            ) : null}
            <SecondaryButton size="sm" onClick={() => toggleExpand(tpl.id)}>
              {isExpanded ? "Hide timetable" : "View timetable"}
            </SecondaryButton>
          </div>
        </div>

        <div
          inert={!isExpanded}
          className={`
            grid transition-all
            ${isExpanded
              ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-500 ease-out"
              : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-500 ease-in-out"
            }
          `}
        >
          <div className="overflow-hidden">
            {tpl.slots && tpl.slots.length > 0 ? (
              <div className="pt-3 space-y-4">
                <div className="overflow-x-auto rounded-md border border-hairline">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface-soft text-muted border-b border-hairline">
                      <tr>
                        <th className="px-4 py-3 font-medium">Course</th>
                        <th className="px-4 py-3 font-medium">Type</th>
                        <th className="px-4 py-3 font-medium">Day</th>
                        <th className="px-4 py-3 font-medium">Time</th>
                        <th className="px-4 py-3 font-medium">Room</th>
                        <th className="px-4 py-3 font-medium">Slot ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {tpl.slots.map((s) => (
                        <tr key={s.slotId} className="bg-canvas">
                          <td className="px-4 py-3 font-medium text-ink">{s.courseCode}</td>
                          <td className="px-4 py-3 capitalize text-body">{s.type}</td>
                          <td className="px-4 py-3 text-body">{s.day}</td>
                          <td className="px-4 py-3 text-body">
                            {s.startTime} &ndash; {s.endTime}
                          </td>
                          <td className="px-4 py-3 text-body">{s.room}</td>
                          <td className="px-4 py-3 text-muted text-caption">{s.slotId}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Requirement 30: Student assignment section */}
                {tpl.isPublished ? (
                  <TemplateStudentAssigner template={tpl} />
                ) : (
                  <div className="mt-3">
                    <Alert tone="neutral">
                      This standard template is in <strong>Draft</strong>. Per Requirement 30, coordinators can only assign students to <strong>Published</strong> templates. Edit this template above to publish it before assigning students.
                    </Alert>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="rounded-md border border-hairline bg-canvas p-6 space-y-6">
      <SectionHeading
        title="Created Schedule Templates"
        count={filteredTemplates.length}
        description={
          activeTerm === "all"
            ? "Standard schedule templates across all academic terms."
            : "Standard schedule templates defined for the selected academic term."
        }
      />

      {/* Filters Bar: Term, Semester, Study Group */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-hairline pb-5">
        <div>
          <DropDown
            label="Academic Term"
            value={activeTerm}
            options={termOptions}
            onChange={(e) => handleTermChange(e.target.value)}
          />
        </div>
        <div>
          <DropDown
            label="Semester"
            value={activeSemester}
            options={semesterOptions}
            onChange={(e) => handleSemesterChange(e.target.value)}
          />
        </div>
        <div>
          <DropDown
            label="Study Group"
            value={activeGroup}
            options={groupOptions}
            onChange={(e) => handleGroupChange(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <Alert tone="neutral">Loading schedule templates...</Alert>
      ) : error ? (
        <Alert tone="error">{error}</Alert>
      ) : templates.length === 0 ? (
        <EmptyState title="No standard schedule templates created yet">
          Use the creation form above to configure a weekly template for a study group.
        </EmptyState>
      ) : filteredTemplates.length === 0 ? (
        <div className="py-8 text-center space-y-3">
          <p className="text-sm text-muted">
            No schedule templates match the selected filters.
          </p>
          <SecondaryButton
            size="sm"
            onClick={() => {
              handleTermChange("all");
              handleSemesterChange("all");
              handleGroupChange("all");
            }}
          >
            Reset filters
          </SecondaryButton>
        </div>
      ) : activeTerm === "all" ? (
        <div className="space-y-6">
          {termGroups.map((group, groupIdx) => (
            <div
              key={group.termId || group.termLabel}
              className={cx(
                "space-y-3",
                groupIdx > 0 && "border-t border-hairline pt-6"
              )}
            >
              <div className="flex items-center justify-between pb-1">
                <span className="text-sm font-semibold tracking-wider uppercase text-ink">
                  {group.termLabel}
                </span>
                <span className="text-caption text-muted">
                  {group.templates.length} {group.templates.length === 1 ? "template" : "templates"}
                </span>
              </div>

              <div className="divide-y divide-hairline">
                {group.templates.map(renderTemplateRow)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-hairline">
          {filteredTemplates.map(renderTemplateRow)}
        </div>
      )}
    </div>
  );
}
