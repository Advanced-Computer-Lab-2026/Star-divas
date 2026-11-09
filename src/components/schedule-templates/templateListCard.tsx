"use client";

import React, { useMemo, useState } from "react";
import type { ScheduleTemplateSummary } from "@/types/scheduleTemplate.types";
import StatusBadge from "@/components/ui/statusBadge";
import SecondaryButton from "@/components/ui/secondaryButton";
import EmptyState from "@/components/ui/emptyState";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import { cx } from "@/utils/classNames";
import TemplateStudentAssigner from "./templateStudentAssigner";
import TemplateDeleteDialog from "./templateDeleteDialog";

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
  onTemplateDeleted?: (template: ScheduleTemplateSummary) => void;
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
  onRefresh,
  onTemplateDeleted,
}: TemplateListCardProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState<ScheduleTemplateSummary | null>(null);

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
    const timetableRegionId = `template-timetable-${tpl.id}`;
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
            {onTemplateDeleted ? (
              <SecondaryButton size="sm" tone="danger" onClick={() => setDeletingTemplate(tpl)}>
                Delete template
              </SecondaryButton>
            ) : null}
            <SecondaryButton
              size="sm"
              aria-expanded={isExpanded}
              aria-controls={timetableRegionId}
              onClick={() => toggleExpand(tpl.id)}
            >
              {isExpanded ? "Hide timetable" : "View timetable"}
            </SecondaryButton>
          </div>
        </div>

        <div
          id={timetableRegionId}
          inert={!isExpanded}
          className={`
            grid transition-all
            ${isExpanded
              ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
              : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
            }
          `}
        >
          <div className="overflow-hidden">
            {tpl.slots && tpl.slots.length > 0 ? (
              <div className="pt-4 space-y-4">
                <div className="overflow-x-auto rounded-md border border-hairline">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-surface-soft text-muted">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-medium">Course</th>
                        <th scope="col" className="px-4 py-3 font-medium">Type</th>
                        <th scope="col" className="px-4 py-3 font-medium">Day</th>
                        <th scope="col" className="px-4 py-3 font-medium">Time</th>
                        <th scope="col" className="px-4 py-3 font-medium">Room</th>
                        <th scope="col" className="px-4 py-3 font-medium">Slot ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {tpl.slots.map((s) => (
                        <tr key={s.slotId} className="bg-canvas">
                          <td className="px-4 py-3 font-medium text-ink">{s.courseCode}</td>
                          <td className="px-4 py-3"><SlotTypeBadge type={s.type} /></td>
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

                {tpl.isPublished ? (
                  <TemplateStudentAssigner template={tpl} />
                ) : (
                  <Alert tone="neutral">
                    This template is a draft. Students can only be assigned to published templates.
                    Edit the template to publish it before assigning students.
                  </Alert>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  return (
    <section aria-labelledby="schedule-templates-title" className="space-y-4">
      <SectionHeading
        id="schedule-templates-title"
        title="Templates"
        count={filteredTemplates.length}
        description={
          activeTerm === "all"
            ? "Standard schedule templates across all academic terms."
            : "Standard schedule templates defined for the selected academic term."
        }
      />

      {/* Filters Bar: Term, Semester, Study Group */}
      <div className="grid grid-cols-1 gap-4 rounded-md border border-hairline bg-surface-soft p-4 lg:grid-cols-3">
        <div>
          <DropDown searchable
            label="Academic term"
            value={activeTerm}
            options={termOptions}
            onChange={(e) => handleTermChange(e.target.value)}
          />
        </div>
        <div>
          <DropDown searchable
            label="Semester"
            value={activeSemester}
            options={semesterOptions}
            onChange={(e) => handleSemesterChange(e.target.value)}
          />
        </div>
        <div>
          <DropDown searchable
            label="Study group"
            value={activeGroup}
            options={groupOptions}
            onChange={(e) => handleGroupChange(e.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <Alert tone="neutral">Loading schedule templates…</Alert>
      ) : error ? (
        <Alert tone="error">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p>{error}</p>
            {onRefresh ? (
              <SecondaryButton size="sm" onClick={onRefresh}>
                Retry
              </SecondaryButton>
            ) : null}
          </div>
        </Alert>
      ) : templates.length === 0 ? (
        <EmptyState title="No schedule templates created yet">
          Use Create schedule template to configure a weekly template for a study group.
        </EmptyState>
      ) : filteredTemplates.length === 0 ? (
        <EmptyState
          title="No matching schedule templates"
          action={
            <SecondaryButton
              size="sm"
              onClick={() => {
                handleTermChange("all");
                handleSemesterChange("all");
                handleGroupChange("all");
              }}
            >
              Clear filters
            </SecondaryButton>
          }
        >
          No schedule templates match the selected filters.
        </EmptyState>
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
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-base font-medium text-ink">{group.termLabel}</h3>
                <span className="text-sm text-muted">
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

      {deletingTemplate && onTemplateDeleted ? (
        <TemplateDeleteDialog
          key={deletingTemplate.id}
          template={deletingTemplate}
          onClose={() => setDeletingTemplate(null)}
          onDeleted={(deleted) => {
            setDeletingTemplate(null);
            if (expandedId === deleted.id) setExpandedId(null);
            onTemplateDeleted(deleted);
          }}
        />
      ) : null}
    </section>
  );
}
