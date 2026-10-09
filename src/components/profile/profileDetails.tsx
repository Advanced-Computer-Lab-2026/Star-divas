import React, { type ReactNode } from "react";
import SectionHeading from "@/components/shared/sectionHeading";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import { USER_ROLE_LABELS } from "@/constants";
import type { AssignedAdvisor, ProfileResponse, ProfileSchedule } from "@/types/profile.types";

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0">
    <dt className="text-caption text-muted">{label}</dt>
    <dd className="mt-1 break-words text-sm font-medium text-ink">{children ?? "Not recorded"}</dd>
  </div>;
}

function ScheduleSummary({ schedule }: { schedule: ProfileSchedule }) {
  if (schedule.state === "noCurrentTerm") return <EmptyState>No academic term is currently active.</EmptyState>;
  if (schedule.state === "ambiguousTerm") return <Alert tone="info">More than one academic term is active. Contact the scheduling team to confirm your current term.</Alert>;
  if (schedule.state === "missingStudentId") return <Alert tone="info">Your student ID has not been recorded. Contact university administration to complete your details.</Alert>;
  return <div className="rounded-md border border-hairline bg-surface-soft p-6">
    <dl className="grid gap-4 sm:grid-cols-2">
      <Detail label="Academic term">{schedule.term.season} {schedule.term.academicYear}</Detail>
      <Detail label="Schedule status">
        {schedule.state === "available" ? <WorkflowStatusBadge status={schedule.status} /> : "No schedule assigned"}
      </Detail>
    </dl>
    {schedule.state === "available" && (schedule.status === "draft" || schedule.status === "reopened") &&
      <p className="mt-4 text-sm text-muted">Your timetable will be available once it is ready for student review.</p>}
  </div>;
}

function AdvisorDetails({ advisor }: { advisor: AssignedAdvisor }) {
  if (advisor.state === "unassigned") return <EmptyState title="No advisor assigned">Your coordinator will assign an advisor. Their name and GUC email will appear here.</EmptyState>;
  return <div className="space-y-4">
    {advisor.state === "unavailable" && <Alert tone="info">
      {advisor.reason === "missing"
        ? "Your assigned advisor's details are unavailable. Contact your coordinator to check the assignment."
        : "Your assigned advisor is no longer available for advising. Contact your coordinator about reassignment."}
    </Alert>}
    {advisor.fullName && advisor.email && <dl className="grid gap-4 rounded-md border border-hairline bg-canvas p-6 sm:grid-cols-2">
      <Detail label="Advisor name">{advisor.fullName}</Detail>
      <Detail label="Advisor GUC email">{advisor.email}</Detail>
    </dl>}
  </div>;
}

/** Presentation only: neither academic history nor credentials are required here. */
export default function ProfileDetails({ profile }: { profile: ProfileResponse }) {
  const student = profile.student;
  return <div className="space-y-section py-section">
    <section className="space-y-4" aria-labelledby="profile-identity-heading">
      <SectionHeading id="profile-identity-heading" title="Account details" />
      <dl className="grid gap-4 rounded-md border border-hairline bg-canvas p-6 sm:grid-cols-2 lg:grid-cols-3">
        <Detail label="Full name">{profile.fullName}</Detail>
        <Detail label="GUC email">{profile.email}</Detail>
        <Detail label="Role">{USER_ROLE_LABELS[profile.role]}</Detail>
      </dl>
    </section>
    {student && <>
      <section className="space-y-4" aria-labelledby="profile-student-heading">
        <SectionHeading id="profile-student-heading" title="Student details" />
        <dl className="grid gap-4 rounded-md border border-hairline bg-canvas p-6 sm:grid-cols-2 lg:grid-cols-3">
          <Detail label="Student ID">{student.studentId}</Detail>
          <Detail label="Student type">{USER_ROLE_LABELS[profile.role]}</Detail>
          <Detail label="Major">{student.major ?? "Not declared"}</Detail>
          <Detail label="Current semester">{student.currentSemester}</Detail>
          <Detail label="Academic standing">{student.academicStanding === "good" ? "Good academic standing" : student.academicStanding === "probation" ? "Probation" : null}</Detail>
        </dl>
      </section>
      <section className="space-y-4" aria-labelledby="profile-schedule-heading">
        <SectionHeading id="profile-schedule-heading" title="Current schedule" description="The status recorded for your current academic term." />
        <ScheduleSummary schedule={student.schedule} />
      </section>
      {profile.role === "advisingStudent" && student.advisor && <section className="space-y-4" aria-labelledby="profile-advisor-heading">
        <SectionHeading id="profile-advisor-heading" title="Assigned advisor" />
        <AdvisorDetails advisor={student.advisor} />
      </section>}
    </>}
  </div>;
}
