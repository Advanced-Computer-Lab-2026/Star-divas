"use client";

import React, { useEffect, useState } from "react";
import DropDown from "@/components/ui/dropDown";
import Alert from "@/components/ui/alert";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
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
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [selectedTermId, setSelectedTermId] = useState<string>("");
  const [templates, setTemplates] = useState<ScheduleTemplateSummary[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [loadingTemplates, setLoadingTemplates] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // 1. Fetch available terms
  useEffect(() => {
    let isCancelled = false;
    fetch("/api/schedule-templates?meta=terms")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!isCancelled && json?.success && Array.isArray(json.data) && json.data.length > 0) {
          const mapped: TermOption[] = json.data.map(
            (t: { _id?: string; id?: string; academicYear: string; season: string; label?: string }) => ({
              id: t._id || t.id || "",
              label: t.label || `${t.season} ${t.academicYear}`,
            })
          );
          setTerms(mapped);
          setSelectedTermId((prev) => prev || mapped[0].id);
        }
      })
      .catch(() => {
        // Fallback or ignore
      });

    return () => {
      isCancelled = true;
    };
  }, []);

  // 2. Fetch published templates for the student's cohort in selected term
  useEffect(() => {
    if (!selectedTermId || !student.major || !student.currentSemester) {
      return;
    }

    let isCancelled = false;

    fetch(`/api/schedule-templates?term=${encodeURIComponent(selectedTermId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!isCancelled) {
          setLoadingTemplates(false);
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
              setSelectedGroupId(String(eligible[0].studyGroup));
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
          setLoadingTemplates(false);
          setError("Failed to load schedule templates for this term.");
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedTermId, student.major, student.currentSemester]);

  const selectedTemplate = templates.find(
    (t) => String(t.studyGroup) === selectedGroupId
  );

  const isReassignment =
    student.studyGroup !== undefined &&
    student.studyGroup !== null &&
    student.studyGroup > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTemplate) return;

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
        `Successfully assigned ${student.fullName} to Group ${selectedTemplate.studyGroup}.`
      );

      setTimeout(() => {
        onAssigned(student.studentId, selectedTemplate.studyGroup);
        onClose();
      }, 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-overlay/60 backdrop-blur-xs">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-md border border-hairline bg-canvas p-6 space-y-6 text-ink shadow-lg">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-hairline pb-4">
          <div>
            <span className="text-caption text-muted uppercase tracking-wider">
              Requirement 30 &middot; Standard Schedule
            </span>
            <h2 className="text-title-lg font-medium text-ink mt-1">
              {isReassignment ? "Reassign student schedule group" : "Assign student schedule group"}
            </h2>
            <p className="text-sm text-muted mt-1">
              Create a processed schedule for this student from the published group template.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted hover:text-ink focus:outline-none"
            aria-label="Close dialog"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Student Profile Card */}
        <div className="rounded-md border border-hairline bg-surface-soft p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
          <div>
            <span className="text-caption text-muted block">Student</span>
            <span className="font-medium text-ink block">{student.fullName}</span>
            <span className="text-caption text-muted">{student.studentId}</span>
          </div>
          <div>
            <span className="text-caption text-muted block">Cohort</span>
            <span className="font-medium text-ink block">
              {student.major ?? "Undeclared"} &middot; Sem {student.currentSemester ?? "—"}
            </span>
          </div>
          <div>
            <span className="text-caption text-muted block">Current Group</span>
            <span className="font-medium text-ink block">
              {student.studyGroup ? `Group ${student.studyGroup}` : "Unassigned"}
            </span>
          </div>
          <div>
            <span className="text-caption text-muted block">Status</span>
            <StatusBadge tone={student.studyGroup ? "success" : "neutral"} size="sm">
              {student.studyGroup ? "Assigned" : "Pending"}
            </StatusBadge>
          </div>
        </div>

        {error ? <Alert tone="error">{error}</Alert> : null}
        {successMessage ? <Alert tone="success">{successMessage}</Alert> : null}

        {/* Form Controls */}
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <DropDown
                label="Academic Term"
                value={selectedTermId}
                options={terms.map((t) => ({ label: t.label, value: t.id }))}
                onChange={(e) => {
                  setSelectedTermId(e.target.value);
                  setLoadingTemplates(true);
                  setError(null);
                }}
                disabled={isSubmitting || terms.length === 0}
              />
            </div>

            <div>
              <DropDown
                label="Target Study Group"
                value={selectedGroupId}
                options={
                  templates.length === 0
                    ? [{ label: loadingTemplates ? "Loading groups..." : "No published templates", value: "" }]
                    : templates.map((t) => ({
                        label: `Group ${t.studyGroup} (${t.totalSlots} slots)`,
                        value: String(t.studyGroup),
                      }))
                }
                onChange={(e) => setSelectedGroupId(e.target.value)}
                disabled={isSubmitting || loadingTemplates || templates.length === 0}
              />
            </div>
          </div>

          {/* Published Templates Availability Notice */}
          {!loadingTemplates && templates.length === 0 && (
            <Alert tone="neutral">
              No published standard schedule templates exist for{" "}
              <strong>
                {student.major} Semester {student.currentSemester}
              </strong>{" "}
              in the selected academic term. Please create and publish a template for this cohort first.
            </Alert>
          )}

          {/* Selected Template Timetable Preview */}
          {selectedTemplate && selectedTemplate.slots && selectedTemplate.slots.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink">
                  Timetable preview &mdash; Group {selectedTemplate.studyGroup}
                </span>
                <span className="text-caption text-muted">
                  {selectedTemplate.slots.length} weekly slots
                </span>
              </div>

              <div className="max-h-48 overflow-y-auto rounded-md border border-hairline">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-soft text-muted border-b border-hairline sticky top-0">
                    <tr>
                      <th className="px-3 py-2">Course</th>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Day</th>
                      <th className="px-3 py-2">Time</th>
                      <th className="px-3 py-2">Room</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline bg-canvas">
                    {selectedTemplate.slots.map((s) => (
                      <tr key={s.slotId}>
                        <td className="px-3 py-2 font-medium text-ink">{s.courseCode}</td>
                        <td className="px-3 py-2 capitalize text-body">{s.type}</td>
                        <td className="px-3 py-2 text-body">{s.day}</td>
                        <td className="px-3 py-2 text-body">
                          {s.startTime} &ndash; {s.endTime}
                        </td>
                        <td className="px-3 py-2 text-muted">{s.room}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-hairline">
            <SecondaryButton size="md" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </SecondaryButton>
            <button
              type="submit"
              disabled={
                isSubmitting ||
                loadingTemplates ||
                !selectedTemplate ||
                String(student.studyGroup) === selectedGroupId
              }
              className="inline-flex items-center justify-center rounded-md bg-ink px-4 py-2 text-sm font-medium text-canvas transition-colors hover:bg-ink/90 active:bg-ink focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting
                ? "Assigning schedule..."
                : String(student.studyGroup) === selectedGroupId
                ? "Already in this group"
                : isReassignment
                ? `Reassign to Group ${selectedGroupId}`
                : `Assign to Group ${selectedGroupId}`}
            </button>
          </div>
        </form>
      </div>
    </div>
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
