"use client";

import React, { useEffect, useState } from "react";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import CreateTemplateCard from "@/components/schedule-templates/createTemplateCard";
import TemplateListCard from "@/components/schedule-templates/templateListCard";
import type { ScheduleTemplateSummary } from "@/types/scheduleTemplate.types";
import { pickDefaultTerm } from "@/utils/termDates";

export interface TermOption {
  id: string;
  label: string;
  academicYear: string;
  season: string;
  termStart?: string;
  termEnd?: string;
}

export default function CoordinatorScheduleTemplatesPage() {
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [editingTemplate, setEditingTemplate] = useState<ScheduleTemplateSummary | null>(null);
  const [formInstanceKey, setFormInstanceKey] = useState<number>(0);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isFormOpen = isCreating || editingTemplate !== null;

  const [terms, setTerms] = useState<TermOption[]>([]);
  const [isLoadingTerms, setIsLoadingTerms] = useState<boolean>(true);
  const [termsError, setTermsError] = useState<string | null>(null);
  const [termsRefreshIndex, setTermsRefreshIndex] = useState<number>(0);

  // Creation card term state (independent from list view)
  const [createTermId, setCreateTermId] = useState<string>("");

  const [viewTermId, setViewTermId] = useState<string>("all");
  const [viewSemester, setViewSemester] = useState<string>("all");
  const [viewGroup, setViewGroup] = useState<string>("all");

  const [templates, setTemplates] = useState<ScheduleTemplateSummary[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshIndex, setRefreshIndex] = useState<number>(0);

  useEffect(() => {
    let isCancelled = false;

    fetch("/api/schedule-templates?meta=terms", { credentials: "same-origin" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (isCancelled) return;
        if (!res.ok || !json?.success || !Array.isArray(json.data)) {
          setTerms([]);
          setTermsError("Could not load academic terms.");
        } else {
          const mapped: TermOption[] = json.data.map(
            (t: {
              _id?: string;
              id?: string;
              academicYear: string;
              season: string;
              label?: string;
              termStart?: string;
              termEnd?: string;
            }) => ({
              id: t._id || t.id || "",
              label: t.label || `${t.season} ${t.academicYear}`,
              academicYear: t.academicYear,
              season: t.season,
              termStart: t.termStart,
              termEnd: t.termEnd,
            })
          );
          setTerms(mapped);
          const defaultTermId = pickDefaultTerm(mapped)?.id;
          if (defaultTermId) {
            setCreateTermId((prev) => prev || defaultTermId);
          }
        }
        setIsLoadingTerms(false);
      })
      .catch(() => {
        if (!isCancelled) {
          setTerms([]);
          setTermsError("Could not load academic terms.");
          setIsLoadingTerms(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [termsRefreshIndex]);

  useEffect(() => {
    let isCancelled = false;

    const url =
      viewTermId === "all"
        ? "/api/schedule-templates"
        : `/api/schedule-templates?term=${encodeURIComponent(viewTermId)}`;

    fetch(url, { credentials: "same-origin" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (isCancelled) return;
        if (res.ok && json?.success && Array.isArray(json.data)) {
          setTemplates(json.data);
          setError(null);
        } else {
          setTemplates([]);
          setError(json?.error || "Could not load schedule templates.");
        }
        setIsLoading(false);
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

  const refreshTemplates = () => {
    setIsLoading(true);
    setError(null);
    setRefreshIndex((prev) => prev + 1);
  };

  const retryTerms = () => {
    setIsLoadingTerms(true);
    setTermsError(null);
    setTermsRefreshIndex((prev) => prev + 1);
  };

  const handleViewTermChange = (termId: string) => {
    setViewTermId(termId);
    setIsLoading(true);
    setError(null);
  };

  const handleTemplateCreated = () => {
    setIsCreating(false);
    setSuccessMessage("Template created.");
    refreshTemplates();
  };

  const handleStartEdit = (tpl: ScheduleTemplateSummary) => {
    setIsCreating(false);
    setSuccessMessage(null);
    setEditingTemplate(tpl);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleTemplateUpdated = () => {
    setEditingTemplate(null);
    setSuccessMessage("Template saved.");
    refreshTemplates();
  };

  const handleTemplateDeleted = (tpl: ScheduleTemplateSummary) => {
    if (editingTemplate?.id === tpl.id) setEditingTemplate(null);
    setSuccessMessage("Template deleted.");
    refreshTemplates();
  };

  return (
    <PageShell>
      <div className="space-y-section">
        <PageHeader
          kicker="Coordinator workspace"
          title="Schedule templates"
          description="Create and organize fixed weekly timetable templates for normal student cohorts by major, semester, and study group."
          actions={
            <div
              inert={isFormOpen}
              className={`flex transition-all ${
                isFormOpen
                  ? "opacity-0 pointer-events-none scale-95 duration-[var(--motion-fast)] ease-[var(--motion-ease)]"
                  : "opacity-100 pointer-events-auto scale-100 duration-[var(--motion-standard)] ease-[var(--motion-ease)] delay-[var(--motion-fast)]"
              }`}
            >
              <CreateSomethingButton
                label="Create schedule template"
                onClick={() => {
                  setEditingTemplate(null);
                  setSuccessMessage(null);
                  setFormInstanceKey((prev) => prev + 1);
                  setIsCreating(true);
                }}
              />
            </div>
          }
        />

        {isLoadingTerms ? (
          <Alert>Loading academic terms…</Alert>
        ) : termsError ? (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p>{termsError}</p>
              <SecondaryButton size="sm" onClick={retryTerms}>
                Retry
              </SecondaryButton>
            </div>
          </Alert>
        ) : null}

        {successMessage ? (
          <Alert tone="success" role="status">
            {successMessage}
          </Alert>
        ) : null}

        <div>
          {/* Animated create/edit form; collapses to zero height (and zero spacing) when closed */}
          <div
            inert={!isFormOpen}
            className={`grid transition-all ${
              isFormOpen
                ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
                : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
            }`}
          >
            <div className="overflow-hidden">
              <div
                className={`pb-section transition-opacity ${
                  isFormOpen ? "opacity-100 duration-[var(--motion-standard)]" : "opacity-0 duration-[var(--motion-standard)]"
                }`}
              >
                {editingTemplate ? (
                  <CreateTemplateCard
                    key={`edit-template-${editingTemplate.id}`}
                    mode="edit"
                    templateId={editingTemplate.id}
                    terms={terms}
                    title={`Edit schedule template: ${editingTemplate.major} · Semester ${editingTemplate.semester} · Group ${editingTemplate.studyGroup}`}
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
                    terms={terms}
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
            onRefresh={refreshTemplates}
            onTemplateDeleted={handleTemplateDeleted}
          />
        </div>
      </div>
    </PageShell>
  );
}
