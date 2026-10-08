"use client";

import React, { useEffect, useState } from "react";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import CreateTemplateCard from "@/components/schedule-templates/createTemplateCard";
import TemplateListCard from "@/components/schedule-templates/templateListCard";
import type { ScheduleTemplateSummary } from "@/types/scheduleTemplate.types";

export interface TermOption {
  id: string;
  label: string;
  academicYear: string;
  season: string;
}

const DEFAULT_TERMS: TermOption[] = [
  {
    id: "68df00000000000000000002",
    label: "Winter 2026/2027",
    academicYear: "2026/2027",
    season: "Winter",
  },
  {
    id: "6ac761fa88e083d9ef854c04",
    label: "Spring 2027/2028",
    academicYear: "2027/2028",
    season: "Spring",
  },
  {
    id: "6ac76f903871490d50208263",
    label: "Winter 2028/2029",
    academicYear: "2028/2029",
    season: "Winter",
  },
];

export default function CoordinatorScheduleTemplatesPage() {
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [editingTemplate, setEditingTemplate] = useState<ScheduleTemplateSummary | null>(null);
  const [formInstanceKey, setFormInstanceKey] = useState<number>(0);

  const isFormOpen = isCreating || editingTemplate !== null;

  // Available academic terms
  const [terms, setTerms] = useState<TermOption[]>(DEFAULT_TERMS);

  // Creation card term state (independent from list view)
  const [createTermId, setCreateTermId] = useState<string>("");

  // "Created Schedule Templates" list filter states
  const [viewTermId, setViewTermId] = useState<string>("all");
  const [viewSemester, setViewSemester] = useState<string>("all");
  const [viewGroup, setViewGroup] = useState<string>("all");

  const [templates, setTemplates] = useState<ScheduleTemplateSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshIndex, setRefreshIndex] = useState<number>(0);

  // Fetch available academic terms
  useEffect(() => {
    let isCancelled = false;

    fetch("/api/schedule-templates?meta=terms", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!isCancelled && json?.success && Array.isArray(json.data) && json.data.length > 0) {
          const mapped: TermOption[] = json.data.map(
            (t: { _id?: string; id?: string; academicYear: string; season: string; label?: string }) => ({
              id: t._id || t.id || "",
              label: t.label || `${t.season} ${t.academicYear}`,
              academicYear: t.academicYear,
              season: t.season,
            })
          );
          setTerms(mapped);
          setCreateTermId((prev) => prev || mapped[0].id);
        }
      })
      .catch(() => {
        // Fallback already in place
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  // Fetch templates for the list view based on viewTermId
  useEffect(() => {
    let isCancelled = false;

    const url =
      viewTermId === "all"
        ? "/api/schedule-templates"
        : `/api/schedule-templates?term=${encodeURIComponent(viewTermId)}`;

    fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!isCancelled) {
          if (json?.success && Array.isArray(json.data)) {
            setTemplates(json.data);
          } else {
            setTemplates([]);
          }
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setError("Could not load schedule templates.");
          setTemplates([]);
          setIsLoading(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [viewTermId, refreshIndex]);

  const handleViewTermChange = (termId: string) => {
    setViewTermId(termId);
    setIsLoading(true);
    setError(null);
  };

  const handleTemplateCreated = () => {
    setIsCreating(false);
    setIsLoading(true);
    setRefreshIndex((prev) => prev + 1);
  };

  const handleStartEdit = (tpl: ScheduleTemplateSummary) => {
    setIsCreating(false);
    setEditingTemplate(tpl);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleTemplateUpdated = () => {
    setEditingTemplate(null);
    setIsLoading(true);
    setRefreshIndex((prev) => prev + 1);
  };

  return (
    <PageShell>
      <div className="space-y-section">
        <PageHeader
          kicker="Coordinator Portal"
          title="Standard Schedule Templates"
          description="Create and organize fixed weekly timetable templates for normal student cohorts by major, semester, and study group."
          actions={
            <div
              inert={isFormOpen}
              className={`transition-all ${
                isFormOpen
                  ? "opacity-0 pointer-events-none scale-95 duration-150 ease-out"
                  : "opacity-100 pointer-events-auto scale-100 duration-400 ease-in-out delay-150"
              }`}
            >
              <CreateSomethingButton
                label="Create schedule template"
                onClick={() => {
                  setEditingTemplate(null);
                  setFormInstanceKey((prev) => prev + 1);
                  setIsCreating(true);
                }}
              />
            </div>
          }
        />

        {/* Animated create/edit form; collapses to zero height when closed */}
        <div
          inert={!isFormOpen}
          className={`grid transition-all ${
            isFormOpen
              ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-500 ease-out"
              : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-800 ease-in-out"
          }`}
        >
          <div className="overflow-hidden">
            <div
              className={`transition-opacity ${
                isFormOpen ? "opacity-100 duration-500" : "opacity-0 duration-500"
              }`}
            >
              {editingTemplate ? (
                <CreateTemplateCard
                  key={`edit-template-${editingTemplate.id}`}
                  mode="edit"
                  templateId={editingTemplate.id}
                  title={`Edit standard schedule template: ${editingTemplate.major} Sem ${editingTemplate.semester} Group ${editingTemplate.studyGroup}`}
                  initialData={{
                    term: editingTemplate.term,
                    major: editingTemplate.major,
                    semester: editingTemplate.semester,
                    studyGroup: editingTemplate.studyGroup,
                    isPublished: editingTemplate.isPublished,
                    slots: editingTemplate.slots,
                  }}
                  onTemplateUpdated={handleTemplateUpdated}
                  onCancel={() => setEditingTemplate(null)}
                />
              ) : (
                <CreateTemplateCard
                  key={`create-template-${formInstanceKey}`}
                  mode="create"
                  selectedTermId={createTermId}
                  onTermChange={setCreateTermId}
                  onTemplateCreated={handleTemplateCreated}
                  onCancel={() => setIsCreating(false)}
                />
              )}
            </div>
          </div>
        </div>

        <TemplateListCard
          templates={templates}
          terms={terms}
          selectedTermId={viewTermId}
          onTermChange={handleViewTermChange}
          selectedSemester={viewSemester}
          onSemesterChange={setViewSemester}
          selectedGroup={viewGroup}
          onGroupChange={setViewGroup}
          onEditTemplate={handleStartEdit}
          isLoading={isLoading}
          error={error}
          onRefresh={() => setRefreshIndex((prev) => prev + 1)}
        />
      </div>
    </PageShell>
  );
}
