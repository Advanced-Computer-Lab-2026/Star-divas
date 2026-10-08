"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import CreateOfferingCard from "@/components/course-offerings/createOfferingCard";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import OfferingSummaryCard from "@/components/course-offerings/offeringSummaryCard";
import {
    DUMMY_TERMS,
    DUMMY_OFFERINGS_BY_TERM,
} from "@/data/mockCourseOfferings";
import type { ICourseOffering, CreateCourseOfferingInput } from "@/types/courseOffering.types";
import type { AcademicTerm } from "@/types/term.types";
import type { TermOption } from "@/components/course-offerings/createOfferingCard";

const STATUS_FILTERS = [
    ["all", "All statuses"],
    ["published", "Published"],
    ["draft", "Draft"],
] as const;

function getOfferingId(offering: ICourseOffering | { id?: string; _id?: unknown } | null | undefined): string {
    if (!offering) return "";
    if (offering._id) return String(offering._id);
    if ("id" in offering && offering.id) return String(offering.id);
    return "";
}

export default function CourseOfferingsPage() {
    const [isCreating, setIsCreating] = useState(false);
    const [editingOffering, setEditingOffering] = useState<ICourseOffering | null>(null);
    const [overridesById, setOverridesById] = useState<Record<string, ICourseOffering>>({});

    // Server-fetched terms from DB
    const [fetchedTerms, setFetchedTerms] = useState<AcademicTerm[]>([]);

    // Selected Term ID (defaults to Winter 2026 Active: 6701a2b3c4d5e6f7a8b9c0d1)
    const [selectedTermId, setSelectedTermId] = useState<string>("6701a2b3c4d5e6f7a8b9c0d1");

    // Asynchronously fetch academic terms from the DB
    useEffect(() => {
        let isCancelled = false;

        fetch("/api/terms", { cache: "no-store", credentials: "same-origin" })
            .then((res) => (res.ok ? res.json() : null))
            .then((result) => {
                if (!isCancelled && result?.data && Array.isArray(result.data) && result.data.length > 0) {
                    setFetchedTerms(result.data);
                    setSelectedTermId((prev) => {
                        const exists = result.data.some((t: AcademicTerm) => t.id === prev);
                        return exists ? prev : result.data[0].id;
                    });
                }
            })
            .catch(() => {
                // Silently fall back to dummy terms if unreachable
            });

        return () => {
            isCancelled = true;
        };
    }, []);

    // Server-fetched catalogue courses from DB
    const [fetchedCourses, setFetchedCourses] = useState<
        Array<{ id: string; code: string; name?: string }>
    >([]);

    // Asynchronously fetch catalogue courses
    useEffect(() => {
        let isCancelled = false;

        fetch("/api/courses", { cache: "no-store", credentials: "same-origin" })
            .then((res) => (res.ok ? res.json() : null))
            .then((result) => {
                if (!isCancelled && result?.data && Array.isArray(result.data) && result.data.length > 0) {
                    setFetchedCourses(result.data);
                }
            })
            .catch(() => {
                // Silently fallback if unreachable
            });

        return () => {
            isCancelled = true;
        };
    }, []);

    // Server-fetched distinct instructors from DB
    const [fetchedInstructors, setFetchedInstructors] = useState<string[]>([]);

    // Asynchronously fetch distinct instructors
    useEffect(() => {
        let isCancelled = false;

        fetch("/api/instructors", { cache: "no-store", credentials: "same-origin" })
            .then((res) => (res.ok ? res.json() : null))
            .then((result) => {
                if (!isCancelled && result?.data && Array.isArray(result.data) && result.data.length > 0) {
                    setFetchedInstructors(result.data);
                }
            })
            .catch(() => {
                // Silently fallback if unreachable
            });

        return () => {
            isCancelled = true;
        };
    }, []);

    const availableTerms: TermOption[] = useMemo(() => {
        if (fetchedTerms.length > 0) {
            return fetchedTerms.map((t) => ({
                id: t.id,
                name: `${t.season} ${t.academicYear}`,
                academicYear: t.academicYear,
                season: t.season,
            }));
        }
        return DUMMY_TERMS.map((t) => ({
            id: t.id,
            name: t.name,
            academicYear: t.year,
            season: t.season,
        }));
    }, [fetchedTerms]);

    // Optional status filter: 'all' | 'published' | 'draft'
    const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");

    // User-created offerings stored in local state per term
    const [createdOfferingsByTerm, setCreatedOfferingsByTerm] = useState<
        Record<string, ICourseOffering[]>
    >({});

    // Server-fetched offerings cached by term
    const [fetchedOfferingsByTerm, setFetchedOfferingsByTerm] = useState<
        Record<string, ICourseOffering[]>
    >({});

    // Selected offering ID for right-side expanded detail
    const [selectedOfferingId, setSelectedOfferingId] = useState<string | null>(null);

    const isFormOpen = isCreating || editingOffering !== null;

    const currentTerm = useMemo(() => {
        return availableTerms.find((t) => t.id === selectedTermId) ?? availableTerms[0];
    }, [availableTerms, selectedTermId]);

    // Asynchronously fetch server offerings without triggering synchronous cascading renders
    useEffect(() => {
        let isCancelled = false;

        fetch(`/api/course-offerings?term=${selectedTermId}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!isCancelled && data?.data && Array.isArray(data.data) && data.data.length > 0) {
                    setFetchedOfferingsByTerm((prev) => ({
                        ...prev,
                        [selectedTermId]: data.data,
                    }));
                    // Clean up any user-created items that are now present in the fetched DB records
                    setCreatedOfferingsByTerm((prev) => {
                        const current = prev[selectedTermId];
                        if (!current || current.length === 0) return prev;
                        const fetchedIds = new Set(data.data.map(getOfferingId));
                        const remaining = current.filter((o) => !fetchedIds.has(getOfferingId(o)));
                        if (remaining.length === current.length) return prev;
                        return { ...prev, [selectedTermId]: remaining };
                    });
                }
            })
            .catch(() => {
                // Silently fall back to dummy data if server is unreachable
            });

        return () => {
            isCancelled = true;
        };
    }, [selectedTermId]);

    const updateOfferingInState = (offeringId: string, updatedDoc: ICourseOffering) => {
        setOverridesById((prev) => ({
            ...prev,
            [offeringId]: updatedDoc,
        }));
        setCreatedOfferingsByTerm((prev) => ({
            ...prev,
            [selectedTermId]: (prev[selectedTermId] ?? []).map((o) =>
                getOfferingId(o) === offeringId ? updatedDoc : o
            ),
        }));
        setFetchedOfferingsByTerm((prev) => ({
            ...prev,
            [selectedTermId]: (prev[selectedTermId] ?? []).map((o) =>
                getOfferingId(o) === offeringId ? updatedDoc : o
            ),
        }));
    };

    // Derive offerings for current term: user-created + fetched + fallback dummy data with overrides
    const offerings = useMemo(() => {
        const created = createdOfferingsByTerm[selectedTermId] ?? [];
        const fetched = fetchedOfferingsByTerm[selectedTermId];
        const base = (fetched && fetched.length > 0)
            ? fetched
            : (DUMMY_OFFERINGS_BY_TERM[selectedTermId] ?? []);

        // Deduplicate by unique offering ID so an offering is never rendered twice
        const seenIds = new Set<string>();
        const uniqueOfferings: ICourseOffering[] = [];

        for (const o of [...created, ...base]) {
            const id = getOfferingId(o);
            if (id) {
                if (!seenIds.has(id)) {
                    seenIds.add(id);
                    uniqueOfferings.push(o);
                }
            } else {
                uniqueOfferings.push(o);
            }
        }

        return uniqueOfferings.map((o) => {
            const id = getOfferingId(o);
            return overridesById[id] ?? o;
        });
    }, [selectedTermId, createdOfferingsByTerm, fetchedOfferingsByTerm, overridesById]);

    const handleTermChange = (newTermId: string) => {
        setSelectedTermId(newTermId);
        setSelectedOfferingId(null);
        setEditingOffering(null);
    };

    // Filter offerings by status if selected
    const filteredOfferings = useMemo(() => {
        if (statusFilter === "all") return offerings;
        if (statusFilter === "published") return offerings.filter((o) => o.isPublished);
        return offerings.filter((o) => !o.isPublished);
    }, [offerings, statusFilter]);


    // Callback when a new offering is created via the form
    const handleOfferingCreated = async (payload: CreateCourseOfferingInput) => {
        const res = await fetch("/api/course-offerings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const result = await res.json().catch(() => null);

        if (!res.ok) {
            throw new Error(result?.error || "Failed to create course offering");
        }

        if (result?.data) {
            const newDoc: ICourseOffering = result.data;
            const targetTermId = payload.term || selectedTermId;
            const newId = getOfferingId(newDoc);

            setCreatedOfferingsByTerm((prev) => {
                const current = prev[targetTermId] ?? [];
                if (current.some((o) => getOfferingId(o) === newId)) {
                    return prev;
                }
                return {
                    ...prev,
                    [targetTermId]: [newDoc, ...current],
                };
            });

            setSelectedOfferingId(newId);
            if (targetTermId !== selectedTermId) {
                setSelectedTermId(targetTermId);
            }
        }

        setIsCreating(false);
    };

    // Callback when an offering is updated via edit form (Requirement 25)
    const handleOfferingUpdated = async (payload: CreateCourseOfferingInput) => {
        if (!editingOffering) return;
        const offeringId = getOfferingId(editingOffering);

        const isMongoId = /^[0-9a-fA-F]{24}$/.test(offeringId);
        if (isMongoId) {
            const res = await fetch(`/api/course-offerings/${offeringId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const result = await res.json().catch(() => null);

            if (!res.ok) {
                // If it's a domain validation error (400) or unpublish blocked error (409), throw so user sees it
                if (res.status === 400 || res.status === 409) {
                    throw new Error(result?.error || "Failed to update course offering");
                }
                // If 404 (mock offering with non-persisted ID), fallback to local state
                if (res.status === 404) {
                    const fallbackDoc: ICourseOffering = {
                        ...editingOffering,
                        ...payload,
                        _id: offeringId,
                        slots: payload.slots?.map((s, idx) => ({
                            ...s,
                            slotId: s.slotId || `${payload.courseCode}-${s.type.toUpperCase()}-G${s.groupNumber || idx + 1}`,
                            assignedCount: s.assignedCount ?? 0,
                            remainingCapacity: s.maxCapacity - (s.assignedCount || 0),
                        })) || [],
                    };
                    updateOfferingInState(offeringId, fallbackDoc);
                    setSelectedOfferingId(offeringId);
                    setEditingOffering(null);
                    return;
                }
                throw new Error(result?.error || "Failed to update course offering");
            }

            if (result?.data) {
                const newDoc: ICourseOffering = result.data;
                updateOfferingInState(offeringId, newDoc);
                setSelectedOfferingId(offeringId);
            }
        } else {
            // Non-Mongo ObjectId (fallback/dummy offering): update local state directly
            const fallbackDoc: ICourseOffering = {
                ...editingOffering,
                ...payload,
                _id: offeringId,
                slots: payload.slots?.map((s, idx) => ({
                    ...s,
                    slotId: s.slotId || `${payload.courseCode}-${s.type.toUpperCase()}-G${s.groupNumber || idx + 1}`,
                    assignedCount: s.assignedCount ?? 0,
                    remainingCapacity: s.maxCapacity - (s.assignedCount || 0),
                })) || [],
            };
            updateOfferingInState(offeringId, fallbackDoc);
            setSelectedOfferingId(offeringId);
        }

        setEditingOffering(null);
    };

    const [isDeletingOffering, setIsDeletingOffering] = useState(false);
    const [deleteOfferingError, setDeleteOfferingError] = useState<string | null>(null);

    useEffect(() => {
        if (deleteOfferingError) {
            setTimeout(() => {
                const errAlert = document.querySelector('[role="alert"]');
                errAlert?.scrollIntoView({ behavior: "smooth", block: "center" });
            }, 60);
        }
    }, [deleteOfferingError]);

    // Callback when an offering is deleted (Requirement 26)
    const handleDeleteOffering = async (offeringId: string) => {
        setIsDeletingOffering(true);
        setDeleteOfferingError(null);

        try {
            const isMongoId = /^[0-9a-fA-F]{24}$/.test(offeringId);
            if (isMongoId) {
                const res = await fetch(`/api/course-offerings/${offeringId}`, {
                    method: "DELETE",
                });
                const result = await res.json().catch(() => null);

                if (!res.ok) {
                    if (res.status === 409 || res.status === 400) {
                        throw new Error(result?.error || "Failed to delete course offering");
                    }
                    if (res.status !== 404) {
                        throw new Error(result?.error || "Failed to delete course offering");
                    }
                }
            }

            // Remove from overrides, created, and fetched offerings
            setOverridesById((prev) => {
                const next = { ...prev };
                delete next[offeringId];
                return next;
            });
            setCreatedOfferingsByTerm((prev) => ({
                ...prev,
                [selectedTermId]: (prev[selectedTermId] ?? []).filter(
                    (o) => getOfferingId(o) !== offeringId
                ),
            }));
            setFetchedOfferingsByTerm((prev) => ({
                ...prev,
                [selectedTermId]: (prev[selectedTermId] ?? []).filter(
                    (o) => getOfferingId(o) !== offeringId
                ),
            }));

            if (selectedOfferingId === offeringId) {
                setSelectedOfferingId(null);
            }
            if (editingOffering && getOfferingId(editingOffering) === offeringId) {
                setEditingOffering(null);
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "Failed to delete course offering";
            setDeleteOfferingError(msg);
        } finally {
            setIsDeletingOffering(false);
        }
    };


    const handleStartEdit = (offering: ICourseOffering) => {
        setIsCreating(false);
        setEditingOffering(offering);
        if (typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    };

    return (
        <PageShell>
                <PageHeader
                    kicker="Admin"
                    title="Course offerings & slots"
                    description="Manage term deliveries, assigned faculty, and timetable slots."
                    actions={
                        <>
                            <Link
                                href="/coordinator/students"
                                className={secondaryButtonClasses({ size: "md" })}
                            >
                                Student directory
                            </Link>
                            <div
                                inert={isFormOpen}
                                className={`
                                flex transition-all
                                ${isFormOpen
                                    ? "opacity-0 pointer-events-none scale-95 duration-150 ease-out"
                                    : "opacity-100 pointer-events-auto scale-100 duration-400 ease-in-out delay-150"
                                }
                            `}
                        >
                            <CreateSomethingButton
                                label="Create course offering"
                                onClick={() => {
                                    setEditingOffering(null);
                                    setIsCreating(true);
                                }}
                            />
                            </div>
                        </>
                    }
                />

                {/* Animated create/edit form; collapses to zero height when closed */}
                <div
                    inert={!isFormOpen}
                    className={`
                        grid transition-all
                        ${isFormOpen
                            ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-500 ease-out"
                            : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-800 ease-in-out"
                        }
                    `}
                >
                    <div className="overflow-hidden">
                        <div
                            className={`
                                pt-section transition-opacity
                                ${isFormOpen ? "opacity-100 duration-500" : "opacity-0 duration-500"}
                            `}
                        >
                            {editingOffering ? (
                                <CreateOfferingCard
                                    key={`edit-${getOfferingId(editingOffering)}`}
                                    mode="edit"
                                    title={`Edit course offering: ${editingOffering.courseCode}`}
                                    submitButtonLabel="Save changes"
                                    offeringId={getOfferingId(editingOffering)}
                                    initialData={{
                                        academicYear: editingOffering.academicYear,
                                        term: typeof editingOffering.term === "string" ? editingOffering.term : String(editingOffering.term),
                                        season: editingOffering.season,
                                        courseCode: editingOffering.courseCode,
                                        courseId: typeof editingOffering.courseId === "string" ? editingOffering.courseId : String(editingOffering.courseId),
                                        isPublished: editingOffering.isPublished,
                                        instructors: editingOffering.instructors,
                                        eligibleCohorts: editingOffering.eligibleCohorts,
                                        slots: editingOffering.slots?.map((s) => ({
                                            id: s.slotId,
                                            slotId: s.slotId,
                                            type: s.type,
                                            groupNumber: s.groupNumber,
                                            day: s.day,
                                            startTime: s.startTime,
                                            endTime: s.endTime,
                                            room: s.room,
                                            maxCapacity: s.maxCapacity,
                                            assignedCount: s.assignedCount,
                                            remainingCapacity: s.remainingCapacity,
                                        })),
                                    }}
                                    terms={availableTerms}
                                    courses={fetchedCourses}
                                    knownInstructors={fetchedInstructors}
                                    onSubmit={handleOfferingUpdated}
                                    onDelete={handleDeleteOffering}
                                    onCancel={() => setEditingOffering(null)}
                                />
                            ) : (
                                <CreateOfferingCard
                                    key={`create-offering-${selectedTermId}`}
                                    mode="create"
                                    initialData={{
                                        term: selectedTermId,
                                        academicYear: currentTerm?.academicYear,
                                        season: currentTerm?.season,
                                    }}
                                    terms={availableTerms}
                                    courses={fetchedCourses}
                                    knownInstructors={fetchedInstructors}
                                    onSubmit={handleOfferingCreated}
                                    onCancel={() => setIsCreating(false)}
                                />
                            )}
                        </div>
                    </div>
                </div>

                <div className="space-y-6 pt-section">
                {/* Filter bar: academic term and publication status */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 bg-surface-soft border border-hairline rounded-md">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
                        <div className="w-full sm:w-80">
                            <DropDown
                                placeholder="Select academic term"
                                options={availableTerms.map((t) => ({
                                    label: `Academic term: ${t.name}`,
                                    value: t.id,
                                }))}
                                value={selectedTermId}
                                onChange={(e) => handleTermChange(e.target.value)}
                            />
                        </div>

                        <ChipGroup framed={false} role="group" aria-label="Publication status">
                            {STATUS_FILTERS.map(([value, label]) => (
                                <FilterChip
                                    key={value}
                                    selected={statusFilter === value}
                                    aria-pressed={statusFilter === value}
                                    onClick={() => setStatusFilter(value)}
                                >
                                    {label}
                                </FilterChip>
                            ))}
                        </ChipGroup>
                    </div>

                    <div className="whitespace-nowrap text-sm text-muted">
                        Showing <span className="font-medium text-ink">{filteredOfferings.length}</span> {filteredOfferings.length === 1 ? "course offering" : "course offerings"}
                    </div>
                </div>

                {/* Offering list with in-place expandable details */}
                <section
                    aria-labelledby="term-offerings-heading"
                    className="flex flex-col space-y-4"
                >
                    <div className="flex items-baseline justify-between gap-2">
                        <h2 id="term-offerings-heading" className="text-title-md font-normal text-ink">
                            Term course offerings
                        </h2>
                        <span className="text-sm text-muted">
                            {currentTerm?.season} {currentTerm?.academicYear}
                        </span>
                    </div>

                    {filteredOfferings.length === 0 ? (
                        <EmptyState
                            align="center"
                            action={
                                <SecondaryButton size="sm" onClick={() => setIsCreating(true)}>
                                    Create the first offering for this term
                                </SecondaryButton>
                            }
                        >
                            No course offerings found for {currentTerm?.name}.
                        </EmptyState>
                    ) : (
                        <div className="space-y-4">
                            {filteredOfferings.map((offering, idx) => {
                                const offeringId =
                                    getOfferingId(offering) ||
                                    `offering-${selectedTermId}-${offering.courseCode}-${idx}`;
                                const isExpanded = selectedOfferingId === offeringId;

                                return (
                                    <OfferingSummaryCard
                                        key={offeringId}
                                        offering={offering}
                                        isExpanded={isExpanded}
                                        onToggle={() =>
                                            setSelectedOfferingId((prev) =>
                                                prev === offeringId ? null : offeringId
                                            )
                                        }
                                        termName={currentTerm?.name}
                                        onEdit={handleStartEdit}
                                        onDelete={handleDeleteOffering}
                                        isDeleting={isDeletingOffering && selectedOfferingId === offeringId}
                                        deleteError={selectedOfferingId === offeringId ? deleteOfferingError : null}
                                    />
                                );
                            })}
                        </div>
                    )}
                </section>
                </div>
        </PageShell>
    );
}
