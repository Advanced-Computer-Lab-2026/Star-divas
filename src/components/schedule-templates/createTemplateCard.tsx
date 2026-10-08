"use client";

import React, { useEffect, useState } from "react";
import { cx } from "@/utils/classNames";
import { FACULTIES, MAJORS, type Major, type TimetableDay } from "@/constants";
import type { IScheduleSlot, ScheduleTemplateDetail } from "@/types/scheduleTemplate.types";
import type { CourseOfferingSummary } from "@/types/courseOffering.types";
import { isTimeOverlapping } from "@/utils/slot.utils";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import { TextField } from "@/components/ui/textField";
import DropDown from "@/components/ui/dropDown";
import Alert from "@/components/ui/alert";
import StatusBadge from "@/components/ui/statusBadge";
import SlotTypeBadge from "@/components/shared/slotTypeBadge";
import SectionHeading from "@/components/shared/sectionHeading";

interface TermOption {
  id: string;
  label: string;
  academicYear: string;
  season: string;
}

export interface CreateTemplateCardProps {
  mode?: "create" | "edit";
  templateId?: string;
  title?: string;
  submitButtonLabel?: string;
  initialData?: {
    term?: string;
    major?: Major;
    semester?: number;
    studyGroup?: number | string;
    isPublished?: boolean;
    slots?: IScheduleSlot[];
  };
  onTemplateCreated?: (template: ScheduleTemplateDetail) => void;
  onTemplateUpdated?: (template: ScheduleTemplateDetail) => void;
  onCancel?: () => void;
  selectedTermId?: string;
  onTermChange?: (termId: string) => void;
}

function findTimetableClash(slots: IScheduleSlot[]) {
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (a.day === b.day && isTimeOverlapping(a.startTime, a.endTime, b.startTime, b.endTime)) {
        return {
          slotA: a,
          slotB: b,
          message: `Clash on ${a.day}: "${a.courseCode} ${a.type}" (${a.startTime}–${a.endTime}) overlaps with "${b.courseCode} ${b.type}" (${b.startTime}–${b.endTime}).`,
        };
      }
    }
  }
  return null;
}

export default function CreateTemplateCard({
  mode = "create",
  templateId,
  title,
  submitButtonLabel,
  initialData,
  onTemplateCreated,
  onTemplateUpdated,
  onCancel,
  selectedTermId = "",
  onTermChange,
}: CreateTemplateCardProps) {
  const effectiveTermId = initialData?.term || selectedTermId;

  // Form State
  const [terms, setTerms] = useState<TermOption[]>([]);
  const [major, setMajor] = useState<Major>(initialData?.major ?? "CS");
  const [semester, setSemester] = useState<number>(initialData?.semester ?? 1);
  const [studyGroup, setStudyGroup] = useState<string>(
    initialData?.studyGroup !== undefined ? String(initialData.studyGroup) : "1"
  );
  const [isPublished, setIsPublished] = useState<boolean>(initialData?.isPublished ?? false);
  const [selectedSlots, setSelectedSlots] = useState<IScheduleSlot[]>(initialData?.slots ?? []);

  // Published Course Offerings
  const [offerings, setOfferings] = useState<CourseOfferingSummary[]>([]);
  const [isLoadingOfferings, setIsLoadingOfferings] = useState<boolean>(false);
  const [offeringsError, setOfferingsError] = useState<string | null>(null);

  // Submission State
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const resetForm = () => {
    setMajor("CS");
    setSemester(1);
    setStudyGroup("1");
    setIsPublished(false);
    setSelectedSlots([]);
    setFormError(null);
    setSuccessMessage(null);
  };

  // Fetch available academic terms
  useEffect(() => {
    let isCancelled = false;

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

    fetch("/api/schedule-templates?meta=terms", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!isCancelled) {
          if (json?.success && Array.isArray(json.data) && json.data.length > 0) {
            const mapped: TermOption[] = json.data.map((t: {
              _id?: string;
              id?: string;
              academicYear: string;
              season: string;
              label?: string;
            }) => ({
              id: t._id || t.id || "",
              label: t.label || `${t.season} ${t.academicYear}`,
              academicYear: t.academicYear,
              season: t.season,
            }));
            setTerms(mapped);
            if (!selectedTermId && mapped.length > 0) {
              onTermChange?.(mapped[0].id);
            }
          } else {
            setTerms(DEFAULT_TERMS);
            if (!selectedTermId) {
              onTermChange?.(DEFAULT_TERMS[0].id);
            }
          }
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setTerms(DEFAULT_TERMS);
          if (!selectedTermId) {
            onTermChange?.(DEFAULT_TERMS[0].id);
          }
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [selectedTermId, onTermChange]);

  // Fetch published course offerings when term changes
  useEffect(() => {
    if (!effectiveTermId) return;

    let isCancelled = false;

    fetch(`/api/course-offerings?term=${encodeURIComponent(effectiveTermId)}&isPublished=true`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!isCancelled) {
          if (json?.success && Array.isArray(json.data)) {
            setOfferings(json.data);
          } else {
            setOfferings([]);
          }
          setIsLoadingOfferings(false);
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setOfferingsError("Could not load published course offerings for this term.");
          setOfferings([]);
          setIsLoadingOfferings(false);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [effectiveTermId]);

  const activeTerm = terms.find((t) => t.id === effectiveTermId);

  // Live clash detection within selected slots
  const detectedClash = findTimetableClash(selectedSlots);

  // Handle slot toggle
  const handleToggleSlot = (offeringCourseCode: string, slot: {
    slotId: string;
    type: "lecture" | "tutorial" | "lab";
    day: TimetableDay;
    startTime: string;
    endTime: string;
    room: string;
  }) => {
    setFormError(null);
    setSuccessMessage(null);
    const existingIndex = selectedSlots.findIndex((s) => s.slotId === slot.slotId);

    if (existingIndex >= 0) {
      // Remove slot
      setSelectedSlots(selectedSlots.filter((_, idx) => idx !== existingIndex));
    } else {
      // Add slot
      const newSlot: IScheduleSlot = {
        courseCode: offeringCourseCode,
        slotId: slot.slotId,
        type: slot.type,
        day: slot.day,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room,
      };
      setSelectedSlots([...selectedSlots, newSlot]);
    }
  };

  const handleRemoveSlot = (slotId: string) => {
    setSelectedSlots(selectedSlots.filter((s) => s.slotId !== slotId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMessage(null);

    if (!effectiveTermId) {
      setFormError("Please select an academic term.");
      return;
    }

    const groupNum = parseInt(studyGroup, 10);
    if (isNaN(groupNum) || groupNum < 1) {
      setFormError("Study group must be a positive number (at least 1).");
      return;
    }

    if (selectedSlots.length === 0) {
      setFormError("A standard schedule template must have at least one slot.");
      return;
    }

    if (detectedClash) {
      setFormError(`Cannot save template with timetable clashes: ${detectedClash.message}`);
      return;
    }

    setIsSubmitting(true);
    try {
      const url =
        mode === "edit" && templateId
          ? `/api/schedule-templates/${templateId}`
          : "/api/schedule-templates";
      const method = mode === "edit" ? "PATCH" : "POST";
      const payload =
        mode === "edit"
          ? {
              major,
              semester,
              studyGroup: groupNum,
              isPublished,
              slots: selectedSlots,
            }
          : {
              term: effectiveTermId,
              faculty: FACULTIES[0],
              major,
              semester,
              studyGroup: groupNum,
              isPublished,
              slots: selectedSlots,
            };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        setFormError(
          json.error ||
            (mode === "edit"
              ? "Failed to update schedule template."
              : "Failed to create schedule template.")
        );
      } else {
        resetForm();
        if (mode === "edit") {
          if (onTemplateUpdated && json.data) {
            onTemplateUpdated(json.data);
          }
        } else {
          if (onTemplateCreated && json.data) {
            onTemplateCreated(json.data);
          }
        }
        onCancel?.();
      }
    } catch {
      setFormError(
        mode === "edit"
          ? "Network error. Could not update schedule template."
          : "Network error. Could not create schedule template."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-md border border-hairline bg-canvas p-6 space-y-6"
    >
      <SectionHeading
        title={
          title ??
          (mode === "edit"
            ? "Edit Standard Schedule Template"
            : "Create Standard Schedule Template")
        }
        description={
          mode === "edit"
            ? "Update cohort parameters and timetable slots for this standard schedule template."
            : "Configure cohort parameters and select published slots to build a weekly timetable."
        }
      />

      {formError ? <Alert tone="error">{formError}</Alert> : null}
      {successMessage ? <Alert tone="success">{successMessage}</Alert> : null}
      {detectedClash ? <Alert tone="error">{detectedClash.message}</Alert> : null}

      {/* Cohort Parameters Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Academic Term */}
        <div>
          <label className="block text-sm font-medium text-ink mb-1">Academic Term</label>
          <DropDown
            value={effectiveTermId}
            disabled={mode === "edit"}
            helperText={mode === "edit" ? "Term is fixed for existing templates." : undefined}
            options={terms.map((t) => ({ label: t.label, value: t.id }))}
            onChange={(e) => {
              onTermChange?.(e.target.value);
            }}
            placeholder="Select academic term"
          />
          {activeTerm ? (
            <p className="mt-1 text-sm text-muted">
              {activeTerm.season} &middot; {activeTerm.academicYear}
            </p>
          ) : null}
        </div>

        {/* Major */}
        <div>
          <label className="block text-sm font-medium text-ink mb-1">Major</label>
          <DropDown
            value={major}
            options={MAJORS.map((m) => ({ label: m, value: m }))}
            onChange={(e) => setMajor(e.target.value as Major)}
          />
        </div>

        {/* Semester */}
        <div>
          <label className="block text-sm font-medium text-ink mb-1">Semester</label>
          <DropDown
            value={semester.toString()}
            options={Array.from({ length: 10 }, (_, i) => ({
              label: `Semester ${i + 1}`,
              value: (i + 1).toString(),
            }))}
            onChange={(e) => setSemester(parseInt(e.target.value, 10))}
          />
        </div>

        {/* Study Group Number */}
        <div>
          <TextField
            label="Study Group"
            type="number"
            min={1}
            value={studyGroup}
            onChange={(e) => setStudyGroup(e.target.value)}
            helperText="e.g. 1, 2, 3"
          />
        </div>
      </div>

      {/* Publication Toggle */}
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <SecondaryButton
          size="sm"
          role="switch"
          aria-checked={isPublished}
          onClick={() => setIsPublished((prev) => !prev)}
          className={cx("self-start", isPublished && "border-success-border text-success")}
        >
          <span
            className={cx("h-2 w-2 rounded-full", isPublished ? "bg-success" : "bg-muted")}
            aria-hidden="true"
          />
          {isPublished ? "Published template" : "Draft (unpublished)"}
        </SecondaryButton>
        <span className="text-sm text-muted">
          Normal student schedules can be generated from published templates.
        </span>
      </div>

      {/* Selected Slots Summary */}
      <div className="border-t border-hairline pt-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-medium text-ink">
            Template Slots ({selectedSlots.length})
          </h3>
          {selectedSlots.length > 0 ? (
            <SecondaryButton
              size="sm"
              onClick={() => setSelectedSlots([])}
            >
              Clear all slots
            </SecondaryButton>
          ) : null}
        </div>

        {selectedSlots.length === 0 ? (
          <p className="text-sm text-muted">
            No slots selected yet. Browse the published course offerings below and select lecture,
            tutorial, or lab slots to include in this group&apos;s schedule.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-hairline">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-soft text-muted border-b border-hairline">
                <tr>
                  <th className="px-4 py-3 font-medium">Course</th>
                  <th className="px-4 py-3 font-medium">Slot Type</th>
                  <th className="px-4 py-3 font-medium">Day</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Room</th>
                  <th className="px-4 py-3 font-medium">Slot ID</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {selectedSlots.map((slot) => (
                  <tr key={slot.slotId} className="bg-canvas">
                    <td className="px-4 py-3 font-medium text-ink">{slot.courseCode}</td>
                    <td className="px-4 py-3"><SlotTypeBadge type={slot.type} dot /></td>
                    <td className="px-4 py-3 text-body">{slot.day}</td>
                    <td className="px-4 py-3 text-body">
                      {slot.startTime} &ndash; {slot.endTime}
                    </td>
                    <td className="px-4 py-3 text-body">{slot.room}</td>
                    <td className="px-4 py-3 text-muted text-caption">{slot.slotId}</td>
                    <td className="px-4 py-3 text-right">
                      <SecondaryButton
                        size="sm"
                        tone="danger"
                        onClick={() => handleRemoveSlot(slot.slotId)}
                      >
                        Remove
                      </SecondaryButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Available Published Offerings Browser */}
      <div className="border-t border-hairline pt-6 space-y-4">
        <div>
          <h3 className="text-base font-medium text-ink">
            Available Published Course Offerings
          </h3>
          <p className="text-sm text-muted mt-1">
            Click on any available slot to add or remove it from the template.
          </p>
        </div>

        {isLoadingOfferings ? (
          <Alert tone="neutral">Loading published course offerings...</Alert>
        ) : offeringsError ? (
          <Alert tone="error">{offeringsError}</Alert>
        ) : offerings.length === 0 ? (
          <Alert tone="info">
            No published course offerings found for this academic term. Courses must have published
            offerings before their slots can be included in a schedule template.
          </Alert>
        ) : (
          <div className="space-y-4">
            {offerings.map((offering) => {
              const courseSlots = offering.slots || [];
              return (
                <div
                  key={offering.id}
                  className="rounded-md border border-hairline bg-surface-soft p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-base font-medium text-ink mr-3">
                        {offering.courseCode}
                      </span>
                      <span className="text-sm text-muted">
                        {offering.instructors?.length
                          ? `Instructors: ${offering.instructors.join(", ")}`
                          : "No instructors assigned"}
                      </span>
                    </div>
                    <StatusBadge tone="default">
                      {`${courseSlots.length} available slots`}
                    </StatusBadge>
                  </div>

                  {courseSlots.length === 0 ? (
                    <p className="text-sm text-muted">No slots configured for this offering.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {courseSlots.map((slot) => {
                        const isSelected = selectedSlots.some((s) => s.slotId === slot.slotId);
                        return (
                          <div
                            key={slot.slotId}
                            onClick={() => handleToggleSlot(offering.courseCode, slot)}
                            aria-selected={isSelected}
                            className={cx(
                              "p-3 rounded-md border text-sm cursor-pointer select-none transition-colors",
                              isSelected
                                ? "border-border-strong bg-canvas ring-1 ring-border-strong"
                                : "border-hairline bg-canvas active:bg-surface-soft"
                            )}
                          >
                            <div className="flex items-center justify-between mb-1 gap-2">
                              <div className="flex items-center gap-2">
                                <SlotTypeBadge type={slot.type} dot />
                                <span className="font-medium text-ink">Group {slot.groupNumber}</span>
                              </div>
                              <StatusBadge
                                tone={isSelected ? "default" : "neutral"}
                              >
                                {isSelected ? "Selected" : "Select"}
                              </StatusBadge>
                            </div>
                            <div className="text-body">
                              {slot.day} &middot; {slot.startTime} &ndash; {slot.endTime}
                            </div>
                            <div className="text-muted text-caption mt-1">
                              Room: {slot.room} &middot; Capacity: {slot.maxCapacity}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Form Submission */}
      <div className="border-t border-hairline pt-6 flex items-center justify-end gap-2">
        {onCancel ? (
          <SecondaryButton
            type="button"
            onClick={() => {
              resetForm();
              onCancel();
            }}
            disabled={isSubmitting}
          >
            Cancel
          </SecondaryButton>
        ) : null}
        <CreateSomethingButton
          type="submit"
          label={
            isSubmitting
              ? mode === "edit"
                ? "Saving changes..."
                : "Creating Template..."
              : submitButtonLabel ??
                (mode === "edit" ? "Save changes" : "Create Schedule Template")
          }
          isLoading={isSubmitting}
          disabled={isSubmitting || selectedSlots.length === 0 || !!detectedClash}
        />
      </div>
    </form>
  );
}
