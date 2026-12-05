"use client";

/**
 * Student sections rendered inside the editable profile card (no extra cards):
 * academic details (left column), and the current-term schedule plus the
 * assigned advisor with their office room and free hours (right column).
 * The data and state rules come from GET /api/profile/me (requirements 4 and 15)
 * and match the original wording in profileDetails.tsx.
 */
import React, { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import Alert from "@/components/ui/alert";
import { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import type { ProfileResponse } from "@/types/profile.types";
import type { WeeklySchedule } from "@/types/schedule.types";
import type { AdvisorProfileCard } from "@/types/userProfile.types";
import ProfileAvatar from "./profileAvatar";
import ProfileFreeHours from "./profileFreeHours";

type StudentProfile = Extract<ProfileResponse, { student: object }>;

export function SectionLabel({ children }: { children: ReactNode }) {
    return <h3 className="text-caption font-medium uppercase tracking-wide text-muted">{children}</h3>;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="min-w-0">
            <dt className="text-caption text-muted">{label}</dt>
            <dd className="mt-1 break-words text-base font-medium text-ink">{children ?? "Not recorded"}</dd>
        </div>
    );
}

/** Rendered inside the profile card's view mode. */
export function ProfileAcademicDetails({ profile }: { profile: StudentProfile }) {
    const student = profile.student;
    const standing = student.academicStanding === "good" ? "Good academic standing"
        : student.academicStanding === "probation" ? "Probation" : null;
    return (
        <div className="space-y-3">
            <SectionLabel>Academic details</SectionLabel>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                <Fact label="Student ID">{student.studentId}</Fact>
                <Fact label="Major">{student.major ?? "Not declared"}</Fact>
                <Fact label="Current semester">{student.currentSemester}</Fact>
                <Fact label="Academic standing">{standing}</Fact>
            </dl>
        </div>
    );
}

function Section({ id, title, icon, children }: { id: string; title: string; icon: ReactNode; children: ReactNode }) {
    return (
        <section aria-labelledby={id} className="min-w-0 space-y-3">
            <h3 id={id} className="flex items-center gap-2 text-caption font-medium uppercase tracking-wide text-muted">
                <span aria-hidden="true" className="text-primary">{icon}</span>
                {title}
            </h3>
            {children}
        </section>
    );
}

function AdvisorPanel({ advisor }: { advisor: NonNullable<StudentProfile["student"]["advisor"]> }) {
    const [card, setCard] = useState<AdvisorProfileCard | null>(null);
    useEffect(() => {
        if (advisor.state !== "assigned") return;
        const controller = new AbortController();
        fetch("/api/profile/me/advisor-card", { credentials: "same-origin", cache: "no-store", signal: controller.signal })
            .then(async (response) => {
                const result = await response.json().catch(() => ({}));
                if (!controller.signal.aborted && response.ok) setCard(result.data);
            })
            .catch(() => undefined);
        return () => controller.abort();
    }, [advisor.state]);

    const icon = <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></svg>;

    if (advisor.state === "unassigned") {
        return (
            <Section id="profile-advisor-heading" title="Your advisor" icon={icon}>
                <div role="status" className="space-y-1">
                    <p className="text-base font-medium text-ink">No advisor assigned</p>
                    <p className="text-sm text-body">Your coordinator will assign an advisor. Their name and GUC email will appear here.</p>
                </div>
            </Section>
        );
    }

    const details = card?.state === "available" ? card : null;
    return (
        <Section id="profile-advisor-heading" title="Your advisor" icon={icon}>
            <div className="space-y-4">
                {advisor.state === "unavailable" ? (
                    <Alert tone="info">
                        {advisor.reason === "missing"
                            ? "Your assigned advisor's details are unavailable. Contact your coordinator to check the assignment."
                            : "Your assigned advisor is no longer available for advising. Contact your coordinator about reassignment."}
                    </Alert>
                ) : null}
                {advisor.fullName && advisor.email ? (
                    <div className="flex items-center gap-4">
                        <ProfileAvatar fullName={advisor.fullName} photo={details?.photo ?? null} size={48} />
                        <div className="min-w-0">
                            <p className="truncate text-base font-medium text-ink">{advisor.fullName}</p>
                            <p className="break-all text-sm text-body">{advisor.email}</p>
                        </div>
                    </div>
                ) : null}
                {details?.bio ? <p className="whitespace-pre-line text-sm text-body">{details.bio}</p> : null}
                {advisor.state === "assigned" ? (
                    <dl className="space-y-4">
                        <div className="space-y-1">
                            <dt className="text-caption text-muted">Office room</dt>
                            <dd className="text-base text-ink">{details?.roomNumber ?? <span className="text-muted">Not set yet</span>}</dd>
                        </div>
                        <div className="space-y-2">
                            <dt className="text-caption text-muted">Free hours</dt>
                            <dd><ProfileFreeHours slots={details?.freeHours ?? []} emptyText="Your advisor hasn't added free hours yet." /></dd>
                        </div>
                    </dl>
                ) : null}
                {advisor.state === "assigned" && (
                    <Link href="/student/advising" className={secondaryButtonClasses({ size: "sm" })}>
                        Book office hours or chat
                    </Link>
                )}
            </div>
        </Section>
    );
}

/** Study group, registered load, days off and version, moved here from the schedule page. */
function ScheduleFacts({ termId }: { termId: string }) {
    const [schedule, setSchedule] = useState<WeeklySchedule | null>(null);
    useEffect(() => {
        const controller = new AbortController();
        fetch(`/api/schedules/weekly?term=${encodeURIComponent(termId)}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
            .then(async (response) => {
                const result = await response.json().catch(() => ({}));
                if (!controller.signal.aborted && response.ok) setSchedule(result.data);
            })
            .catch(() => undefined);
        return () => controller.abort();
    }, [termId]);
    if (!schedule) return null;
    const courses = schedule.registeredCourses?.length;
    const hours = schedule.totalRegisteredCreditHours;
    return (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            <Fact label="Study group">{schedule.studyGroup ?? "Not assigned"}</Fact>
            <Fact label="Registered load">{courses !== undefined && hours !== undefined ? `${courses} ${courses === 1 ? "course" : "courses"} · ${hours} hours` : null}</Fact>
            <Fact label="Days off">{schedule.daysOff.length ? schedule.daysOff.join(", ") : "None"}</Fact>
            <Fact label="Schedule version">{schedule.version}</Fact>
        </dl>
    );
}

function SchedulePanel({ schedule }: { schedule: StudentProfile["student"]["schedule"] }) {
    const icon = <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
    let body: ReactNode;
    if (schedule.state === "noCurrentTerm") body = <p role="status" className="text-sm text-body">No academic term is currently active.</p>;
    else if (schedule.state === "ambiguousTerm") body = <Alert tone="info">More than one academic term is active. Contact the scheduling team to confirm your current term.</Alert>;
    else if (schedule.state === "missingStudentId") body = <Alert tone="info">Your student ID has not been recorded. Contact university administration to complete your details.</Alert>;
    else body = (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                    <p className="text-caption text-muted">Academic term</p>
                    <p className="text-base font-medium text-ink">{schedule.term.season} {schedule.term.academicYear}</p>
                </div>
                {schedule.state === "available" ? <WorkflowStatusBadge status={schedule.status} /> : <span className="text-sm text-body">No schedule assigned</span>}
            </div>
            {schedule.state === "available" && (schedule.status === "draft" || schedule.status === "reopened") ? (
                <p className="text-sm text-body">Your timetable will be available once it is ready for student review.</p>
            ) : null}
            {schedule.state === "available" && (schedule.status === "readyForStudentReview" || schedule.status === "processed")
                ? <ScheduleFacts termId={schedule.term.id} /> : null}
        </div>
    );
    return <Section id="profile-schedule-heading" title="Current schedule" icon={icon}>{body}</Section>;
}

/** Right-column sections of the profile card: schedule, then advisor (advising students only). */
export function ProfileStudentAside({ profile }: { profile: StudentProfile }) {
    const { advisor, schedule } = profile.student;
    return (
        <>
            <SchedulePanel schedule={schedule} />
            {profile.role === "advisingStudent" && advisor ? <AdvisorPanel advisor={advisor} /> : null}
        </>
    );
}

export default ProfileStudentAside;
