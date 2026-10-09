"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ScheduleTemplateSummary } from "@/types/scheduleTemplate.types";
import Alert from "@/components/ui/alert";
import StatusBadge from "@/components/ui/statusBadge";
import SecondaryButton from "@/components/ui/secondaryButton";
import EmptyState from "@/components/ui/emptyState";
import DropDown from "@/components/ui/dropDown";
import { TextField } from "@/components/ui/textField";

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
  const [reloadIndex, setReloadIndex] = useState<number>(0);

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
            setError("Failed to load eligible normal students for this cohort.");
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
  }, [template.major, template.semester, reloadIndex]);

  const retryStudents = () => {
    setLoading(true);
    setError(null);
    setReloadIndex((prev) => prev + 1);
  };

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
        `Assigned ${selectedStudent.fullName} (${selectedStudent.studentId}) to group ${template.studyGroup}.`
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

  const studentOptions = filteredStudents.map((s) => ({
    value: s.studentId,
    label: `${s.fullName} (${s.studentId}) · ${s.studyGroup ? `Group ${s.studyGroup}` : "Unassigned"}`,
  }));

  return (
    <section
      aria-labelledby={`assign-students-${template.id}`}
      className="space-y-4 rounded-md border border-hairline bg-surface-soft p-4"
    >
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-hairline pb-4">
        <div>
          <h3 id={`assign-students-${template.id}`} className="text-base font-medium text-ink">
            Assign students to group {template.studyGroup}
          </h3>
          <p className="mt-1 text-sm text-muted">
            Eligible normal students for {template.major} semester {template.semester}
          </p>
        </div>
        <span className="text-sm text-muted">
          {students.length} eligible {students.length === 1 ? "student" : "students"}
        </span>
      </div>

      {submitError ? <Alert tone="error">{submitError}</Alert> : null}
      {submitSuccess ? <Alert tone="success">{submitSuccess}</Alert> : null}

      {loading ? (
        <Alert tone="neutral">Loading eligible students for this cohort…</Alert>
      ) : error ? (
        <Alert tone="error">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p>{error}</p>
            <SecondaryButton size="sm" onClick={retryStudents}>
              Retry
            </SecondaryButton>
          </div>
        </Alert>
      ) : students.length === 0 ? (
        <EmptyState title="No eligible students">
          No normal students are currently enrolled in {template.major} semester {template.semester}.
        </EmptyState>
      ) : (
        <form onSubmit={handleAssign} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <TextField
              label="Search students"
              type="search"
              placeholder="Name, ID (e.g. 64-1234), or email"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <DropDown searchable
              label={`Student (${filteredStudents.length} ${filteredStudents.length === 1 ? "match" : "matches"})`}
              placeholder="Choose a student to assign"
              value={selectedStudentId}
              options={studentOptions}
              disabled={isSubmitting}
              onChange={(e) => {
                setSelectedStudentId(e.target.value);
                setSubmitError(null);
                setSubmitSuccess(null);
              }}
            />
          </div>

          {selectedStudent ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-hairline bg-canvas p-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-ink">{selectedStudent.fullName}</span>
                  <span className="text-sm text-muted">({selectedStudent.studentId})</span>
                  <StatusBadge
                    tone={isAlreadyInGroup ? "neutral" : selectedStudent.studyGroup ? "info" : "neutral"}
                    size="sm"
                  >
                    {isAlreadyInGroup
                      ? `Already in group ${template.studyGroup}`
                      : selectedStudent.studyGroup
                      ? `Currently in group ${selectedStudent.studyGroup}`
                      : "Unassigned"}
                  </StatusBadge>
                </div>
                <p className="text-sm text-muted">{selectedStudent.email}</p>
              </div>

              <SecondaryButton type="submit" size="sm" disabled={isSubmitting || isAlreadyInGroup}>
                {isSubmitting
                  ? "Assigning…"
                  : isAlreadyInGroup
                  ? `Already in group ${template.studyGroup}`
                  : selectedStudent.studyGroup
                  ? `Reassign to group ${template.studyGroup}`
                  : `Assign to group ${template.studyGroup}`}
              </SecondaryButton>
            </div>
          ) : null}
        </form>
      )}
    </section>
  );
}
