"use client";

import React, { useState } from "react";
import SlotBuilderCard, { SlotFormData } from "@/components/course-offerings/slotBuilderCard";
import SlotItemCard from "@/components/course-offerings/slotItemCard";
import TextField from "@/components/ui/textField";
import DropDown from "@/components/ui/dropDown";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import {
    MAJORS,
    Major,
    TERM_SEASONS,
    TermSeason,
} from "@/constants";
import type {
    CreateCourseOfferingInput,
    IEligibleCohort,
} from "@/types/courseOffering.types";

export interface CreateOfferingCardProps {
    /**
     * Optional pre-populated terms list for selection.
     */
    terms?: Array<{ id: string; name: string }>;

    /**
     * Optional pre-populated catalogue courses list.
     */
    courses?: Array<{ id: string; code: string; name?: string }>;

    /**
     * Optional initial data to populate the form.
     */
    initialData?: Partial<CreateCourseOfferingInput>;

    /**
     * Callback triggered when the offering is submitted and passes validation.
     */
    onSubmit?: (offering: CreateCourseOfferingInput) => void | Promise<void>;

    /**
     * Optional cancel callback.
     */
    onCancel?: () => void;

    /**
     * Additional CSS classes for outer container.
     */
    className?: string;
}

const DEFAULT_TERMS = [
    { id: "6701a2b3c4d5e6f7a8b9c0d1", name: "Winter 2026 (Active)" },
    { id: "6701a2b3c4d5e6f7a8b9c0d2", name: "Spring 2027 (Upcoming)" },
    { id: "6701a2b3c4d5e6f7a8b9c0d3", name: "Summer 2027" },
];

/**
 * Requirement 22: Comprehensive Course Offering Creation Card.
 * 
 * Includes:
 * 1. Academic Year & Term selection with season
 * 2. Catalogue Course Code & ID configuration
 * 3. Publication status switch (Draft vs Published)
 * 4. Assigned instructor(s) tag management
 * 5. Eligible major/semester cohort groups
 * 6. Lecture, tutorial, and lab slot builder & timetable collision detection
 * 7. System capacity summary and form submission
 */
export default function CreateOfferingCard({
    terms = DEFAULT_TERMS,
    courses,
    initialData,
    onSubmit,
    onCancel,
    className = "",
}: CreateOfferingCardProps) {
    // Basic Course Offering Details
    const [academicYear, setAcademicYear] = useState<string>(
        initialData?.academicYear ?? "2026/2027"
    );
    const [term, setTerm] = useState<string>(
        initialData?.term ?? terms[0]?.id ?? "6701a2b3c4d5e6f7a8b9c0d1"
    );
    const [season, setSeason] = useState<TermSeason>(
        initialData?.season ?? "Winter"
    );
    const [courseCode, setCourseCode] = useState<string>(
        initialData?.courseCode ?? ""
    );
    const [courseId, setCourseId] = useState<string>(
        initialData?.courseId ?? "6701a2b3c4d5e6f7a8b9c0aa"
    );
    const [isPublished, setIsPublished] = useState<boolean>(
        initialData?.isPublished ?? false
    );

    // Instructors management
    const [instructors, setInstructors] = useState<string[]>(
        initialData?.instructors ?? []
    );
    const [newInstructorInput, setNewInstructorInput] = useState<string>("");

    // Eligible Cohorts management
    const [eligibleCohorts, setEligibleCohorts] = useState<IEligibleCohort[]>(
        initialData?.eligibleCohorts ?? [
            { major: "CS", semester: 7 },
            { major: "DMET", semester: 7 },
        ]
    );
    const [cohortMajor, setCohortMajor] = useState<Major>("CS");
    const [cohortSemester, setCohortSemester] = useState<number>(7);

    // Slots state
    const [slots, setSlots] = useState<SlotFormData[]>(
        (initialData?.slots as SlotFormData[]) ?? []
    );
    const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
    const [isAddingNew, setIsAddingNew] = useState(false);

    // Submission & Validation feedback
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitSuccess, setSubmitSuccess] = useState(false);

    const activeSlot = slots.find((s) => s.id === activeSlotId);
    const isBuilderOpen = isAddingNew || activeSlot !== undefined;

    // Instructor handlers
    const handleAddInstructor = () => {
        const trimmed = newInstructorInput.trim();
        if (!trimmed) return;
        if (!instructors.includes(trimmed)) {
            setInstructors((prev) => [...prev, trimmed]);
            if (formErrors.instructors) {
                setFormErrors((prev) => {
                    const copy = { ...prev };
                    delete copy.instructors;
                    return copy;
                });
            }
        }
        setNewInstructorInput("");
    };

    const handleRemoveInstructor = (name: string) => {
        setInstructors((prev) => prev.filter((i) => i !== name));
    };

    // Cohort handlers
    const handleAddCohort = () => {
        const exists = eligibleCohorts.some(
            (c) => c.major === cohortMajor && c.semester === cohortSemester
        );
        if (!exists) {
            setEligibleCohorts((prev) => [
                ...prev,
                { major: cohortMajor, semester: cohortSemester },
            ]);
            if (formErrors.cohorts) {
                setFormErrors((prev) => {
                    const copy = { ...prev };
                    delete copy.cohorts;
                    return copy;
                });
            }
        }
    };

    const handleRemoveCohort = (index: number) => {
        setEligibleCohorts((prev) => prev.filter((_, i) => i !== index));
    };

    // Slot handlers
    const handleSaveSlot = (slotData: SlotFormData) => {
        setSlots((prev) => {
            const exists = prev.some((s) => s.id === slotData.id);
            if (exists) {
                return prev.map((s) => (s.id === slotData.id ? slotData : s));
            }
            return [...prev, slotData];
        });

        if (formErrors.slots) {
            setFormErrors((prev) => {
                const copy = { ...prev };
                delete copy.slots;
                return copy;
            });
        }

        setActiveSlotId(null);
        setIsAddingNew(false);
    };

    const handleSelectSlot = (slot: SlotFormData) => {
        if (activeSlotId === slot.id) {
            setActiveSlotId(null);
        } else {
            setIsAddingNew(false);
            setActiveSlotId(slot.id);
        }
    };

    const handleRemoveSlot = (id: string) => {
        if (activeSlotId === id) {
            setActiveSlotId(null);
        }
        setSlots((prev) => prev.filter((s) => s.id !== id));
    };

    // Overall form validation
    const validateForm = (): boolean => {
        const errors: Record<string, string> = {};

        // Academic Year format: YYYY/YYYY
        if (!/^\d{4}\/\d{4}$/.test(academicYear.trim())) {
            errors.academicYear = "Format must be YYYY/YYYY (e.g. 2026/2027)";
        }

        // Course Code
        if (!courseCode.trim()) {
            errors.courseCode = "Course code is required (e.g. CSEN 701)";
        }

        // Term selection
        if (!term.trim()) {
            errors.term = "Please select an academic term";
        }

        // Instructors: at least one instructor recommended
        if (instructors.length === 0) {
            errors.instructors = "Please add at least one assigned instructor";
        }

        // Eligible Cohorts: at least one cohort recommended
        if (eligibleCohorts.length === 0) {
            errors.cohorts = "Please configure at least one eligible cohort";
        }

        // Slots: at least one slot required per Requirement 22
        if (slots.length === 0) {
            errors.slots = "At least one slot (lecture, tutorial, or lab) is required";
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleSubmitOffering = async () => {
        if (!validateForm()) return;

        setIsSubmitting(true);
        setSubmitSuccess(false);

        const payload: CreateCourseOfferingInput = {
            academicYear: academicYear.trim(),
            term: term.trim(),
            season,
            courseId: courseId.trim() || "6701a2b3c4d5e6f7a8b9c0aa",
            courseCode: courseCode.trim().toUpperCase(),
            isPublished,
            instructors,
            eligibleCohorts,
            slots: slots.map((s) => ({
                type: s.type,
                groupNumber: s.groupNumber,
                day: s.day,
                startTime: s.startTime,
                endTime: s.endTime,
                room: s.room.trim().toUpperCase(),
                maxCapacity: s.maxCapacity,
                assignedCount: 0,
                remainingCapacity: s.maxCapacity,
            })),
        };

        try {
            if (onSubmit) {
                await onSubmit(payload);
            } else {
                const res = await fetch("/api/course-offerings", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(payload),
                });

                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    if (res.status >= 500) {
                        throw new Error("A server error occurred. Please try again later.");
                    }
                    if (data?.details?.fieldErrors) {
                        const firstEntry = Object.entries(data.details.fieldErrors)[0];
                        if (firstEntry) {
                            const [field, msgs] = firstEntry;
                            const firstMsg = Array.isArray(msgs) ? msgs[0] : String(msgs);
                            throw new Error(`Invalid ${field}: ${firstMsg}`);
                        }
                    }
                    throw new Error(data?.error || "Failed to create course offering");
                }
            }
            setSubmitSuccess(true);
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "Failed to create course offering";
            setFormErrors((prev) => ({ ...prev, api: msg }));
        } finally {
            setIsSubmitting(false);
        }
    };

    // Calculate total capacity
    const totalCapacity = slots.reduce((acc, s) => acc + (s.maxCapacity || 0), 0);

    return (
        <div
            className={`
        flex flex-col w-full max-w-3xl bg-canvas border border-hairline
        rounded-lg p-6 shadow-xs text-left transition-all duration-200
        ${className}
      `.trim().replace(/\s+/g, " ")}
        >
            {/* Header: Title + Publication Switch */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-5 border-b border-hairline gap-3">
                <div>
                    <h2 className="text-base font-medium text-ink">Create Course Offering</h2>
                    <p className="text-xs text-muted mt-0.5">
                        Configure a catalogue course for an academic term with instructors, cohorts, and timetable slots (Requirement 22).
                    </p>
                </div>

                {/* Publication Status Toggle */}
                <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() => setIsPublished((prev) => !prev)}
                        className={`
              inline-flex items-center gap-2 px-3 py-1.5 rounded-sm border text-xs font-medium
              transition-all duration-150 cursor-pointer
              ${isPublished
                                ? "bg-success/10 text-success border-success-border/40"
                                : "bg-surface-soft text-muted border-hairline hover:bg-surface-strong/60 hover:text-ink"
                            }
            `}
                    >
                        <span
                            className={`w-2 h-2 rounded-full ${isPublished ? "bg-success" : "bg-muted"
                                }`}
                        />
                        <span>{isPublished ? "Published Offering" : "Draft (Unpublished)"}</span>
                    </button>
                </div>
            </div>

            {/* SECTION 1: Academic Term & Course Information */}
            <div className="mb-6">
                <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
                    1. Term & Course Identification
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Academic Year */}
                    <TextField
                        label="Academic Year"
                        placeholder="2026/2027"
                        value={academicYear}
                        onChange={(e) => {
                            setAcademicYear(e.target.value);
                            if (formErrors.academicYear) {
                                setFormErrors((prev) => {
                                    const copy = { ...prev };
                                    delete copy.academicYear;
                                    return copy;
                                });
                            }
                        }}
                        error={formErrors.academicYear}
                        helperText="Academic cycle format: YYYY/YYYY"
                    />

                    {/* Term Season DropDown */}
                    <DropDown
                        label="Term Season"
                        placeholder="Select Season"
                        options={TERM_SEASONS as unknown as string[]}
                        value={season}
                        onChange={(e) => setSeason(e.target.value as TermSeason)}
                        helperText="Offering season (Winter, Spring, Summer)"
                    />

                    {/* Course Code (DropDown if catalogue courses provided, otherwise TextField) */}
                    {courses && courses.length > 0 ? (
                        <DropDown
                            label="Course Code"
                            placeholder="Select Course"
                            options={courses.map((c) => ({
                                label: `${c.code}${c.name ? ` (${c.name})` : ""}`,
                                value: c.code,
                            }))}
                            value={courseCode}
                            onChange={(e) => {
                                const selectedCode = e.target.value;
                                setCourseCode(selectedCode);
                                const match = courses.find(
                                    (c) => c.code.toUpperCase() === selectedCode.toUpperCase()
                                );
                                if (match) {
                                    setCourseId(match.id);
                                }
                                if (formErrors.courseCode) {
                                    setFormErrors((prev) => {
                                        const copy = { ...prev };
                                        delete copy.courseCode;
                                        return copy;
                                    });
                                }
                            }}
                            error={formErrors.courseCode}
                            helperText="Catalogue course to offer"
                        />
                    ) : (
                        <TextField
                            label="Course Code"
                            placeholder="e.g. CSEN 701"
                            value={courseCode}
                            onChange={(e) => {
                                const val = e.target.value;
                                setCourseCode(val);
                                // Default or synthesize valid courseId if none provided
                                if (val.trim()) {
                                    const match = courses?.find(
                                        (c) => c.code.toUpperCase() === val.trim().toUpperCase()
                                    );
                                    if (match) {
                                        setCourseId(match.id);
                                    }
                                }
                                if (formErrors.courseCode) {
                                    setFormErrors((prev) => {
                                        const copy = { ...prev };
                                        delete copy.courseCode;
                                        return copy;
                                    });
                                }
                            }}
                            error={formErrors.courseCode}
                            helperText="Catalogue code to offer"
                        />
                    )}

                    {/* Academic Term Selection */}
                    <DropDown
                        label="Academic Term"
                        placeholder="Select Term"
                        options={terms.map((t) => ({ label: t.name, value: t.id }))}
                        value={term}
                        onChange={(e) => {
                            setTerm(e.target.value);
                            if (formErrors.term) {
                                setFormErrors((prev) => {
                                    const copy = { ...prev };
                                    delete copy.term;
                                    return copy;
                                });
                            }
                        }}
                        error={formErrors.term}
                        helperText="Active scheduling academic term"
                    />
                </div>
            </div>

            {/* SECTION 2: Instructors & Eligible Cohorts */}
            <div className="mb-6 pt-5 border-t border-hairline">
                <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
                    2. Assigned Faculty & Eligible Cohorts
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Instructors Column */}
                    <div className="flex flex-col">
                        <label className="text-xs font-medium text-ink mb-1.5 select-none">
                            Assigned Instructors
                        </label>

                        {/* Input Row */}
                        <div className="flex gap-2">
                            <input
                                type="text"
                                placeholder="e.g. Dr. Slim Abdennadher"
                                value={newInstructorInput}
                                onChange={(e) => setNewInstructorInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleAddInstructor();
                                    }
                                }}
                                className="
                  h-11 flex-1 px-3 text-sm text-ink bg-canvas
                  border border-hairline rounded-sm
                  placeholder:text-muted/60 focus:outline-none
                  focus:border-info-border focus:ring-1 focus:ring-info-border
                  transition-all duration-150
                "
                            />
                            <button
                                type="button"
                                onClick={handleAddInstructor}
                                className="
                  h-11 px-3.5 text-xs font-medium text-ink
                  bg-surface-soft hover:bg-surface-strong/70
                  border border-hairline rounded-sm
                  transition-all duration-150 cursor-pointer
                "
                            >
                                Add
                            </button>
                        </div>

                        {formErrors.instructors ? (
                            <span className="mt-1 text-xs text-signature-coral">
                                {formErrors.instructors}
                            </span>
                        ) : (
                            <span className="mt-1 text-xs text-muted">
                                Press Enter or click Add to append instructor
                            </span>
                        )}

                        {/* Instructor Tags */}
                        <div className="flex flex-wrap gap-1.5 mt-2.5 min-h-[32px]">
                            {instructors.length === 0 ? (
                                <span className="text-xs text-muted/70 italic">No instructors added yet</span>
                            ) : (
                                instructors.map((ins) => (
                                    <span
                                        key={ins}
                                        className="
                      inline-flex items-center gap-1.5 px-2.5 py-1
                      bg-surface-soft border border-hairline rounded-sm
                      text-xs text-ink
                    "
                                    >
                                        <span>{ins}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveInstructor(ins)}
                                            className="text-muted hover:text-signature-coral transition-colors cursor-pointer text-xs leading-none"
                                            title="Remove instructor"
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Eligible Cohorts Column */}
                    <div className="flex flex-col">
                        <label className="text-xs font-medium text-ink mb-1.5 select-none">
                            Eligible Major & Semester Cohorts
                        </label>

                        {/* Add Cohort Controls */}
                        <div className="flex gap-2">
                            <div className="w-1/2">
                                <DropDown
                                    placeholder="Major"
                                    options={MAJORS as unknown as string[]}
                                    value={cohortMajor}
                                    onChange={(e) => setCohortMajor(e.target.value as Major)}
                                />
                            </div>
                            <div className="w-1/3">
                                <DropDown
                                    placeholder="Semester"
                                    options={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => ({
                                        label: `Sem ${s}`,
                                        value: s,
                                    }))}
                                    value={cohortSemester}
                                    onChange={(e) => setCohortSemester(parseInt(e.target.value, 10))}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={handleAddCohort}
                                className="
                  h-11 px-3 text-xs font-medium text-ink
                  bg-surface-soft hover:bg-surface-strong/70
                  border border-hairline rounded-sm
                  transition-all duration-150 cursor-pointer
                "
                            >
                                + Add
                            </button>
                        </div>

                        {formErrors.cohorts ? (
                            <span className="mt-1 text-xs text-signature-coral">
                                {formErrors.cohorts}
                            </span>
                        ) : (
                            <span className="mt-1 text-xs text-muted">
                                Major & semester groups eligible for this offering
                            </span>
                        )}

                        {/* Cohort Badges */}
                        <div className="flex flex-wrap gap-1.5 mt-2.5 min-h-[32px]">
                            {eligibleCohorts.length === 0 ? (
                                <span className="text-xs text-muted/70 italic">No cohorts added yet</span>
                            ) : (
                                eligibleCohorts.map((cohort, idx) => (
                                    <span
                                        key={`${cohort.major}-${cohort.semester}-${idx}`}
                                        className="
                      inline-flex items-center gap-1.5 px-2.5 py-1
                      bg-surface-soft border border-hairline rounded-sm
                      text-xs text-ink font-medium
                    "
                                    >
                                        <span>{cohort.major} • Sem {cohort.semester}</span>
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveCohort(idx)}
                                            className="text-muted hover:text-signature-coral transition-colors cursor-pointer text-xs leading-none"
                                            title="Remove cohort"
                                        >
                                            ×
                                        </button>
                                    </span>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* SECTION 3: Timetable Slots Configuration */}
            <div className="mb-6 pt-5 border-t border-hairline">
                <div className="flex items-center justify-between mb-3">
                    <div>
                        <h3 className="text-xs font-semibold text-muted uppercase tracking-wider">
                            3. Lecture, Tutorial & Lab Slots
                        </h3>
                        <p className="text-xs text-muted mt-0.5">
                            {slots.length === 0
                                ? "No slots added yet. Configure at least one slot to create offering."
                                : `${slots.length} slot${slots.length > 1 ? "s" : ""} configured (${totalCapacity} total capacity). Click any slot to edit.`}
                        </p>
                    </div>

                    {slots.length > 0 ? (
                        <div className="text-xs font-medium px-2.5 py-1 bg-surface-soft border border-hairline rounded-sm text-ink">
                            Total Capacity: <span className="font-semibold">{totalCapacity}</span>
                        </div>
                    ) : null}
                </div>

                {formErrors.slots ? (
                    <div className="p-2.5 mb-3 bg-signature-coral/10 border border-signature-coral/30 rounded-sm text-xs text-signature-coral">
                        {formErrors.slots}
                    </div>
                ) : null}

                {/* List of Configured Slots */}
                <div className="space-y-2 mb-3">
                    {slots.map((slot) => (
                        <SlotItemCard
                            key={slot.id}
                            slot={slot}
                            isSelected={activeSlotId === slot.id}
                            onSelect={handleSelectSlot}
                            onRemove={handleRemoveSlot}
                        />
                    ))}
                </div>

                {/* Graceful Animated Slot Builder Panel */}
                <div
                    className={`
            transition-all duration-300 ease-out origin-top
            ${isBuilderOpen
                            ? "opacity-100 max-h-[700px] translate-y-0 scale-100 pointer-events-auto mt-2"
                            : "opacity-0 max-h-0 -translate-y-2 scale-98 pointer-events-none overflow-hidden"
                        }
          `}
                >
                    {isBuilderOpen ? (
                        <SlotBuilderCard
                            key={activeSlot ? activeSlot.id : "new-slot-form"}
                            initialData={activeSlot}
                            existingSlots={slots}
                            onAddSlot={handleSaveSlot}
                            onCancel={() => {
                                setActiveSlotId(null);
                                setIsAddingNew(false);
                            }}
                        />
                    ) : null}
                </div>

                {/* Trigger Button to add new slot (when builder is closed) */}
                {!isBuilderOpen ? (
                    <div className="pt-1">
                        <button
                            type="button"
                            onClick={() => {
                                setActiveSlotId(null);
                                setIsAddingNew(true);
                            }}
                            className="
                inline-flex items-center gap-1.5
                text-xs font-medium text-ink hover:text-primary
                bg-surface-soft hover:bg-surface-strong/70
                border border-hairline rounded-sm px-3 py-2
                transition-all duration-150 ease-out cursor-pointer
              "
                        >
                            <span className="text-sm leading-none font-bold">+</span>
                            <span>Add another slot</span>
                        </button>
                    </div>
                ) : null}
            </div>

            {/* Error & Success Feedback Banners */}
            {formErrors.api ? (
                <div className="p-3 mb-4 bg-signature-coral/10 border border-signature-coral/30 rounded-sm text-xs text-signature-coral">
                    {formErrors.api}
                </div>
            ) : null}

            {submitSuccess ? (
                <div className="p-3 mb-4 bg-success/10 border border-success-border/40 rounded-sm text-xs text-success flex items-center gap-2">
                    <span>✓ Course offering created successfully!</span>
                </div>
            ) : null}

            {/* SECTION 4: Submission Footer */}
            <div className="flex items-center justify-between pt-5 border-t border-hairline">
                <div>
                    {onCancel ? (
                        <button
                            type="button"
                            onClick={onCancel}
                            disabled={isSubmitting}
                            className="text-xs text-muted hover:text-ink transition-colors cursor-pointer"
                        >
                            Cancel
                        </button>
                    ) : (
                        <span className="text-xs text-muted">
                            Requirement 22 • Ready for scheduling
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-3">
                    <CreateSomethingButton
                        label={isPublished ? "Create & Publish Offering" : "Create Course Offering"}
                        size="md"
                        isLoading={isSubmitting}
                        onClick={handleSubmitOffering}
                    />
                </div>
            </div>
        </div>
    );
}

export { CreateOfferingCard };
