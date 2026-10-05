"use client";

import React, { useState } from "react";
import CreateOfferingCard from "@/components/course-offerings/createOfferingCard";
import CreateSomethingButton from "@/components/ui/createSomethingButton";

export default function CourseOfferingsPage() {
    const [isCreating, setIsCreating] = useState(false);

    return (
        <main className="min-h-screen bg-canvas text-ink py-8 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto space-y-6">
                {/* Page Header adhering to docs/DESIGN.md & docs/admin-course-offerings-ui.jpg */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-hairline">
                    <div>
                        <h1 className="text-2xl font-normal text-ink tracking-tight">Course Offerings</h1>
                        <p className="text-sm text-muted mt-1">
                            Manage term deliveries, assigned faculty, and timetable slots.
                        </p>
                    </div>

                    <div
                        className={`
                            transition-all self-start sm:self-auto
                            ${isCreating
                                ? "opacity-0 pointer-events-none scale-95 duration-150 ease-out"
                                : "opacity-100 pointer-events-auto scale-100 duration-400 ease-in-out delay-150"
                            }
                        `}
                    >
                        <CreateSomethingButton
                            label="Create Course Offering"
                            size="md"
                            onClick={() => setIsCreating(true)}
                        />
                    </div>
                </div>

                {/* Smooth Animated Create Course Offering Form Card */}
                <div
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
                                pt-2 pb-6 transition-opacity
                                ${isCreating ? "opacity-100 duration-500" : "opacity-0 duration-500"}
                            `}
                        >
                            <CreateOfferingCard
                                onCancel={() => setIsCreating(false)}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}
