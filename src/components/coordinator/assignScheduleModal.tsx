"use client";

import React, { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import DropDown from "@/components/ui/dropDown";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import IconButton, { CloseIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { humanizeLabel } from "@/utils/format.utils";
import { pickDefaultTerm } from "@/utils/termDates";
import type { ScheduleTemplateSummary } from "@/types/scheduleTemplate.types";

export interface StudentToAssign {
  studentId: string;
  fullName: string;
  email: string;
  major: string | null;
  currentSemester: number | null;
  studyGroup?: number | null;
}

export interface AssignScheduleModalProps {
  student: StudentToAssign | null;
  isOpen: boolean;
  onClose: () => void;
  onAssigned: (studentId: string, newGroup: number) => void;
}

interface TermOption {
  id: string;
  label: string;
  termStart?: string;
  termEnd?: string;
}

function AssignScheduleModalContent({
  student,
  onClose,
  onAssigned,
}: {
  student: StudentToAssign;
  onClose: () => void;
  onAssigned: (studentId: string, newGroup: number) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [termsReload, setTermsReload] = useState(0);
  const [termsResult, setTermsResult] = useState<{ reload: number; error: string | null }>({
    reload: -1,
    error: null,
  });
  const [templates, setTemplates] = useState<ScheduleTemplateSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [templatesReload, setTemplatesReload] = useState(0);
  const [templatesResult, setTemplatesResult] = useState<{ key: string; error: string | null }>({
    key: "",
    error: null,
  });
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [currentGroup, setCurrentGroup] = useState<number | null>(student.studyGroup ?? null);
  const [isClosing, setIsClosing] = useState<boolean>(false);
  const isBusy = isSubmitting || isClosing;

  const hasCohort = Boolean(student.major && student.currentSemester);
  const templatesKey = `${selectedTermId}|${templatesReload}`;
  const loadingTerms = termsResult.reload !== termsReload;
  const termsError = loadingTerms ? null : termsResult.error;
  const loadingTemplates =
    Boolean(selectedTermId) && hasCohort && templatesResult.key !== templatesKey;
  const templatesError = loadingTemplates ? null : templatesResult.error;

  // 1. Fetch available terms
  useEffect(() => {
    let isCancelled = false;
    fetch("/api/schedule-templates?meta=terms")
      .then((res) => {
        if (!res.ok) throw new Error("terms");
        return res.json();
      })
      .then((json) => {
        if (isCancelled) return;
        if (!json?.success || !Array.isArray(json.data)) throw new Error("terms");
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
            termStart: t.termStart,
            termEnd: t.termEnd,
          })
        );
        setTerms(mapped);
        const defaultTermId = pickDefaultTerm(mapped)?.id;
        if (defaultTermId) setSelectedTermId((prev) => prev || defaultTermId);
        setTermsResult({ reload: termsReload, error: null });
      })
      .catch(() => {
        if (!isCancelled) {
          setTermsResult({ reload: termsReload, error: "Academic terms could not be loaded." });
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [termsReload]);

  // 2. Fetch published templates for the student's cohort in selected term
  useEffect(() => {
    if (!selectedTermId || !student.major || !student.currentSemester) {
      return;
    }

    let isCancelled = false;
    const key = `${selectedTermId}|${templatesReload}`;

    fetch(`/api/schedule-templates?term=${encodeURIComponent(selectedTermId)}`)
      .then((res) => {
        if (!res.ok) throw new Error("templates");
        return res.json();
      })
      .then((json) => {
        if (!isCancelled) {
          setTemplatesResult({ key, error: null });
          if (json?.success && Array.isArray(json.data)) {
            // Filter to student's major, semester, and MUST BE PUBLISHED (Req 30)
            const eligible = json.data.filter(
              (t: ScheduleTemplateSummary) =>
                t.major === student.major &&
                t.semester === student.currentSemester &&
                t.isPublished === true
            );
            setTemplates(eligible);
            if (eligible.length > 0) {
              const firstOtherGroup =
                eligible.find((t: ScheduleTemplateSummary) => t.studyGroup !== student.studyGroup) ?? eligible[0];
              setSelectedGroupId(String(firstOtherGroup.studyGroup));
            } else {
              setSelectedGroupId("");
            }
          } else {
            setTemplates([]);
          }
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setTemplates([]);
          setSelectedGroupId("");
          setTemplatesResult({ key, error: "Schedule templates for this term could not be loaded." });
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedTermId, templatesReload, student.major, student.currentSemester, student.studyGroup]);

  const selectedTemplate = templates.find(
    (t) => String(t.studyGroup) === selectedGroupId
  );

  const isReassignment = currentGroup !== null && currentGroup > 0;
  const isCurrentGroupSelected = Boolean(selectedGroupId) && String(currentGroup) === selectedGroupId;

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isClosing) return undefined;
    const timer = window.setTimeout(() => onCloseRef.current(), 900);
    return () => window.clearTimeout(timer);
  }, [isClosing]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget && !isSubmitting) onClose();
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate || isBusy || isCurrentGroupSelected) return;

    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/schedules/assign-group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: student.studentId,
          termId: selectedTermId,
          studyGroup: selectedTemplate.studyGroup,
          templateId: selectedTemplate.id,
        }),
      });

      const json = await response.json();

      if (!response.ok) {
        throw new Error(json.error || "Failed to assign schedule.");
      }

      setSuccessMessage(
        `Assigned ${student.fullName} to group ${selectedTemplate.studyGroup}.`
      );
      setCurrentGroup(selectedTemplate.studyGroup);
      onAssigned(student.studentId, selectedTemplate.studyGroup);
      setIsClosing(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !isSubmitting) {
          event.preventDefault();
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!isSubmitting) onClose();
      }}
      onClick={handleBackdropClick}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      className="fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100vw_-_2rem)] max-w-[42rem] overflow-y-auto rounded-md border border-hairline bg-canvas p-0 text-ink backdrop:bg-overlay"
    >
      <div className="space-y-6 p-6">
        <header className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
          <div className="space-y-2">
            <p className="text-caption text-muted">Standard schedule</p>
            <h2 id={titleId} className="text-title-lg font-normal text-ink">
              {isReassignment ? "Reassign student schedule group" : "Assign student schedule group"}
            </h2>
            <p id={descriptionId} className="text-sm text-body">
              Create a processed schedule for this student from the published group template.
            </p>
          </div>
          <IconButton label="Close dialog" onClick={onClose} disabled={isSubmitting}>
            <CloseIcon />
          </IconButton>
        </header>

        <dl className="grid grid-cols-2 gap-4 rounded-md border border-hairline bg-surface-soft p-4 sm:grid-cols-4">
          <div>
            <dt className="text-caption text-muted">Student</dt>
            <dd className="mt-1 text-sm font-medium text-ink">{student.fullName}</dd>
            <dd className="text-caption text-muted">{student.studentId}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Cohort</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {student.major ?? "Undeclared"} · Semester {student.currentSemester ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Current group</dt>
            <dd className="mt-1 text-sm font-medium text-ink">
              {currentGroup ? `Group ${currentGroup}` : "Unassigned"}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-muted">Status</dt>
            <dd className="mt-1">
              <StatusBadge tone={currentGroup ? "success" : "neutral"} size="sm">
                {currentGroup ? "Assigned" : "Pending"}
              </StatusBadge>
            </dd>
          </div>
        </dl>

        {termsError ? (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span>{termsError}</span>
              <SecondaryButton size="sm" onClick={() => setTermsReload((value) => value + 1)}>
                Retry
              </SecondaryButton>
            </div>
          </Alert>
        ) : null}
        {templatesError ? (
          <Alert tone="error">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <span>{templatesError}</span>
              <SecondaryButton size="sm" onClick={() => setTemplatesReload((value) => value + 1)}>
                Retry
              </SecondaryButton>
            </div>
          </Alert>
        ) : null}
        {error ? <Alert tone="error">{error}</Alert> : null}
        {successMessage ? <Alert tone="success">{successMessage}</Alert> : null}

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <DropDown searchable
                label="Academic term"
                value={selectedTermId}
                options={terms.map((t) => ({ label: t.label, value: t.id }))}
                onChange={(e) => {
                  setSelectedTermId(e.target.value);
                  setError(null);
                }}
                disabled={isBusy || terms.length === 0}
              />
            </div>

            <div>
              <DropDown searchable
                label="Target study group"
                value={selectedGroupId}
                options={
                  loadingTemplates || templates.length === 0
                    ? [{ label: loadingTemplates ? "Loading groups…" : "No published templates", value: "" }]
                    : templates.map((t) => ({
                        label: `Group ${t.studyGroup} (${t.totalSlots} slots)`,
                        value: String(t.studyGroup),
                      }))
                }
                onChange={(e) => setSelectedGroupId(e.target.value)}
                disabled={isBusy || loadingTemplates || templates.length === 0}
              />
            </div>
          </div>

          {loadingTerms ? <Alert>Loading academic terms…</Alert> : null}
          {!loadingTerms && !termsError && terms.length === 0 ? (
            <Alert tone="info">No academic terms are available yet.</Alert>
          ) : null}
          {loadingTemplates ? <Alert>Loading published templates…</Alert> : null}

          {/* Published Templates Availability Notice */}
          {selectedTermId && hasCohort && !loadingTemplates && !templatesError && templates.length === 0 && (
            <Alert tone="info">
              No published standard schedule templates exist for{" "}
              <strong>
                {student.major} Semester {student.currentSemester}
              </strong>{" "}
              in the selected academic term. Please create and publish a template for this cohort first.
            </Alert>
          )}

          {!loadingTemplates && selectedTemplate && selectedTemplate.slots && selectedTemplate.slots.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-medium text-ink">
                  Timetable preview, group {selectedTemplate.studyGroup}
                </h3>
                <span className="text-caption text-muted">
                  {selectedTemplate.slots.length} weekly slots
                </span>
              </div>

              <div className="max-h-64 overflow-auto rounded-md border border-hairline">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">
                    Weekly slots for group {selectedTemplate.studyGroup}
                  </caption>
                  <thead className="sticky top-0 bg-surface-soft text-muted">
                    <tr>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Course</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Type</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Day</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Time</th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3 font-medium">Room</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline bg-canvas">
                    {selectedTemplate.slots.map((s) => (
                      <tr key={s.slotId}>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">{s.courseCode}</td>
                        <td className="px-4 py-3 text-body">{humanizeLabel(s.type)}</td>
                        <td className="px-4 py-3 text-body">{s.day}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-body">
                          {s.startTime}–{s.endTime}
                        </td>
                        <td className="px-4 py-3 text-muted">{s.room}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <footer className="flex flex-col-reverse gap-2 border-t border-hairline pt-4 sm:flex-row sm:justify-end">
            <SecondaryButton size="sm" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </SecondaryButton>
            <CreateSomethingButton
              type="submit"
              showIcon={false}
              isLoading={isSubmitting}
              disabled={
                isClosing ||
                loadingTemplates ||
                !selectedTemplate ||
                isCurrentGroupSelected
              }
            >
              {isSubmitting
                ? "Assigning schedule…"
                : isCurrentGroupSelected
                ? "Already in this group"
                : isReassignment
                ? `Reassign to group ${selectedGroupId}`
                : `Assign to group ${selectedGroupId}`}
            </CreateSomethingButton>
          </footer>
        </form>
      </div>
    </dialog>
  );
}

export default function AssignScheduleModal(props: AssignScheduleModalProps) {
  if (!props.isOpen || !props.student) return null;
  return (
    <AssignScheduleModalContent
      student={props.student}
      onClose={props.onClose}
      onAssigned={props.onAssigned}
    />
  );
}
