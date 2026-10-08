"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import SlotBuilderCard, { SlotFormData } from "@/components/course-offerings/slotBuilderCard";
import SlotItemCard from "@/components/course-offerings/slotItemCard";
import Alert from "@/components/ui/alert";
import TextField from "@/components/ui/textField";
import DropDown from "@/components/ui/dropDown";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import { CloseIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import { cx } from "@/utils/classNames";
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

export interface TermOption {
    id: string;
    name: string;
    academicYear?: string;
    season?: TermSeason;
}

export interface CreateOfferingCardProps {
    /**
     * Mode of operation: "create" or "edit". Defaults to "create".
     */
    mode?: "create" | "edit";

    /**
     * Optional custom title for the card header.
     */
    title?: string;

    /**
     * Optional custom label for the submission button.
     */
    submitButtonLabel?: string;

    /**
     * Optional offering ID when in edit mode.
     */
    offeringId?: string;

    /**
     * Optional pre-populated terms list for selection.
     */
    terms?: TermOption[];

    /**
     * Optional pre-populated catalogue courses list.
     */
    courses?: Array<{ id: string; code: string; name?: string }>;

    /**
     * Optional list of known/previous instructor names for auto-complete.
     */
    knownInstructors?: string[];

    /**
     * Optional initial data to populate the form.
     */
    initialData?: Partial<CreateCourseOfferingInput>;

    /**
     * Callback triggered when the offering is submitted and passes validation.
     */
    onSubmit?: (offering: CreateCourseOfferingInput) => void | Promise<void>;

    /**
     * Optional delete callback when in edit mode.
     */
    onDelete?: (offeringId: string) => void | Promise<void>;

    /**
     * Optional cancel callback.
     */
    onCancel?: () => void;

    /**
     * Additional CSS classes for outer container.
     */
    className?: string;
}

function RemovableTag({
    label,
    removeLabel,
    onRemove,
}: {
    label: string;
    removeLabel: string;
    onRemove: () => void;
}) {
    return (
        <span className="inline-flex items-center gap-1.5 rounded-sm border border-hairline bg-surface-soft py-0.5 pl-2.5 pr-1.5 text-sm text-ink">
            <span>{label}</span>
            <button
                type="button"
                aria-label={removeLabel}
                title={removeLabel}
                onClick={onRemove}
                className="inline-flex h-4 w-4 items-center justify-center border-0 bg-transparent text-error hover:opacity-80 active:opacity-60 cursor-pointer p-0 transition-opacity"
            >
                <CloseIcon className="h-3 w-3" />
            </button>
        </span>
    );
}

const DEFAULT_TERMS: TermOption[] = [
    { id: "6701a2b3c4d5e6f7a8b9c0d1", name: "Winter 2026/2027 (Active)", academicYear: "2026/2027", season: "Winter" },
    { id: "6701a2b3c4d5e6f7a8b9c0d3", name: "Summer 2025/2026", academicYear: "2025/2026", season: "Summer" },
    { id: "6701a2b3c4d5e6f7a8b9c0d4", name: "Winter 2027/2028 (Upcoming)", academicYear: "2027/2028", season: "Winter" },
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
    mode = "create",
    title,
    submitButtonLabel,
    offeringId,
    terms = DEFAULT_TERMS,
    courses,
    knownInstructors,
    initialData,
    onSubmit,
    onDelete,
    onCancel,
    className = "",
}: CreateOfferingCardProps) {
    // Basic Course Offering Details
    const initialTermId = initialData?.term ?? terms[0]?.id ?? "";
    const [term, setTerm] = useState<string>(initialTermId);

    const [customAcademicYear, setCustomAcademicYear] = useState<string>(
        initialData?.academicYear ?? "2026/2027"
    );
    const [customSeason, setCustomSeason] = useState<TermSeason>(
        initialData?.season ?? "Winter"
    );

    const matchedTerm = terms.find((t) => t.id === term);
    const academicYear = matchedTerm?.academicYear ?? customAcademicYear;
    const season = matchedTerm?.season ?? customSeason;

    const handleSelectTerm = (selectedTermId: string) => {
        setTerm(selectedTermId);
        const matched = terms.find((t) => t.id === selectedTermId);
        if (matched) {
            if (matched.academicYear) {
                setCustomAcademicYear(matched.academicYear);
            }
            if (matched.season) {
                setCustomSeason(matched.season);
            }
        }
        if (formErrors.term || formErrors.academicYear) {
            setFormErrors((prev) => {
                const copy = { ...prev };
                delete copy.term;
                delete copy.academicYear;
                return copy;
            });
        }
    };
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
    const [isInstructorSuggestionsOpen, setIsInstructorSuggestionsOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
    const instructorContainerRef = useRef<HTMLDivElement>(null);
    const instructorInputId = useId();

    const filteredInstructorSuggestions = useMemo(() => {
        if (!knownInstructors || knownInstructors.length === 0) return [];
        const query = newInstructorInput.trim().toLowerCase();
        return knownInstructors
            .filter((name) => {
                if (instructors.includes(name)) return false;
                if (!query) return true;
                return name.toLowerCase().includes(query);
            })
            .slice(0, 8);
    }, [knownInstructors, instructors, newInstructorInput]);

    useEffect(() => {
        if (!isInstructorSuggestionsOpen) return;
        function handleClickOutside(event: MouseEvent) {
            if (
                instructorContainerRef.current &&
                !instructorContainerRef.current.contains(event.target as Node)
            ) {
                setIsInstructorSuggestionsOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isInstructorSuggestionsOpen]);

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
    const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

    const cardRef = useRef<HTMLDivElement>(null);
    const activeSlot = slots.find((s) => s.id === activeSlotId);
    const isBuilderOpen = isAddingNew || activeSlot !== undefined;

    const scrollToFirstError = () => {
        setTimeout(() => {
            if (!cardRef.current) return;
            const errorElement = cardRef.current.querySelector<HTMLElement>(
                "[role='alert'], .border-error-border, .text-error"
            );
            if (errorElement) {
                errorElement.scrollIntoView({ behavior: "smooth", block: "center" });
            }
        }, 60);
    };

    // Instructor handlers
    const handleAddInstructor = (candidate?: string) => {
        const trimmed = (typeof candidate === "string" ? candidate : newInstructorInput).trim();
        if (!trimmed) return;
        setInstructors((prev) => {
            if (prev.includes(trimmed)) return prev;
            return [...prev, trimmed];
        });
        setFormErrors((prev) => {
            if (!prev.instructors) return prev;
            const copy = { ...prev };
            delete copy.instructors;
            return copy;
        });
        setNewInstructorInput("");
        setIsInstructorSuggestionsOpen(false);
        setHighlightedIndex(-1);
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
        handleAddInstructor();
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
    const validateForm = (instructorsList = instructors): boolean => {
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
        if (instructorsList.length === 0) {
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
        if (isSubmitting) return;

        const currentInstructors = [...instructors];
        const pendingInstructor = newInstructorInput.trim();
        if (pendingInstructor && !currentInstructors.includes(pendingInstructor)) {
            currentInstructors.push(pendingInstructor);
            setInstructors(currentInstructors);
            setNewInstructorInput("");
        }

        if (!validateForm(currentInstructors)) {
            scrollToFirstError();
            return;
        }

        setIsSubmitting(true);
        setSubmitSuccess(false);

        const payload: CreateCourseOfferingInput = {
            academicYear: academicYear.trim(),
            term: term.trim(),
            season,
            courseId: courseId.trim() || "6701a2b3c4d5e6f7a8b9c0aa",
            courseCode: courseCode.trim().toUpperCase(),
            isPublished,
            instructors: currentInstructors,
            eligibleCohorts,
            slots: slots.map((s) => ({
                slotId: s.slotId,
                type: s.type,
                groupNumber: s.groupNumber,
                day: s.day,
                startTime: s.startTime,
                endTime: s.endTime,
                room: s.room.trim().toUpperCase(),
                maxCapacity: s.maxCapacity,
                assignedCount: s.assignedCount ?? 0,
                remainingCapacity: s.remainingCapacity ?? (s.maxCapacity - (s.assignedCount ?? 0)),
            })),
        };

        try {
            if (onSubmit) {
                await onSubmit(payload);
            } else {
                const endpoint = mode === "edit" && offeringId
                    ? `/api/course-offerings/${offeringId}`
                    : "/api/course-offerings";
                const method = mode === "edit" && offeringId ? "PATCH" : "POST";

                const res = await fetch(endpoint, {
                    method,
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
            scrollToFirstError();
        } finally {
            setIsSubmitting(false);
        }
    };

    // Calculate total capacity
    const totalCapacity = slots.reduce((acc, s) => acc + (s.maxCapacity || 0), 0);

    return (
        <div
            ref={cardRef}
            className={cx(
                "flex flex-col w-full bg-canvas border border-hairline rounded-md p-6 text-left",
                className
            )}
        >
            {/* Header: Title + Publication Switch */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-6 border-b border-hairline gap-3">
                <div>
                    <h2 className="text-title-md font-normal text-ink">
                        {title ?? (mode === "edit" ? "Edit course offering" : "Create course offering")}
                    </h2>
                    <p className="text-sm text-body mt-1">
                        {mode === "edit"
                            ? "Update assigned faculty, eligible cohorts, and timetable slots."
                            : "Configure a catalogue course for an academic term with instructors, cohorts, and timetable slots."}
                    </p>
                </div>

                <SecondaryButton
                    size="sm"
                    role="switch"
                    aria-checked={isPublished}
                    onClick={() => setIsPublished((prev) => !prev)}
                    className={cx("self-start sm:self-auto", isPublished && "border-success-border text-success")}
                >
                    <span
                        className={cx("h-2 w-2 rounded-full", isPublished ? "bg-success" : "bg-muted")}
                        aria-hidden="true"
                    />
                    {isPublished ? "Published" : "Draft (unpublished)"}
                </SecondaryButton>
            </div>

            {/* SECTION 1: Academic Term & Course Information */}
            <div className="mb-6">
                <h3 className="text-base font-medium text-ink mb-3">
                    1. Term & course identification
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Academic Term Selection */}
                    <DropDown
                        label="Academic Term"
                        placeholder="Select Academic Term"
                        options={terms.map((t) => ({ label: t.name, value: t.id }))}
                        value={term}
                        onChange={(e) => handleSelectTerm(e.target.value)}
                        error={formErrors.term}
                        helperText="Database academic term"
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

                    {/* Academic Year (auto-populated by term) */}
                    <TextField
                        label="Academic Year"
                        placeholder="2026/2027"
                        value={academicYear}
                        disabled={Boolean(matchedTerm?.academicYear)}
                        onChange={(e) => {
                            setCustomAcademicYear(e.target.value);
                            if (formErrors.academicYear) {
                                setFormErrors((prev) => {
                                    const copy = { ...prev };
                                    delete copy.academicYear;
                                    return copy;
                                });
                            }
                        }}
                        error={formErrors.academicYear}
                        helperText={
                            matchedTerm?.academicYear
                                ? "Auto-populated from selected term"
                                : "Academic cycle format: YYYY/YYYY"
                        }
                    />

                    {/* Term Season (auto-populated by term) */}
                    <DropDown
                        label="Term Season"
                        placeholder="Select Season"
                        options={TERM_SEASONS as unknown as string[]}
                        value={season}
                        disabled={Boolean(matchedTerm?.season)}
                        onChange={(e) => setCustomSeason(e.target.value as TermSeason)}
                        helperText={
                            matchedTerm?.season
                                ? "Auto-populated from selected term"
                                : "Offering season (Winter, Spring, Summer)"
                        }
                    />
                </div>
            </div>

            {/* SECTION 2: Instructors & Eligible Cohorts */}
            <div className="mb-6 pt-6 border-t border-hairline">
                <h3 className="text-base font-medium text-ink mb-3">
                    2. Assigned faculty & eligible cohorts
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Instructors Column */}
                    <div className="flex flex-col">
                        <label htmlFor={instructorInputId} className="text-sm font-medium text-ink mb-2 select-none">
                            Assigned instructors
                        </label>

                        <div className="flex gap-2 items-start">
                            <div ref={instructorContainerRef} className="flex-1 relative">
                                <TextField
                                    id={instructorInputId}
                                    placeholder="e.g. Dr. Slim Abdennadher"
                                    value={newInstructorInput}
                                    onFocus={() => {
                                        setIsInstructorSuggestionsOpen(true);
                                        setHighlightedIndex(-1);
                                    }}
                                    onChange={(e) => {
                                        setNewInstructorInput(e.target.value);
                                        setIsInstructorSuggestionsOpen(true);
                                        setHighlightedIndex(-1);
                                    }}
                                    onBlur={() => {
                                        setTimeout(() => {
                                            setIsInstructorSuggestionsOpen(false);
                                        }, 180);
                                        handleAddInstructor();
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === "ArrowDown") {
                                            e.preventDefault();
                                            setIsInstructorSuggestionsOpen(true);
                                            setHighlightedIndex((prev) =>
                                                prev < filteredInstructorSuggestions.length - 1 ? prev + 1 : 0
                                            );
                                        } else if (e.key === "ArrowUp") {
                                            e.preventDefault();
                                            setIsInstructorSuggestionsOpen(true);
                                            setHighlightedIndex((prev) =>
                                                prev > 0 ? prev - 1 : filteredInstructorSuggestions.length - 1
                                            );
                                        } else if (e.key === "Enter") {
                                            e.preventDefault();
                                            if (
                                                isInstructorSuggestionsOpen &&
                                                highlightedIndex >= 0 &&
                                                filteredInstructorSuggestions[highlightedIndex]
                                            ) {
                                                handleAddInstructor(filteredInstructorSuggestions[highlightedIndex]);
                                            } else {
                                                handleAddInstructor();
                                            }
                                        } else if (e.key === "Escape") {
                                            setIsInstructorSuggestionsOpen(false);
                                        }
                                    }}
                                />

                                {isInstructorSuggestionsOpen && filteredInstructorSuggestions.length > 0 && (
                                    <ul
                                        role="listbox"
                                        aria-label="Instructor suggestions"
                                        className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-auto rounded-md border border-hairline bg-canvas shadow-lg py-1 text-sm focus:outline-none"
                                    >
                                        {filteredInstructorSuggestions.map((name, index) => {
                                            const isHighlighted = index === highlightedIndex;
                                            return (
                                                <li
                                                    key={name}
                                                    role="option"
                                                    aria-selected={isHighlighted}
                                                    onMouseEnter={() => setHighlightedIndex(index)}
                                                    onMouseDown={(e) => {
                                                        e.preventDefault();
                                                        handleAddInstructor(name);
                                                    }}
                                                    className={`
                                                        px-3 py-2 cursor-pointer flex items-center justify-between transition-colors
                                                        ${
                                                            isHighlighted
                                                                ? "bg-surface-soft text-ink font-medium"
                                                                : "text-ink hover:bg-surface-soft"
                                                        }
                                                    `}
                                                >
                                                    <span>{name}</span>
                                                    <span className="text-xs text-muted">Previously assigned</span>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                            <SecondaryButton
                                size="sm"
                                onClick={() => {
                                    handleAddInstructor();
                                    setIsInstructorSuggestionsOpen(false);
                                }}
                            >
                                Add
                            </SecondaryButton>
                        </div>

                        {formErrors.instructors ? (
                            <span className="mt-1 text-sm text-error">
                                {formErrors.instructors}
                            </span>
                        ) : (
                            <span className="mt-1 text-sm text-muted">
                                Press Enter or click Add to append instructor
                            </span>
                        )}

                        <div className="flex flex-wrap gap-2 mt-3">
                            {instructors.length === 0 ? (
                                <span className="text-sm text-muted">No instructors added yet</span>
                            ) : (
                                instructors.map((ins) => (
                                    <RemovableTag
                                        key={ins}
                                        label={ins}
                                        removeLabel={`Remove instructor ${ins}`}
                                        onRemove={() => handleRemoveInstructor(ins)}
                                    />
                                ))
                            )}
                        </div>
                    </div>

                    {/* Eligible Cohorts Column */}
                    <div className="flex flex-col">
                        <span className="text-sm font-medium text-ink mb-2 select-none">
                            Eligible major & semester cohorts
                        </span>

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
                            <SecondaryButton size="sm" onClick={handleAddCohort}>
                                Add
                            </SecondaryButton>
                        </div>

                        {formErrors.cohorts ? (
                            <span className="mt-1 text-sm text-error">
                                {formErrors.cohorts}
                            </span>
                        ) : (
                            <span className="mt-1 text-sm text-muted">
                                Major & semester groups eligible for this offering
                            </span>
                        )}

                        <div className="flex flex-wrap gap-2 mt-3">
                            {eligibleCohorts.length === 0 ? (
                                <span className="text-sm text-muted">No cohorts added yet</span>
                            ) : (
                                eligibleCohorts.map((cohort, idx) => (
                                    <RemovableTag
                                        key={`${cohort.major}-${cohort.semester}-${idx}`}
                                        label={`${cohort.major} · Sem ${cohort.semester}`}
                                        removeLabel={`Remove cohort ${cohort.major} semester ${cohort.semester}`}
                                        onRemove={() => handleRemoveCohort(idx)}
                                    />
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* SECTION 3: Timetable Slots Configuration */}
            <div className="mb-6 pt-6 border-t border-hairline">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                    <div>
                        <h3 className="text-base font-medium text-ink">
                            3. Lecture, tutorial & lab slots
                        </h3>
                        <p className="text-sm text-muted mt-1">
                            {slots.length === 0
                                ? "No slots added yet. Configure at least one slot to create offering."
                                : `${slots.length} slot${slots.length > 1 ? "s" : ""} configured (${totalCapacity} total capacity). Click any slot to edit.`}
                        </p>
                    </div>

                    {slots.length > 0 ? (
                        <StatusBadge tone="default">Total capacity: {totalCapacity}</StatusBadge>
                    ) : null}
                </div>

                {formErrors.slots ? (
                    <Alert tone="error" className="mb-3">{formErrors.slots}</Alert>
                ) : null}

                <div className="space-y-3 mb-3">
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

                {/* Graceful Animated Slot Builder Panel matching page.tsx grid animation */}
                <div
                    inert={!isBuilderOpen}
                    className={`
                        grid transition-all
                        ${isBuilderOpen
                            ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-500 ease-out mt-3"
                            : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-500 ease-in-out mt-0"
                        }
                    `}
                >
                    <div className="overflow-hidden">
                        <div
                            className={`
                                transition-opacity pb-1
                                ${isBuilderOpen ? "opacity-100 duration-500" : "opacity-0 duration-500"}
                            `}
                        >
                            <SlotBuilderCard
                                key={activeSlot ? activeSlot.id : isAddingNew ? "new-slot-form" : "idle-slot-form"}
                                initialData={activeSlot}
                                existingSlots={slots}
                                onAddSlot={handleSaveSlot}
                                onCancel={() => {
                                    setActiveSlotId(null);
                                    setIsAddingNew(false);
                                }}
                            />
                        </div>
                    </div>
                </div>

                {/* Trigger Button to add new slot (smoothly hides when builder is open) */}
                <div
                    className={`
                        transition-all duration-300 ease-out mt-3
                        ${isBuilderOpen ? "opacity-0 pointer-events-none -translate-y-1 h-0 overflow-hidden mt-0" : "opacity-100 pointer-events-auto translate-y-0"}
                    `}
                >
                    <SecondaryButton
                        size="sm"
                        onClick={() => {
                            handleAddInstructor();
                            setActiveSlotId(null);
                            setIsAddingNew(true);
                        }}
                    >
                        Add another slot
                    </SecondaryButton>
                </div>
            </div>

            {formErrors.api ? (
                <Alert tone="error" className="mb-4">{formErrors.api}</Alert>
            ) : null}

            {submitSuccess ? (
                <Alert tone="success" className="mb-4">
                    {mode === "edit" ? "Course offering updated successfully." : "Course offering created."}
                </Alert>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-6 border-t border-hairline">
                <div>
                    {mode === "edit" && onDelete && offeringId ? (
                        isConfirmingDelete ? (
                            <div className="flex items-center gap-2">
                                <SecondaryButton
                                    tone="danger"
                                    onClick={() => {
                                        setIsConfirmingDelete(false);
                                        onDelete(offeringId);
                                    }}
                                    disabled={isSubmitting}
                                >
                                    Confirm delete
                                </SecondaryButton>
                                <SecondaryButton
                                    onClick={() => setIsConfirmingDelete(false)}
                                    disabled={isSubmitting}
                                >
                                    Cancel
                                </SecondaryButton>
                            </div>
                        ) : (
                            <SecondaryButton
                                tone="danger"
                                onClick={() => setIsConfirmingDelete(true)}
                                disabled={isSubmitting || (slots.reduce((acc, s) => acc + (s.assignedCount || 0), 0)) > 0}
                                title={
                                    (slots.reduce((acc, s) => acc + (s.assignedCount || 0), 0)) > 0
                                        ? `Cannot delete course offering: ${slots.reduce((acc, s) => acc + (s.assignedCount || 0), 0)} student assignment(s) depend on it`
                                        : "Delete course offering"
                                }
                            >
                                Delete offering
                            </SecondaryButton>
                        )
                    ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {onCancel ? (
                        <SecondaryButton onClick={onCancel} disabled={isSubmitting}>
                            Cancel
                        </SecondaryButton>
                    ) : null}
                    <CreateSomethingButton
                        label={
                            submitButtonLabel ??
                            (mode === "edit"
                                ? "Save changes"
                                : isPublished
                                ? "Create & publish offering"
                                : "Create course offering")
                        }
                        isLoading={isSubmitting}
                        onClick={handleSubmitOffering}
                    />
                </div>
            </div>
        </div>
    );
}

export { CreateOfferingCard };
