"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ScheduleTemplateSummary } from "@/types/scheduleTemplate.types";
import Alert from "@/components/ui/alert";
import StatusBadge from "@/components/ui/statusBadge";

interface StudentOption {
  studentId: string;
  fullName: string;
  email: string;
  major: string | null;
  currentSemester: number | null;
  studyGroup?: number | null;
  workflowStatus?: string;
}

interface TemplateStudentAssignerProps {
  template: ScheduleTemplateSummary;
  onStudentAssigned?: (studentId: string, studyGroup: number) => void;
}

export default function TemplateStudentAssigner({
  template,
  onStudentAssigned,
}: TemplateStudentAssignerProps) {
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Search query to filter students
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Fetch eligible normal students for this template's cohort
  useEffect(() => {
    let isCancelled = false;

    const params = new URLSearchParams({
      studentType: "normalStudent",
    });
    if (template.major) params.set("major", template.major);
    if (template.semester) params.set("semester", String(template.semester));

    fetch(`/api/students?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!isCancelled) {
          setLoading(false);
          if (json?.students && Array.isArray(json.students)) {
            setStudents(json.students);
          } else {
            setStudents([]);
          }
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setLoading(false);
          setError("Failed to load eligible normal students for this cohort.");
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [template.major, template.semester]);

  // Filter students based on search query
  const filteredStudents = useMemo(() => {
    if (!searchQuery.trim()) return students;
    const q = searchQuery.toLowerCase().trim();
    return students.filter(
      (s) =>
        s.fullName.toLowerCase().includes(q) ||
        s.studentId.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }, [students, searchQuery]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.studentId === selectedStudentId),
    [students, selectedStudentId]
  );

  const isAlreadyInGroup = selectedStudent?.studyGroup === template.studyGroup;

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent || isAlreadyInGroup) return;

    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const response = await fetch("/api/schedules/assign-group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: selectedStudent.studentId,
          termId: template.term,
          studyGroup: template.studyGroup,
          templateId: template.id,
        }),
      });

      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.error || "Failed to assign schedule.");
      }

      setSubmitSuccess(
        `Successfully assigned ${selectedStudent.fullName} (${selectedStudent.studentId}) to Group ${template.studyGroup}.`
      );

      // Update student's local group
      setStudents((prev) =>
        prev.map((s) =>
          s.studentId === selectedStudent.studentId
            ? { ...s, studyGroup: template.studyGroup }
            : s
        )
      );

      onStudentAssigned?.(selectedStudent.studentId, template.studyGroup);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "An unexpected error occurred."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="rounded-md border border-hairline bg-surface-soft p-5 space-y-4 mt-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
        <div>
          <h4 className="text-sm font-semibold uppercase tracking-wider text-ink">
            Assign Students &mdash; Group {template.studyGroup}
          </h4>
          <p className="text-caption text-muted mt-0.5">
            Eligible normal students for {template.major} Semester {template.semester}
          </p>
        </div>
        <span className="text-caption text-muted">
          {students.length} eligible {students.length === 1 ? "student" : "students"}
        </span>
      </div>

      {submitError ? <Alert tone="error">{submitError}</Alert> : null}
      {submitSuccess ? <Alert tone="success">{submitSuccess}</Alert> : null}

      {loading ? (
        <Alert tone="neutral">Loading eligible students for this cohort...</Alert>
      ) : error ? (
        <Alert tone="error">{error}</Alert>
      ) : students.length === 0 ? (
        <p className="text-sm text-muted">
          No normal students are currently enrolled in {template.major} Semester {template.semester}.
        </p>
      ) : (
        <form onSubmit={handleAssign} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Search Input Filter */}
            <div className="space-y-1.5">
              <label
                htmlFor={`search-${template.id}`}
                className="text-caption font-medium uppercase tracking-wider text-muted block"
              >
                Search Students
              </label>
              <input
                id={`search-${template.id}`}
                type="text"
                placeholder="Search by name, ID (e.g. 64-1234), or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-hairline bg-canvas px-3 py-2 text-sm text-ink placeholder:text-muted focus:border-ink focus:outline-none"
              />
            </div>

            {/* Selectable Dropdown */}
            <div className="space-y-1.5">
              <label
                htmlFor={`select-${template.id}`}
                className="text-caption font-medium uppercase tracking-wider text-muted block"
              >
                Select Student ({filteredStudents.length} matches)
              </label>
              <select
                id={`select-${template.id}`}
                value={selectedStudentId}
                onChange={(e) => {
                  setSelectedStudentId(e.target.value);
                  setSubmitError(null);
                  setSubmitSuccess(null);
                }}
                disabled={isSubmitting}
                className="w-full rounded-md border border-hairline bg-canvas px-3 py-2 text-sm text-ink focus:border-ink focus:outline-none"
              >
                <option value="">-- Choose a student to assign --</option>
                {filteredStudents.map((s) => (
                  <option key={s.studentId} value={s.studentId}>
                    {s.fullName} ({s.studentId}) &mdash;{" "}
                    {s.studyGroup ? `Group ${s.studyGroup}` : "Unassigned"}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Selected Student Details Card & Submit Button */}
          {selectedStudent && (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-hairline bg-canvas p-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-ink">
                    {selectedStudent.fullName}
                  </span>
                  <span className="text-caption text-muted">
                    ({selectedStudent.studentId})
                  </span>
                  <StatusBadge
                    tone={isAlreadyInGroup ? "neutral" : selectedStudent.studyGroup ? "info" : "neutral"}
                    size="sm"
                  >
                    {isAlreadyInGroup
                      ? `Already in Group ${template.studyGroup}`
                      : selectedStudent.studyGroup
                      ? `Currently in Group ${selectedStudent.studyGroup}`
                      : "Unassigned"}
                  </StatusBadge>
                </div>
                <p className="text-caption text-muted">{selectedStudent.email}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isSubmitting || isAlreadyInGroup}
                  className="inline-flex items-center justify-center rounded-md bg-ink px-4 py-2 text-sm font-medium text-canvas transition-colors hover:bg-ink/90 active:bg-ink focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting
                    ? "Assigning..."
                    : isAlreadyInGroup
                    ? `Already in Group ${template.studyGroup}`
                    : selectedStudent.studyGroup
                    ? `Reassign to Group ${template.studyGroup}`
                    : `Assign to Group ${template.studyGroup}`}
                </button>
              </div>
            </div>
          )}
        </form>
      )}
    </div>
  );
}
