"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import CreateOfferingCard from "@/components/course-offerings/createOfferingCard";
import OfferingDuplicationCard from "@/components/course-offerings/offeringDuplicationCard";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import OfferingSummaryCard, { OFFERING_ROW_COLUMNS } from "@/components/course-offerings/offeringSummaryCard";
import { formatSeason } from "@/utils/format.utils";
import type { ICourseOffering, CreateCourseOfferingInput } from "@/types/courseOffering.types";
import type { AcademicTerm } from "@/types/term.types";
import { pickDefaultTerm } from "@/utils/termDates";
import type { TermOption } from "@/components/course-offerings/createOfferingCard";

const STATUS_FILTERS = [
    ["all", "All statuses"],
    ["published", "Published"],
    ["draft", "Draft"],
] as const;

type LoadStatus = "loading" | "ready" | "error";

function getOfferingId(offering: ICourseOffering | { id?: string; _id?: unknown } | null | undefined): string {
    if (!offering) return "";
    if (offering._id) return String(offering._id);
    if ("id" in offering && offering.id) return String(offering.id);
    return "";
}

function redirectIfUnauthenticated(status: number): boolean {
    if (status !== 401) return false;
    window.location.replace("/api/auth/logout");
    return true;
}

export default function CourseOfferingsPage() {
    const [isCreating, setIsCreating] = useState(false);
    const [editingOffering, setEditingOffering] = useState<ICourseOffering | null>(null);
    const [isDuplicatingOfferings, setIsDuplicatingOfferings] = useState(false);
    const [overridesById, setOverridesById] = useState<Record<string, ICourseOffering>>({});

    // Incremented by Retry so every loader below runs again.
    const [reloadToken, setReloadToken] = useState(0);

    const [fetchedTerms, setFetchedTerms] = useState<AcademicTerm[]>([]);
    const [termsStatus, setTermsStatus] = useState<LoadStatus>("loading");
    const [termsError, setTermsError] = useState("");
    const [selectedTermId, setSelectedTermId] = useState<string>("");

    useEffect(() => {
        let isCancelled = false;

        fetch("/api/terms", { cache: "no-store", credentials: "same-origin" })
            .then(async (res) => {
                if (redirectIfUnauthenticated(res.status)) return;
                const result = await res.json().catch(() => null);
                if (!res.ok) {
                    throw new Error(result?.error ?? "Unable to load academic terms");
                }
                if (!Array.isArray(result?.data)) {
                    throw new Error("The server returned an invalid academic-term list");
                }
                if (isCancelled) return;
                const terms: AcademicTerm[] = result.data;
                setFetchedTerms(terms);
                setSelectedTermId((prev) =>
                    terms.some((t) => t.id === prev) ? prev : pickDefaultTerm(terms)?.id ?? ""
                );
                setTermsStatus("ready");
            })
            .catch((err: unknown) => {
                if (isCancelled) return;
                setTermsError(err instanceof Error ? err.message : "Unable to load academic terms");
                setTermsStatus("error");
            });

        return () => {
            isCancelled = true;
        };
    }, [reloadToken]);

    // Catalogue courses and known instructors only feed the create/edit form.
    const [fetchedCourses, setFetchedCourses] = useState<
        Array<{ id: string; code: string; name?: string }>
    >([]);
    const [fetchedInstructors, setFetchedInstructors] = useState<string[]>([]);
    const [optionsError, setOptionsError] = useState(false);

    useEffect(() => {
        let isCancelled = false;

        const loadList = <T,>(url: string, onLoad: (data: T[]) => void) =>
            fetch(url, { cache: "no-store", credentials: "same-origin" })
                .then(async (res) => {
                    if (redirectIfUnauthenticated(res.status)) return;
                    const result = await res.json().catch(() => null);
                    if (!res.ok || !Array.isArray(result?.data)) {
                        throw new Error(`Unable to load ${url}`);
                    }
                    if (!isCancelled) onLoad(result.data);
                })
                .catch(() => {
                    if (!isCancelled) setOptionsError(true);
                });

        void loadList<{ id: string; code: string; title?: string }>("/api/courses", (courses) =>
            setFetchedCourses(courses.map((course) => ({ id: course.id, code: course.code, name: course.title })))
        );
        void loadList("/api/instructors", setFetchedInstructors);

        return () => {
            isCancelled = true;
        };
    }, [reloadToken]);

    const availableTerms: TermOption[] = useMemo(
        () =>
            fetchedTerms.map((t) => ({
                id: t.id,
                name: `${formatSeason(t.season)} ${t.academicYear}`,
                academicYear: t.academicYear,
                season: t.season,
                termStart: t.termStart,
                termEnd: t.termEnd,
            })),
        [fetchedTerms]
    );

    const [statusFilter, setStatusFilter] = useState<"all" | "published" | "draft">("all");

    // Offerings created in this session, kept until the next fetch returns them
    const [createdOfferingsByTerm, setCreatedOfferingsByTerm] = useState<
        Record<string, ICourseOffering[]>
    >({});

    const [fetchedOfferingsByTerm, setFetchedOfferingsByTerm] = useState<
        Record<string, ICourseOffering[]>
    >({});
    // A term with no entry is still loading.
    const [offeringsStatusByTerm, setOfferingsStatusByTerm] = useState<
        Record<string, { status: Exclude<LoadStatus, "loading">; error?: string }>
    >({});

    const [selectedOfferingId, setSelectedOfferingId] = useState<string | null>(null);

    const isFormOpen = isCreating || editingOffering !== null;

    const currentTerm = useMemo(() => {
        return availableTerms.find((t) => t.id === selectedTermId) ?? pickDefaultTerm(availableTerms);
    }, [availableTerms, selectedTermId]);

    useEffect(() => {
        if (!selectedTermId) return;
        let isCancelled = false;
        const termId = selectedTermId;

        fetch(`/api/course-offerings?term=${encodeURIComponent(termId)}`, {
            cache: "no-store",
            credentials: "same-origin",
        })
            .then(async (res) => {
                if (redirectIfUnauthenticated(res.status)) return;
                const data = await res.json().catch(() => null);
                if (!res.ok) {
                    throw new Error(data?.error ?? "Unable to load course offerings");
                }
                if (!Array.isArray(data?.data)) {
                    throw new Error("The server returned an invalid course-offering list");
                }
                if (isCancelled) return;
                const fetched: ICourseOffering[] = data.data;
                setFetchedOfferingsByTerm((prev) => ({ ...prev, [termId]: fetched }));
                setCreatedOfferingsByTerm((prev) => {
                    const current = prev[termId];
                    if (!current || current.length === 0) return prev;
                    const fetchedIds = new Set(fetched.map(getOfferingId));
                    const remaining = current.filter((o) => !fetchedIds.has(getOfferingId(o)));
                    if (remaining.length === current.length) return prev;
                    return { ...prev, [termId]: remaining };
                });
                setOfferingsStatusByTerm((prev) => ({ ...prev, [termId]: { status: "ready" } }));
            })
            .catch((err: unknown) => {
                if (isCancelled) return;
                setOfferingsStatusByTerm((prev) => ({
                    ...prev,
                    [termId]: {
                        status: "error",
                        error: err instanceof Error ? err.message : "Unable to load course offerings",
                    },
                }));
            });

        return () => {
            isCancelled = true;
        };
    }, [selectedTermId, reloadToken]);

    const handleRetry = () => {
        if (termsStatus === "error") {
            setTermsError("");
            setTermsStatus("loading");
        }
        if (offeringsStatusByTerm[selectedTermId]?.status === "error") {
            setOfferingsStatusByTerm((prev) => {
                const next = { ...prev };
                delete next[selectedTermId];
                return next;
            });
        }
        setOptionsError(false);
        setReloadToken((n) => n + 1);
    };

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

    // Offerings for the current term: session-created first, then fetched, with edit overrides
    const offerings = useMemo(() => {
        const created = createdOfferingsByTerm[selectedTermId] ?? [];
        const base = fetchedOfferingsByTerm[selectedTermId] ?? [];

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

    const filteredOfferings = useMemo(() => {
        if (statusFilter === "all") return offerings;
        if (statusFilter === "published") return offerings.filter((o) => o.isPublished);
        return offerings.filter((o) => !o.isPublished);
    }, [offerings, statusFilter]);

    const handleOfferingCreated = async (payload: CreateCourseOfferingInput) => {
        const res = await fetch("/api/course-offerings", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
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

    const handleOfferingUpdated = async (payload: CreateCourseOfferingInput) => {
        if (!editingOffering) return;
        const offeringId = getOfferingId(editingOffering);

        const res = await fetch(`/api/course-offerings/${offeringId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify(payload),
        });
        const result = await res.json().catch(() => null);

        if (!res.ok) {
            throw new Error(result?.error || "Failed to update course offering");
        }

        if (result?.data) {
            const newDoc: ICourseOffering = result.data;
            updateOfferingInState(offeringId, newDoc);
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

    const handleDeleteOffering = async (offeringId: string) => {
        setIsDeletingOffering(true);
        setDeleteOfferingError(null);

        try {
            const res = await fetch(`/api/course-offerings/${offeringId}`, {
                method: "DELETE",
                credentials: "same-origin",
            });
            const result = await res.json().catch(() => null);

            // 404 means the offering is already gone, so it is removed from the list too.
            if (!res.ok && res.status !== 404) {
                throw new Error(result?.error || "Failed to delete course offering");
            }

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

    const offeringsState = offeringsStatusByTerm[selectedTermId];
    const loadError =
        termsStatus === "error"
            ? termsError
            : offeringsState?.status === "error"
                ? offeringsState.error ?? "Unable to load course offerings"
                : "";
    const isLoadingList =
        termsStatus === "loading" || (Boolean(selectedTermId) && !offeringsState);
    const hasNoTerms = termsStatus === "ready" && availableTerms.length === 0;
    const canCreate = termsStatus === "ready" && availableTerms.length > 0;

    const retryButton = (
        <SecondaryButton size="sm" onClick={handleRetry}>
            Retry
        </SecondaryButton>
    );

    return (
        <PageShell>
            <div className="space-y-6">
                <div>
                <PageHeader
                    title="Course offerings"
                    actions={
                        <>
                            {canCreate ? (
                                <SecondaryButton
                                    size="md"
                                    onClick={() => {
                                        setIsCreating(false);
                                        setEditingOffering(null);
                                        setIsDuplicatingOfferings(true);
                                    }}
                                >
                                    Duplicate offerings
                                </SecondaryButton>
                            ) : null}
                            {canCreate ? (
                                <div
                                    inert={isFormOpen}
                                    className={`
                                    flex transition-all
                                    ${isFormOpen
                                        ? "opacity-0 pointer-events-none scale-95 duration-[var(--motion-fast)] ease-[var(--motion-ease)]"
                                        : "opacity-100 pointer-events-auto scale-100 duration-[var(--motion-standard)] ease-[var(--motion-ease)] delay-[var(--motion-fast)]"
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
                            ) : null}
                        </>
                    }
                />

                {isDuplicatingOfferings ? (
                    <OfferingDuplicationCard
                        terms={availableTerms}
                        initialTargetTermId={selectedTermId}
                        onComplete={(targetTermId) => {
                            setSelectedTermId(targetTermId);
                            setReloadToken((token) => token + 1);
                        }}
                        onCancel={() => setIsDuplicatingOfferings(false)}
                    />
                ) : null}

                {/* Animated create/edit form; collapses to zero height when closed */}
                <div
                    inert={!isFormOpen}
                    className={`
                        grid transition-all
                        ${isFormOpen
                            ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
                            : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-[var(--motion-standard)] ease-[var(--motion-ease)]"
                        }
                    `}
                >
                    <div className="overflow-hidden">
                        <div
                            className={`
                                pt-section transition-opacity
                                ${isFormOpen ? "opacity-100 duration-[var(--motion-standard)]" : "opacity-0 duration-[var(--motion-standard)]"}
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
                            ) : canCreate ? (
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
                            ) : null}
                        </div>
                    </div>
                </div>
                </div>

                {optionsError ? (
                    <Alert tone="error">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                            <span>
                                Catalogue courses or instructor suggestions could not be loaded. The form still works, but its lists may be incomplete.
                            </span>
                            {retryButton}
                        </div>
                    </Alert>
                ) : null}

                <section aria-labelledby="term-offerings-heading" className="space-y-4">
                    <h2 id="term-offerings-heading" className="sr-only">Term course offerings</h2>

                    {/* Filter bar: academic term and publication status */}
                    {availableTerms.length > 0 ? (
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                            <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center lg:w-auto">
                                <div className="w-full sm:w-80">
                                    <DropDown
                                        label="Academic term"
                                        placeholder="Select academic term"
                                        options={availableTerms.map((t) => ({
                                            label: t.name,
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

                            {!isLoadingList && !loadError ? (
                                <p className="flex items-baseline gap-2 whitespace-nowrap text-sm text-muted">
                                    <span className="font-[family-name:var(--font-display)] text-title-lg font-semibold tabular-nums text-ink">{filteredOfferings.length}</span>
                                    {filteredOfferings.length === 1 ? "offering" : "offerings"}
                                </p>
                            ) : null}
                        </div>
                    ) : null}

                    {loadError ? (
                        <Alert tone="error" title="Unable to load course offerings">
                            <div className="flex flex-wrap items-center justify-between gap-4">
                                <span>{loadError}</span>
                                {retryButton}
                            </div>
                        </Alert>
                    ) : isLoadingList ? (
                        <Alert tone="neutral">Loading course offerings…</Alert>
                    ) : hasNoTerms ? (
                        <EmptyState
                            title="No academic terms yet"
                            action={
                                <Link href="/admin/terms" className={secondaryButtonClasses({ size: "sm" })}>
                                    Go to academic terms
                                </Link>
                            }
                        >
                            Create an academic term before adding course offerings.
                        </EmptyState>
                    ) : filteredOfferings.length === 0 ? (
                        <EmptyState
                            align="center"
                            action={
                                offerings.length === 0 ? (
                                    <SecondaryButton
                                        size="sm"
                                        onClick={() => {
                                            setEditingOffering(null);
                                            setIsCreating(true);
                                        }}
                                    >
                                        Create the first offering for this term
                                    </SecondaryButton>
                                ) : undefined
                            }
                        >
                            {offerings.length === 0
                                ? `No course offerings found for ${currentTerm?.name ?? "this term"}.`
                                : "No course offerings match this publication status."}
                        </EmptyState>
                    ) : (
                        <div role="region" aria-label="Course offerings" className="overflow-x-auto rounded-lg border border-hairline bg-canvas shadow-[var(--shadow-card)]">
                          <div className="min-w-[860px]">
                            <div className={`${OFFERING_ROW_COLUMNS} border-b border-hairline bg-surface-hover px-4 py-3 text-caption font-semibold text-muted`} aria-hidden="true">
                                <span>Course</span><span>Instructors</span><span>Eligible cohorts</span><span>Slots</span><span>Seats free</span><span />
                            </div>
                            <div className="divide-y divide-hairline">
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
                                        variant="row"
                                    />
                                );
                            })}
                            </div>
                          </div>
                        </div>
                    )}
                </section>
            </div>
        </PageShell>
    );
}
