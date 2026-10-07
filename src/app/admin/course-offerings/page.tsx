"use client";

import React, { useState, useEffect, useMemo } from "react";
import CreateOfferingCard from "@/components/course-offerings/createOfferingCard";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import FilterChip, { ChipGroup } from "@/components/ui/filterChip";
import SecondaryButton from "@/components/ui/secondaryButton";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import OfferingSummaryCard from "@/components/course-offerings/offeringSummaryCard";
import OfferingDetailsCard from "@/components/course-offerings/offeringDetailsCard";
import {
    DUMMY_TERMS,
    DUMMY_OFFERINGS_BY_TERM,
} from "@/data/mockCourseOfferings";
import type { ICourseOffering, CreateCourseOfferingInput } from "@/types/courseOffering.types";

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

    // Selected Term ID (defaults to Spring 2026 matching docs/admin-course-offerings-ui.jpg)
    const [selectedTermId, setSelectedTermId] = useState<string>("6701a2b3c4d5e6f7a8b9c0d2");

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

    const currentTerm = useMemo(() => {
        return DUMMY_TERMS.find((t) => t.id === selectedTermId) ?? DUMMY_TERMS[0];
    }, [selectedTermId]);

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
                }
            })
            .catch(() => {
                // Silently fall back to dummy data if server is unreachable
            });

        return () => {
            isCancelled = true;
        };
    }, [selectedTermId]);

    // Derive offerings for current term: user-created + fetched + fallback dummy data
    const offerings = useMemo(() => {
        const created = createdOfferingsByTerm[selectedTermId] ?? [];
        const fetched = fetchedOfferingsByTerm[selectedTermId];
        const base = (fetched && fetched.length > 0)
            ? fetched
            : (DUMMY_OFFERINGS_BY_TERM[selectedTermId] ?? []);

        return [...created, ...base];
    }, [selectedTermId, createdOfferingsByTerm, fetchedOfferingsByTerm]);

    const handleTermChange = (newTermId: string) => {
        setSelectedTermId(newTermId);
        setSelectedOfferingId(null);
    };

    // Filter offerings by status if selected
    const filteredOfferings = useMemo(() => {
        if (statusFilter === "all") return offerings;
        if (statusFilter === "published") return offerings.filter((o) => o.isPublished);
        return offerings.filter((o) => !o.isPublished);
    }, [offerings, statusFilter]);

    // Selected offering object (auto-selects first if none selected)
    const selectedOffering = useMemo(() => {
        if (filteredOfferings.length === 0) return null;
        if (!selectedOfferingId) return filteredOfferings[0] ?? null;
        return (
            filteredOfferings.find((o) => getOfferingId(o) === selectedOfferingId) ??
            filteredOfferings[0] ??
            null
        );
    }, [filteredOfferings, selectedOfferingId]);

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
            setCreatedOfferingsByTerm((prev) => ({
                ...prev,
                [selectedTermId]: [newDoc, ...(prev[selectedTermId] ?? [])],
            }));
            setSelectedOfferingId(getOfferingId(newDoc));
        }

        setIsCreating(false);
    };

    return (
        <PageShell>
                <PageHeader
                    kicker="Admin"
                    title="Course offerings & slots"
                    description="Manage term deliveries, assigned faculty, and timetable slots."
                    actions={
                        <div
                            inert={isCreating}
                            className={`
                                transition-all
                                ${isCreating
                                    ? "opacity-0 pointer-events-none scale-95 duration-150 ease-out"
                                    : "opacity-100 pointer-events-auto scale-100 duration-400 ease-in-out delay-150"
                                }
                            `}
                        >
                            <CreateSomethingButton
                                label="Create course offering"
                                onClick={() => setIsCreating(true)}
                            />
                        </div>
                    }
                />

                {/* Animated create form; collapses to zero height when closed */}
                <div
                    inert={!isCreating}
                    className={`
                        grid transition-all
                        ${isCreating
                            ? "grid-rows-[1fr] opacity-100 translate-y-0 duration-500 ease-out"
                            : "grid-rows-[0fr] opacity-0 -translate-y-1 pointer-events-none duration-800 ease-in-out"
                        }
                    `}
                >
                    <div className="overflow-hidden">
                        <div
                            className={`
                                pt-section transition-opacity
                                ${isCreating ? "opacity-100 duration-500" : "opacity-0 duration-500"}
                            `}
                        >
                            <CreateOfferingCard
                                terms={DUMMY_TERMS}
                                onSubmit={handleOfferingCreated}
                                onCancel={() => setIsCreating(false)}
                            />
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
                                options={DUMMY_TERMS.map((t) => ({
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

                {/* Split view: offering list and selected offering details */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <section
                        aria-labelledby="term-offerings-heading"
                        className="lg:col-span-5 flex flex-col space-y-3"
                    >
                        <div className="flex items-baseline justify-between gap-2">
                            <h2 id="term-offerings-heading" className="text-title-md font-normal text-ink">
                                Term course offerings
                            </h2>
                            <span className="text-sm text-muted">
                                {currentTerm?.season} {currentTerm?.year}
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
                            <div className="space-y-3">
                                {filteredOfferings.map((offering, idx) => {
                                    const offeringId =
                                        getOfferingId(offering) ||
                                        `offering-${selectedTermId}-${offering.courseCode}-${idx}`;
                                    const isSelected = selectedOffering
                                        ? getOfferingId(selectedOffering) === offeringId
                                        : false;

                                    return (
                                        <OfferingSummaryCard
                                            key={offeringId}
                                            offering={offering}
                                            isSelected={isSelected}
                                            onSelect={(item) => setSelectedOfferingId(getOfferingId(item))}
                                        />
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    <section
                        aria-label="Selected course offering details"
                        className="lg:col-span-7 lg:sticky lg:top-20"
                    >
                        <OfferingDetailsCard
                            offering={selectedOffering}
                            termName={currentTerm?.name}
                        />
                    </section>
                </div>
                </div>
        </PageShell>
    );
}
