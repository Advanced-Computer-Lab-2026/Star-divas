"use client";

import React, { useState, useEffect, useMemo, useId, useCallback } from "react";
import Alert from "@/components/ui/alert";
import StatusBadge from "@/components/ui/statusBadge";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import type { CourseSlotCapacityDetail } from "@/types/courseOffering.types";
import type { SlotType } from "@/constants";
import { isTimeOverlapping } from "@/utils/slot.utils";
import { cx } from "@/utils/classNames";

export interface CourseSlotAssignmentFormProps {
  studentId: string;
  termId: string;
  courseCode: string;
  courseTitle?: string;
  slots: CourseSlotCapacityDetail[];
  onAssigned?: () => void;
}

interface ExistingSlot {
  courseCode: string;
  slotId: string;
  type: string;
  day: string;
  startTime: string;
  endTime: string;
  room: string;
}

export default function CourseSlotAssignmentForm({
  studentId,
  termId,
  courseCode,
  courseTitle,
  slots,
  onAssigned,
}: CourseSlotAssignmentFormProps) {
  const [existingSlots, setExistingSlots] = useState<ExistingSlot[]>([]);
  const [isLoadingSchedule, setIsLoadingSchedule] = useState<boolean>(true);
  const [reloadScheduleToken, setReloadScheduleToken] = useState<number>(0);

  const [selectedSlotIds, setSelectedSlotIds] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Requirement 77: Change slot state
  const [changingSlotId, setChangingSlotId] = useState<string | null>(null);
  const [selectedReplacementSlotId, setSelectedReplacementSlotId] = useState<string | null>(null);
  const [isChangingSlot, setIsChangingSlot] = useState<boolean>(false);
  const [changeSlotError, setChangeSlotError] = useState<string | null>(null);
  const [changeSlotSuccess, setChangeSlotSuccess] = useState<string | null>(null);

  // Requirement 78: Remove slot state
  const [removingSlotId, setRemovingSlotId] = useState<string | null>(null);
  const [isRemovingSlot, setIsRemovingSlot] = useState<boolean>(false);

  // Requirement 80: Schedule readiness state
  const [scheduleStatus, setScheduleStatus] = useState<string>("draft");
  const isLocked = scheduleStatus === "readyForStudentReview" || scheduleStatus === "processed";
  const [isMarkingReady, setIsMarkingReady] = useState<boolean>(false);
  const [markReadyError, setMarkReadyError] = useState<string | null>(null);
  const [markReadySuccess, setMarkReadySuccess] = useState<string | null>(null);

  // Requirement 81: Process schedule state
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processError, setProcessError] = useState<string | null>(null);
  const [processSuccess, setProcessSuccess] = useState<string | null>(null);

  // Requirement 82: Reopen schedule state
  const [isReopenPromptOpen, setIsReopenPromptOpen] = useState<boolean>(false);
  const [reopenReason, setReopenReason] = useState<string>("");
  const [isReopening, setIsReopening] = useState<boolean>(false);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const [reopenSuccess, setReopenSuccess] = useState<string | null>(null);

  const formId = useId();

  // Load student's current schedule slots to detect clashes and already-assigned courses
  useEffect(() => {
    const handleUpdate = () => {
      setReloadScheduleToken((prev) => prev + 1);
    };
    window.addEventListener("schedule-updated", handleUpdate);
    return () => {
      window.removeEventListener("schedule-updated", handleUpdate);
    };
  }, []);

  useEffect(() => {
    let isCancelled = false;
    queueMicrotask(() => {
      if (!isCancelled) {
        setIsLoadingSchedule(true);
      }
    });

    const url = `/api/schedules/weekly?studentId=${encodeURIComponent(studentId)}&term=${encodeURIComponent(termId)}`;
    fetch(url, { cache: "no-store", credentials: "same-origin" })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (isCancelled) return;

        if (res.status === 404) {
          // Schedule does not exist yet (clean draft state)
          setExistingSlots([]);
          setScheduleStatus("draft");
          setIsLoadingSchedule(false);
          return;
        }
        if (!res.ok) {
          setExistingSlots([]);
          setScheduleStatus("draft");
          setIsLoadingSchedule(false);
          return;
        }
        const scheduleSlots = json?.data?.slots || [];
        setExistingSlots(scheduleSlots);
        setScheduleStatus(json?.data?.status || "draft");
        setIsLoadingSchedule(false);
      })
      .catch(() => {
        if (isCancelled) return;
        setExistingSlots([]);
        setIsLoadingSchedule(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [studentId, termId, reloadScheduleToken]);

  // Check if course is already assigned to this student
  const alreadyAssignedSlots = useMemo(() => {
    return existingSlots.filter((s) => s.courseCode === courseCode);
  }, [existingSlots, courseCode]);

  // Distinct component types in this course offering (e.g. lecture, tutorial, lab)
  const componentTypes = useMemo(() => {
    const types: SlotType[] = [];
    for (const slot of slots) {
      const normalized = slot.type.toLowerCase() as SlotType;
      if (!types.includes(normalized)) {
        types.push(normalized);
      }
    }
    return types;
  }, [slots]);

  const assignedComponentTypes = useMemo(() => {
    return new Set(alreadyAssignedSlots.map((s) => s.type.toLowerCase() as SlotType));
  }, [alreadyAssignedSlots]);

  const missingComponentTypes = useMemo(() => {
    return componentTypes.filter((t) => !assignedComponentTypes.has(t));
  }, [componentTypes, assignedComponentTypes]);

  // Map slots by type
  const slotsByType = useMemo(() => {
    const map: Record<string, CourseSlotCapacityDetail[]> = {};
    for (const type of componentTypes) {
      map[type] = slots.filter((s) => s.type.toLowerCase() === type);
    }
    return map;
  }, [slots, componentTypes]);

  // Helper to check timetable clash against existing student schedule
  const getExistingClash = useCallback(
    (candidate: CourseSlotCapacityDetail): ExistingSlot | null => {
      for (const existing of existingSlots) {
        if (
          existing.day === candidate.day &&
          isTimeOverlapping(
            candidate.startTime,
            candidate.endTime,
            existing.startTime,
            existing.endTime
          )
        ) {
          return existing;
        }
      }
      return null;
    },
    [existingSlots]
  );

  // Helper to check internal clash between newly selected slots
  const internalClash = useMemo(() => {
    const selectedList = Object.values(selectedSlotIds)
      .map((slotId) => slots.find((s) => s.slotId === slotId))
      .filter((s): s is CourseSlotCapacityDetail => Boolean(s));

    for (let i = 0; i < selectedList.length; i++) {
      for (let j = i + 1; j < selectedList.length; j++) {
        const a = selectedList[i];
        const b = selectedList[j];
        if (
          a.day === b.day &&
          isTimeOverlapping(a.startTime, a.endTime, b.startTime, b.endTime)
        ) {
          return `Internal clash: ${a.type} (${a.startTime}-${a.endTime}) overlaps with ${b.type} (${b.startTime}-${b.endTime}) on ${a.day}.`;
        }
      }
    }
    return null;
  }, [selectedSlotIds, slots]);

  // Check if all component types are selected
  const allTypesSelected =
    componentTypes.length > 0 && componentTypes.every((t) => Boolean(selectedSlotIds[t]));

  // Check if any selected slot has 0 remaining capacity
  const hasZeroCapacitySelected = useMemo(() => {
    for (const slotId of Object.values(selectedSlotIds)) {
      const slot = slots.find((s) => s.slotId === slotId);
      if (slot && slot.remainingCapacity <= 0) return true;
    }
    return false;
  }, [selectedSlotIds, slots]);

  // Check if any selected slot has a timetable clash with existing schedule
  const hasScheduleClashSelected = useMemo(() => {
    for (const slotId of Object.values(selectedSlotIds)) {
      const slot = slots.find((s) => s.slotId === slotId);
      if (slot && getExistingClash(slot)) return true;
    }
    return false;
  }, [selectedSlotIds, slots, getExistingClash]);

  const allMissingSelected = useMemo(() => {
    return (
      missingComponentTypes.length > 0 &&
      missingComponentTypes.every((t) => Boolean(selectedSlotIds[t]))
    );
  }, [missingComponentTypes, selectedSlotIds]);

  const hasZeroCapacitySelectedMissing = useMemo(() => {
    for (const t of missingComponentTypes) {
      const slotId = selectedSlotIds[t];
      if (!slotId) continue;
      const slot = slots.find((s) => s.slotId === slotId);
      if (slot && slot.remainingCapacity <= 0) return true;
    }
    return false;
  }, [missingComponentTypes, selectedSlotIds, slots]);

  const hasScheduleClashSelectedMissing = useMemo(() => {
    for (const t of missingComponentTypes) {
      const slotId = selectedSlotIds[t];
      if (!slotId) continue;
      const slot = slots.find((s) => s.slotId === slotId);
      if (slot && getExistingClash(slot)) return true;
    }
    return false;
  }, [missingComponentTypes, selectedSlotIds, slots, getExistingClash]);

  const canSubmit =
    allTypesSelected &&
    !hasZeroCapacitySelected &&
    !hasScheduleClashSelected &&
    !internalClash &&
    !isSubmitting &&
    !isLocked;

  const handleSelectSlot = (type: string, slotId: string) => {
    setSubmitError(null);
    setSubmitSuccess(null);
    setSelectedSlotIds((prev) => ({
      ...prev,
      [type]: slotId,
    }));
  };

  const handleAssignSlots = async () => {
    if (!canSubmit) return;

    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    const slotIds = componentTypes.map((t) => selectedSlotIds[t]).filter(Boolean);

    try {
      const res = await fetch("/api/schedules/advising/assign-slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId,
          termId,
          courseCode,
          slotIds,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to assign course slots.");
      }

      setSubmitSuccess(
        `Successfully assigned ${courseCode} slots to student ${studentId}.`
      );
      setSelectedSlotIds({});
      // Trigger reload of student schedule state
      setReloadScheduleToken((prev) => prev + 1);
      // Dispatch global event so WeeklySchedule updates immediately
      window.dispatchEvent(new Event("schedule-updated"));
      if (onAssigned) onAssigned();
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to assign course slots."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAssignMissingSlots = async () => {
    setIsSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    const slotIds = missingComponentTypes
      .map((t) => selectedSlotIds[t])
      .filter(Boolean);

    try {
      const res = await fetch("/api/schedules/advising/assign-slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId,
          termId,
          courseCode,
          slotIds,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to assign missing slots.");
      }

      setSubmitSuccess(
        `Successfully assigned missing ${missingComponentTypes.join(", ")} slot(s) for ${courseCode}.`
      );
      setSelectedSlotIds({});
      setReloadScheduleToken((prev) => prev + 1);
      window.dispatchEvent(new Event("schedule-updated"));
      if (onAssigned) onAssigned();
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to assign missing slots."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangeSlot = async (oldSlotId: string, newSlotId: string) => {
    setIsChangingSlot(true);
    setChangeSlotError(null);
    setChangeSlotSuccess(null);

    try {
      const res = await fetch("/api/schedules/advising/change-slot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId,
          termId,
          courseCode,
          oldSlotId,
          newSlotId,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to change assigned slot.");
      }

      setChangeSlotSuccess(
        `Successfully changed slot ${oldSlotId} to ${newSlotId}.`
      );
      setChangingSlotId(null);
      setSelectedReplacementSlotId(null);
      setReloadScheduleToken((prev) => prev + 1);
      window.dispatchEvent(new Event("schedule-updated"));
      if (onAssigned) onAssigned();
    } catch (err: unknown) {
      setChangeSlotError(
        err instanceof Error ? err.message : "Failed to change assigned slot."
      );
    } finally {
      setIsChangingSlot(false);
    }
  };

  const handleRemoveSlot = async (slotId: string) => {
    setIsRemovingSlot(true);
    setChangeSlotError(null);
    setChangeSlotSuccess(null);

    try {
      const res = await fetch("/api/schedules/advising/remove-slot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId,
          termId,
          courseCode,
          slotId,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to remove assigned slot.");
      }

      setChangeSlotSuccess(`Successfully removed slot ${slotId}.`);
      setRemovingSlotId(null);
      setReloadScheduleToken((prev) => prev + 1);
      window.dispatchEvent(new Event("schedule-updated"));
      if (onAssigned) onAssigned();
    } catch (err: unknown) {
      setChangeSlotError(
        err instanceof Error ? err.message : "Failed to remove assigned slot."
      );
    } finally {
      setIsRemovingSlot(false);
    }
  };

  // Requirement 80: Mark schedule as ready for student review
  const handleMarkReadyForReview = async () => {
    setIsMarkingReady(true);
    setMarkReadyError(null);
    setMarkReadySuccess(null);

    try {
      const res = await fetch("/api/schedules/advising/ready-for-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId,
          termId,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to mark schedule as ready for student review.");
      }

      setMarkReadySuccess("Schedule successfully marked as Ready for Student Review.");
      setScheduleStatus("readyForStudentReview");
      window.dispatchEvent(new Event("schedule-updated"));
      if (onAssigned) onAssigned();
    } catch (err: unknown) {
      setMarkReadyError(
        err instanceof Error ? err.message : "Failed to mark schedule as ready for student review."
      );
    } finally {
      setIsMarkingReady(false);
    }
  };

  // Requirement 81: Process and finalize schedule
  const handleProcessSchedule = async () => {
    setIsProcessing(true);
    setProcessError(null);
    setProcessSuccess(null);

    try {
      const res = await fetch("/api/schedules/advising/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId,
          termId,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to process schedule.");
      }

      setProcessSuccess("Schedule successfully processed and finalized.");
      setScheduleStatus("processed");
      window.dispatchEvent(new Event("schedule-updated"));
      if (onAssigned) onAssigned();
    } catch (err: unknown) {
      setProcessError(
        err instanceof Error ? err.message : "Failed to process schedule."
      );
    } finally {
      setIsProcessing(false);
    }
  };

  // Requirement 82: Reopen schedule with reason
  const handleReopenSchedule = async () => {
    if (!reopenReason.trim()) {
      setReopenError("A reason for reopening the schedule is required.");
      return;
    }

    setIsReopening(true);
    setReopenError(null);
    setReopenSuccess(null);

    try {
      const res = await fetch("/api/schedules/advising/reopen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          studentId,
          termId,
          reason: reopenReason.trim(),
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Failed to reopen schedule.");
      }

      setReopenSuccess("Schedule successfully reopened and returned to draft status.");
      setScheduleStatus("reopened");
      setIsReopenPromptOpen(false);
      setReopenReason("");
      window.dispatchEvent(new Event("schedule-updated"));
      if (onAssigned) onAssigned();
    } catch (err: unknown) {
      setReopenError(
        err instanceof Error ? err.message : "Failed to reopen schedule."
      );
    } finally {
      setIsReopening(false);
    }
  };

  const renderReadinessPanel = () => {
    if (existingSlots.length === 0) return null;
    const isReadyOrProcessed = scheduleStatus === "readyForStudentReview" || scheduleStatus === "processed";

    return (
      <div className="space-y-3 rounded-md border border-hairline bg-surface p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-caption font-semibold text-muted uppercase tracking-wider">
                Schedule Status
              </span>
              <StatusBadge
                tone={scheduleStatus === "processed" ? "success" : "info"}
                size="sm"
                dot
              >
                {scheduleStatus === "readyForStudentReview"
                  ? "Ready for student review"
                  : scheduleStatus === "processed"
                  ? "Processed"
                  : scheduleStatus === "reopened"
                  ? "Reopened"
                  : "Draft"}
              </StatusBadge>
            </div>
            <p className="text-xs text-muted">
              {scheduleStatus === "readyForStudentReview"
                ? "This completed schedule is accessible to the advising student in read-only mode."
                : scheduleStatus === "processed"
                ? "This schedule has been processed and finalized."
                : "When all required course components are assigned without timetable clashes, mark the schedule ready for student review."}
            </p>
          </div>

          {!isReadyOrProcessed && (
            <button
              type="button"
              disabled={isMarkingReady}
              onClick={handleMarkReadyForReview}
              className={cx(
                "inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition-colors min-h-[44px]",
                !isMarkingReady
                  ? "bg-primary text-on-primary hover:bg-primary-active cursor-pointer"
                  : "bg-surface-strong text-muted cursor-not-allowed opacity-60"
              )}
            >
              {isMarkingReady ? "Marking ready…" : "Mark ready for student review"}
            </button>
          )}

          {scheduleStatus === "readyForStudentReview" && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={handleProcessSchedule}
              className={cx(
                "inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-medium transition-colors min-h-[44px]",
                !isProcessing
                  ? "bg-primary text-on-primary hover:bg-primary-active cursor-pointer"
                  : "bg-surface-strong text-muted cursor-not-allowed opacity-60"
              )}
            >
              {isProcessing ? "Processing…" : "Process schedule"}
            </button>
          )}

          {scheduleStatus === "processed" && !isReopenPromptOpen && (
            <button
              type="button"
              disabled={isReopening}
              onClick={() => {
                setIsReopenPromptOpen(true);
                setReopenError(null);
              }}
              className="inline-flex items-center justify-center rounded-lg border border-hairline bg-surface-soft px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-surface-muted min-h-[44px] cursor-pointer"
            >
              Reopen schedule
            </button>
          )}
        </div>

        {/* Reopen Reason Prompt */}
        {isReopenPromptOpen && (
          <div className="rounded-lg border border-hairline bg-surface-soft p-3.5 space-y-3">
            <div className="space-y-1">
              <h5 className="text-sm font-medium text-ink">Reopen processed schedule</h5>
              <p className="text-xs text-muted">
                Returns the schedule to draft status and hides it from the student until it is completed and validated again.
              </p>
            </div>
            <div>
              <label htmlFor="form-reopen-reason-input" className="block text-caption font-semibold text-muted uppercase tracking-wider mb-1">
                Reason for reopening <span className="text-signature-coral">*</span>
              </label>
              <input
                id="form-reopen-reason-input"
                type="text"
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="e.g. Schedule adjustments approved by coordinator"
                className="w-full rounded-md border border-hairline bg-surface px-3 py-1.5 text-sm text-ink placeholder:text-muted focus:border-primary focus:outline-none min-h-[40px]"
              />
            </div>
            {reopenError && <Alert tone="error">{reopenError}</Alert>}
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsReopenPromptOpen(false);
                  setReopenError(null);
                }}
                disabled={isReopening}
                className="rounded-lg border border-hairline px-3 py-1.5 text-sm font-medium text-ink hover:bg-surface-muted min-h-[36px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!reopenReason.trim() || isReopening}
                onClick={handleReopenSchedule}
                className={cx(
                  "inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-sm font-medium transition-colors min-h-[36px]",
                  reopenReason.trim() && !isReopening
                    ? "bg-signature-coral text-on-primary hover:bg-signature-coral/90 cursor-pointer"
                    : "bg-surface-strong text-muted cursor-not-allowed opacity-60"
                )}
              >
                {isReopening ? "Reopening…" : "Confirm reopen"}
              </button>
            </div>
          </div>
        )}

        {markReadyError && (
          <Alert tone="error">
            {markReadyError}
          </Alert>
        )}
        {markReadySuccess && (
          <Alert tone="success">
            {markReadySuccess}
          </Alert>
        )}
        {processError && (
          <Alert tone="error">
            {processError}
          </Alert>
        )}
        {processSuccess && (
          <Alert tone="success">
            {processSuccess}
          </Alert>
        )}
        {reopenSuccess && (
          <Alert tone="success">
            {reopenSuccess}
          </Alert>
        )}
      </div>
    );
  };

  if (isLoadingSchedule) {
    return (
      <div className="rounded-md border border-hairline bg-surface-soft p-4 text-sm text-muted">
        Checking student schedule for existing course assignments…
      </div>
    );
  }

  // If already assigned
  if (alreadyAssignedSlots.length > 0) {
    const activeOldSlot = alreadyAssignedSlots.find((s) => s.slotId === changingSlotId);
    const availableAlternatives = activeOldSlot
      ? slots.filter(
          (s) =>
            s.type.toLowerCase() === activeOldSlot.type.toLowerCase() &&
            s.slotId !== activeOldSlot.slotId
        )
      : [];

    return (
      <div className="rounded-md border border-hairline bg-surface-soft p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone={missingComponentTypes.length === 0 ? "success" : "neutral"} dot>
              {missingComponentTypes.length === 0 ? "Fully assigned" : `Partially assigned · Missing ${missingComponentTypes.join(", ")}`}
            </StatusBadge>
            <h4 className="text-title-sm font-medium text-ink">
              {courseCode}
              {courseTitle ? ` · ${courseTitle}` : ""} is scheduled for this student
            </h4>
          </div>

          {isLocked ? (
            <Alert tone="info" title="Schedule locked">
              {scheduleStatus === "processed"
                ? "This schedule is finalized and processed. Click Reopen schedule below if you need to make changes to course slots."
                : "This schedule is currently Ready for Student Review (read-only). Click Process schedule below to finalize, or Reopen to make changes."}
            </Alert>
          ) : missingComponentTypes.length > 0 ? (
            <Alert tone="info" title="Missing required slots">
              {courseCode} is missing its required {missingComponentTypes.join(", ")} slot.
              You must assign the missing slot(s) below before this schedule can be marked ready for student review.
            </Alert>
          ) : (
            <p className="text-sm text-body">
              This student has all required slots assigned for this course. You can change any slot to an available alternative without clashes or remove slots if needed:
            </p>
          )}

          {changeSlotSuccess ? (
            <Alert tone="success" title="Slot Changed">
              {changeSlotSuccess}
            </Alert>
          ) : null}

          {changeSlotError ? (
            <Alert tone="error" title="Cannot Change Slot">
              {changeSlotError}
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {alreadyAssignedSlots.map((slot) => {
              const isSelectedForChange = changingSlotId === slot.slotId;
              const isPendingRemoval = removingSlotId === slot.slotId;
              return (
                <div
                  key={slot.slotId}
                  className={cx(
                    "rounded-md border p-3 text-sm transition-colors",
                    isSelectedForChange
                      ? "border-primary bg-surface-strong shadow-xs"
                      : isPendingRemoval
                      ? "border-signature-coral/40 bg-signature-peach/5"
                      : "border-hairline bg-canvas"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <SlotTypeBadge type={slot.type.toLowerCase() as SlotType} />
                      <span className="font-medium text-ink">{slot.slotId}</span>
                    </div>
                  </div>
                  <div className="mt-2 text-muted">
                    {slot.day} · {slot.startTime}–{slot.endTime}
                  </div>
                  <div className="text-muted">
                    Room: <span className="font-medium text-ink">{slot.room}</span>
                  </div>

                  {!isLocked ? (
                    <div className="mt-3 pt-2 border-t border-hairline flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isSelectedForChange) {
                            setChangingSlotId(null);
                            setSelectedReplacementSlotId(null);
                          } else {
                            setChangingSlotId(slot.slotId);
                            setRemovingSlotId(null);
                            setSelectedReplacementSlotId(null);
                            setChangeSlotError(null);
                            setChangeSlotSuccess(null);
                          }
                        }}
                        className={cx(
                          "flex-1 inline-flex items-center justify-center rounded px-2.5 py-1.5 text-xs font-medium transition-colors min-h-[36px]",
                          isSelectedForChange
                            ? "bg-surface-strong border border-hairline text-muted hover:text-ink cursor-pointer"
                            : "bg-surface border border-hairline text-ink hover:bg-surface-strong cursor-pointer"
                        )}
                      >
                        {isSelectedForChange ? "Cancel" : `Change ${slot.type.toLowerCase()}`}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isPendingRemoval) {
                            setRemovingSlotId(null);
                          } else {
                            setRemovingSlotId(slot.slotId);
                            setChangingSlotId(null);
                            setSelectedReplacementSlotId(null);
                            setChangeSlotError(null);
                            setChangeSlotSuccess(null);
                          }
                        }}
                        className={cx(
                          "inline-flex items-center justify-center rounded px-2.5 py-1.5 text-xs font-medium transition-colors min-h-[36px]",
                          isPendingRemoval
                            ? "bg-signature-peach/30 text-signature-coral border border-signature-coral cursor-pointer"
                            : "text-muted hover:text-signature-coral border border-hairline bg-surface hover:bg-surface-strong cursor-pointer"
                        )}
                      >
                        {isPendingRemoval ? "Cancel" : "Remove"}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 pt-2 border-t border-hairline flex items-center justify-between text-xs text-muted">
                      <span>Assigned & locked</span>
                      <span className="font-medium text-ink capitalize">{scheduleStatus === "readyForStudentReview" ? "In review" : "Finalized"}</span>
                    </div>
                  )}

                  {isPendingRemoval ? (
                    <div className="mt-2 rounded border border-signature-coral/30 bg-signature-peach/10 p-2.5 text-xs space-y-2">
                      <p className="text-ink">
                        Remove this {slot.type.toLowerCase()} slot? The seat will be released immediately.
                      </p>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={isRemovingSlot}
                          onClick={() => setRemovingSlotId(null)}
                          className="px-2 py-1 text-muted hover:text-ink cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isRemovingSlot}
                          onClick={() => handleRemoveSlot(slot.slotId)}
                          className="rounded bg-signature-coral px-3 py-1 text-white hover:opacity-90 font-medium cursor-pointer min-h-[32px]"
                        >
                          {isRemovingSlot ? "Removing…" : "Confirm removal"}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Missing slot selection workspace when partially assigned and not locked */}
          {missingComponentTypes.length > 0 && !isLocked ? (
            <div className="rounded-md border border-hairline bg-canvas p-4 space-y-4">
              <div className="flex flex-col gap-1 border-b border-hairline pb-3">
                <h5 className="text-sm font-medium text-ink">
                  Assign missing {missingComponentTypes.join(", ")} slot(s) for {courseCode}
                </h5>
                <p className="text-xs text-muted">
                  Select available slots for the missing component(s) to complete this course without timetable clashes.
                </p>
              </div>

              {submitSuccess ? (
                <Alert tone="success" title="Slot Assigned">
                  {submitSuccess}
                </Alert>
              ) : null}

              {submitError ? (
                <Alert tone="error" title="Assignment Error">
                  {submitError}
                </Alert>
              ) : null}

              <div className="space-y-4">
                {missingComponentTypes.map((type) => {
                  const typeSlots = slotsByType[type] || [];
                  return (
                    <div key={type} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <SlotTypeBadge type={type} />
                        <span className="text-xs font-medium text-ink uppercase tracking-wider">
                          Select {type}
                        </span>
                      </div>

                      <div
                        role="radiogroup"
                        aria-label={`Select missing ${type} slot`}
                        className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3"
                      >
                        {typeSlots.map((slot) => {
                          const isSelected = selectedSlotIds[type] === slot.slotId;
                          const isFull = slot.remainingCapacity <= 0;
                          const clash = getExistingClash(slot);
                          const isClashing = Boolean(clash);
                          const isDisabled = isFull || isClashing || isSubmitting || isLocked;

                          return (
                            <button
                              key={slot.slotId}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              disabled={isDisabled}
                              onClick={() => handleSelectSlot(type, slot.slotId)}
                              className={cx(
                                "relative flex flex-col justify-between rounded-md border p-3.5 text-left transition-all min-h-[44px]",
                                isSelected
                                  ? "border-primary bg-primary-soft/10 ring-1 ring-primary"
                                  : "border-hairline bg-surface hover:border-hairline-strong",
                                isDisabled
                                  ? "opacity-60 cursor-not-allowed bg-surface-soft"
                                  : "cursor-pointer"
                              )}
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-medium text-ink text-sm">
                                    {slot.groupNumber ? `Group ${slot.groupNumber}` : slot.slotId}
                                  </span>
                                  <StatusBadge
                                    tone={isFull ? "neutral" : isClashing ? "neutral" : "success"}
                                  >
                                    {isFull ? "Full (0 seats)" : `${slot.remainingCapacity} seats left`}
                                  </StatusBadge>
                                </div>
                                <div className="mt-2 text-xs text-muted">
                                  {slot.day} · {slot.startTime}–{slot.endTime}
                                </div>
                                <div className="text-xs text-muted">
                                  Room: <span className="font-medium text-ink">{slot.room}</span>
                                </div>

                                {isClashing && clash ? (
                                  <div className="mt-2 rounded bg-signature-peach/20 px-2 py-1 text-xs text-signature-coral">
                                    Clashes with {clash.courseCode} ({clash.day} {clash.startTime}–{clash.endTime})
                                  </div>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-end pt-2 border-t border-hairline">
                <button
                  type="button"
                  disabled={
                    !allMissingSelected ||
                    hasZeroCapacitySelectedMissing ||
                    hasScheduleClashSelectedMissing ||
                    isSubmitting
                  }
                  onClick={handleAssignMissingSlots}
                  className={cx(
                    "inline-flex items-center justify-center rounded-lg px-5 py-2 text-sm font-medium transition-colors min-h-[44px]",
                    allMissingSelected &&
                      !hasZeroCapacitySelectedMissing &&
                      !hasScheduleClashSelectedMissing &&
                      !isSubmitting
                      ? "bg-primary text-on-primary hover:bg-primary-active cursor-pointer"
                      : "bg-surface-strong text-muted cursor-not-allowed opacity-60"
                  )}
                >
                  {isSubmitting
                    ? "Assigning missing slots…"
                    : `Assign missing ${missingComponentTypes.join(" & ")} slot`}
                </button>
              </div>
            </div>
          ) : null}

          {/* Changing slot selection workspace */}
          {activeOldSlot ? (
            <div className="mt-2 rounded-md border border-hairline bg-canvas p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-hairline pb-3">
                <div>
                  <h5 className="text-sm font-medium text-ink">
                    Select a replacement {activeOldSlot.type.toLowerCase()} slot
                  </h5>
                  <p className="text-xs text-muted">
                    Currently assigned: <span className="font-medium text-ink">{activeOldSlot.slotId}</span> ({activeOldSlot.day} {activeOldSlot.startTime}–{activeOldSlot.endTime})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setChangingSlotId(null);
                    setSelectedReplacementSlotId(null);
                  }}
                  className="text-xs text-muted hover:text-ink cursor-pointer"
                >
                  Close
                </button>
              </div>

              {availableAlternatives.length === 0 ? (
                <p className="text-sm text-muted py-2">
                  No alternative {activeOldSlot.type.toLowerCase()} slots are available in this course offering.
                </p>
              ) : (
                <div
                  role="radiogroup"
                  aria-label={`Select replacement ${activeOldSlot.type.toLowerCase()} slot`}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3"
                >
                  {availableAlternatives.map((altSlot) => {
                    const isSelected = selectedReplacementSlotId === altSlot.slotId;
                    const isFull = altSlot.remainingCapacity <= 0;
                    // Check clash against student's existing schedule, excluding the old slot being replaced
                    const clash = existingSlots.find(
                      (s) =>
                        s.slotId !== activeOldSlot.slotId &&
                        s.day === altSlot.day &&
                        isTimeOverlapping(altSlot.startTime, altSlot.endTime, s.startTime, s.endTime)
                    );
                    const isClashing = Boolean(clash);
                    const isDisabled = isFull || isClashing || isChangingSlot;

                    return (
                      <button
                        key={altSlot.slotId}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={isDisabled}
                        onClick={() => setSelectedReplacementSlotId(altSlot.slotId)}
                        className={cx(
                          "relative flex flex-col justify-between rounded-md border p-3.5 text-left transition-all min-h-[44px]",
                          isSelected
                            ? "border-primary bg-primary-soft/10 ring-1 ring-primary"
                            : "border-hairline bg-surface hover:border-hairline-strong",
                          isDisabled ? "opacity-60 cursor-not-allowed bg-surface-soft" : "cursor-pointer"
                        )}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-ink text-sm">
                              {altSlot.groupNumber ? `Group ${altSlot.groupNumber}` : altSlot.slotId}
                            </span>
                            <StatusBadge
                              tone={isFull ? "neutral" : isClashing ? "neutral" : "success"}
                            >
                              {isFull ? "Full (0 seats)" : `${altSlot.remainingCapacity} seats left`}
                            </StatusBadge>
                          </div>
                          <div className="mt-2 text-xs text-muted">
                            {altSlot.day} · {altSlot.startTime}–{altSlot.endTime}
                          </div>
                          <div className="text-xs text-muted">
                            Room: <span className="font-medium text-ink">{altSlot.room}</span>
                          </div>

                          {isClashing && clash ? (
                            <div className="mt-2 rounded bg-signature-peach/20 px-2 py-1 text-xs text-signature-coral">
                              Clashes with {clash.courseCode} ({clash.day} {clash.startTime}–{clash.endTime})
                            </div>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {availableAlternatives.length > 0 ? (
                <div className="flex items-center justify-end gap-3 pt-2 border-t border-hairline">
                  <button
                    type="button"
                    onClick={() => {
                      setChangingSlotId(null);
                      setSelectedReplacementSlotId(null);
                    }}
                    className="rounded-lg px-4 py-2 text-sm text-muted hover:text-ink min-h-[44px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!selectedReplacementSlotId || isChangingSlot}
                    onClick={() => {
                      if (activeOldSlot && selectedReplacementSlotId) {
                        handleChangeSlot(activeOldSlot.slotId, selectedReplacementSlotId);
                      }
                    }}
                    className={cx(
                      "inline-flex items-center justify-center rounded-lg px-5 py-2 text-sm font-medium transition-colors min-h-[44px]",
                      selectedReplacementSlotId && !isChangingSlot
                        ? "bg-primary text-on-primary hover:bg-primary-active cursor-pointer"
                        : "bg-surface-strong text-muted cursor-not-allowed opacity-60"
                    )}
                  >
                    {isChangingSlot ? "Updating slot atomically…" : "Confirm slot change"}
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}

          {renderReadinessPanel()}

          <p className="text-caption text-muted">
            Slot changes atomically swap seats in real time and ensure no overlapping timetable clashes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      aria-labelledby={`${formId}-heading`}
      className="space-y-6 rounded-md border border-hairline bg-surface-soft p-6"
    >
      <div className="flex flex-col gap-1 border-b border-hairline pb-4">
        <div className="flex items-center gap-2">
          <StatusBadge tone="neutral">Slot Assignment</StatusBadge>
          <h4 id={`${formId}-heading`} className="text-title-sm font-normal text-ink">
            Assign {courseCode}
            {courseTitle ? ` · ${courseTitle}` : ""} slots to student {studentId}
          </h4>
        </div>
        <p className="text-sm text-body">
          Select one available slot for each required component type. Seat capacity will be reserved atomically.
        </p>
      </div>

      {isLocked && (
        <Alert tone="info" title="Schedule locked">
          {scheduleStatus === "processed"
            ? "This schedule is finalized and processed. Reopen the schedule below before assigning additional courses."
            : "This schedule is currently in Ready for Student Review mode. Reopen the schedule below if you need to add more courses."}
        </Alert>
      )}

      {submitSuccess ? (
        <Alert tone="success" title="Slots Assigned">
          {submitSuccess}
        </Alert>
      ) : null}

      {submitError ? (
        <Alert tone="error" title="Unable to assign slots">
          {submitError}
        </Alert>
      ) : null}

      {internalClash ? (
        <Alert tone="error" title="Timetable clash between selected slots">
          {internalClash}
        </Alert>
      ) : null}

      {/* Component Type Pickers */}
      <div className="space-y-6">
        {componentTypes.map((type, typeIndex) => {
          const typeSlots = slotsByType[type] || [];
          const selectedSlotId = selectedSlotIds[type];

          return (
            <div key={type} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-medium text-on-primary">
                  {typeIndex + 1}
                </span>
                <span className="text-sm font-medium capitalize text-ink">
                  Select {type} slot
                </span>
                <span className="text-caption text-muted">
                  ({typeSlots.length} available)
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label={`Select ${type} slot`}
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
              >
                {typeSlots.map((slot) => {
                  const isSelected = selectedSlotId === slot.slotId;
                  const isFull = slot.remainingCapacity <= 0;
                  const existingClash = getExistingClash(slot);
                  const isClashing = Boolean(existingClash);
                  const isDisabled = isFull || isClashing;

                  return (
                    <button
                      type="button"
                      key={slot.slotId}
                      role="radio"
                      aria-checked={isSelected}
                      disabled={isDisabled}
                      onClick={() => handleSelectSlot(type, slot.slotId)}
                      className={cx(
                        "flex flex-col justify-between rounded-md border p-3.5 text-left transition-all min-h-[44px]",
                        isSelected
                          ? "border-primary bg-canvas shadow-xs ring-1 ring-primary"
                          : isDisabled
                          ? "border-hairline bg-surface-strong/50 opacity-60 cursor-not-allowed"
                          : "border-hairline bg-canvas hover:border-border-strong cursor-pointer"
                      )}
                    >
                      <div className="w-full">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={cx(
                                "flex h-4 w-4 items-center justify-center rounded-full border",
                                isSelected
                                  ? "border-primary bg-primary text-on-primary"
                                  : "border-hairline bg-canvas"
                              )}
                            >
                              {isSelected ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                              ) : null}
                            </span>
                            <span className="text-sm font-medium text-ink">
                              Group {slot.groupNumber}
                            </span>
                          </div>

                          <StatusBadge
                            tone={isFull ? "neutral" : isClashing ? "neutral" : "success"}
                          >
                            {isFull
                              ? "Full (0 seats)"
                              : `${slot.remainingCapacity} seats left`}
                          </StatusBadge>
                        </div>

                        <div className="mt-2.5 space-y-1 text-sm text-body">
                          <div>
                            <span className="font-normal text-ink">{slot.day}</span>
                            <span className="mx-1 text-muted" aria-hidden="true">·</span>
                            <span className="text-muted">{slot.startTime} – {slot.endTime}</span>
                          </div>
                          <div className="text-muted">
                            Room: <span className="font-medium text-ink">{slot.room}</span>
                          </div>
                        </div>

                        {isClashing && existingClash ? (
                          <div className="mt-2 rounded bg-signature-peach/20 px-2 py-1 text-xs text-signature-coral">
                            Clashes with {existingClash.courseCode} ({existingClash.day} {existingClash.startTime}–{existingClash.endTime})
                          </div>
                        ) : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {renderReadinessPanel()}

      {/* Summary and Action */}
      <div className="flex flex-col gap-4 border-t border-hairline pt-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-body">
          {allTypesSelected ? (
            <span className="text-success font-medium">
              All required components selected ({componentTypes.length} slots)
            </span>
          ) : (
            <span className="text-muted">
              Select one slot for each component to proceed.
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!canSubmit}
          onClick={handleAssignSlots}
          className={cx(
            "inline-flex items-center justify-center rounded-lg px-6 py-2.5 text-base font-medium transition-colors min-h-[44px]",
            canSubmit
              ? "bg-primary text-on-primary hover:bg-primary-active cursor-pointer"
              : "bg-surface-strong text-muted cursor-not-allowed opacity-60"
          )}
        >
          {isSubmitting ? "Assigning slots atomically…" : "Assign slots to student"}
        </button>
      </div>
    </div>
  );
}
