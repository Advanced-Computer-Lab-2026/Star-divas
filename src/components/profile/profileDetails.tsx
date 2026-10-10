import React, { type ReactNode } from "react";
import WorkflowStatusBadge from "@/components/shared/workflowStatusBadge";
import { STUDENT_TYPE_LABELS } from "@/components/students/studentTypeLabels";
import Alert from "@/components/ui/alert";
import { USER_ROLE_LABELS } from "@/constants";
import type { AssignedAdvisor, ProfileResponse, ProfileSchedule } from "@/types/profile.types";

type CardSurface = "canvas" | "coral" | "cream";

const cardSurfaces: Record<CardSurface, string> = {
  canvas: "border-hairline bg-canvas text-ink",
  coral: "border-signature-coral bg-signature-coral text-on-primary",
  cream: "border-signature-cream bg-signature-cream text-ink",
};

/** Signature color belongs to the whole card, as in the schedule reference. */
function ProfileCard({ id, title, surface = "canvas", children }: {
  id: string; title: string; surface?: CardSurface; children: ReactNode;
}) {
  return <section aria-labelledby={id} className={`min-w-0 space-y-4 rounded-md border p-6 ${cardSurfaces[surface]}`}>
    <h2 id={id} className="text-title-md font-normal">{title}</h2>
    {children}
  </section>;
}

function Detail({ label, children, onCoral = false }: { label: string; children: ReactNode; onCoral?: boolean }) {
  return <div className="min-w-0">
    <dt className={`text-caption ${onCoral ? "text-on-primary" : "text-muted"}`}>{label}</dt>
    <dd className={`mt-1 break-words text-sm font-medium ${onCoral ? "text-on-primary" : "text-ink"}`}>{children ?? "Not recorded"}</dd>
  </div>;
}

function ScheduleSummary({ schedule }: { schedule: ProfileSchedule }) {
  if (schedule.state === "noCurrentTerm") return <p role="status" className="text-sm text-body">No academic term is currently active.</p>;
  if (schedule.state === "ambiguousTerm") return <Alert tone="info">More than one academic term is active. Contact the scheduling team to confirm your current term.</Alert>;
  if (schedule.state === "missingStudentId") return <Alert tone="info">Your student ID has not been recorded. Contact university administration to complete your details.</Alert>;
  return <div className="space-y-4">
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
      <Detail label="Academic term">{schedule.term.season} {schedule.term.academicYear}</Detail>
      <Detail label="Schedule status">
        {schedule.state === "available" ? <WorkflowStatusBadge status={schedule.status} /> : "No schedule assigned"}
      </Detail>
    </dl>
    {schedule.state === "available" && (schedule.status === "draft" || schedule.status === "reopened") &&
      <p className="text-sm text-body">Your timetable will be available once it is ready for student review.</p>}
  </div>;
}

function AdvisorDetails({ advisor }: { advisor: AssignedAdvisor }) {
  if (advisor.state === "unassigned") return <div role="status" className="space-y-2 text-sm">
    <p className="font-medium">No advisor assigned</p>
    <p>Your coordinator will assign an advisor. Their name and GUC email will appear here.</p>
  </div>;
  return <div className="space-y-4">
    {advisor.state === "unavailable" && <Alert tone="info">
      {advisor.reason === "missing"
        ? "Your assigned advisor's details are unavailable. Contact your coordinator to check the assignment."
        : "Your assigned advisor is no longer available for advising. Contact your coordinator about reassignment."}
    </Alert>}
    {advisor.fullName && advisor.email && <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
      <Detail label="Advisor name" onCoral>{advisor.fullName}</Detail>
      <Detail label="Advisor GUC email" onCoral>{advisor.email}</Detail>
    </dl>}
  </div>;
}

/** Presentation only: neither academic history nor credentials are required here. */
export default function ProfileDetails({ profile }: { profile: ProfileResponse }) {
  const student = profile.student;
  const studentType = profile.role === "normalStudent" || profile.role === "advisingStudent"
    ? STUDENT_TYPE_LABELS[profile.role]
    : null;
  return <div className={`grid items-start gap-6 py-section ${student ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : ""}`}>
    <div className="min-w-0 space-y-6">
    <ProfileCard id="profile-identity-heading" title="Account details">
      <dl className="grid gap-4 sm:grid-cols-2">
        <Detail label="Full name">{profile.fullName}</Detail>
        <Detail label="GUC email">{profile.email}</Detail>
        <Detail label="Role">{USER_ROLE_LABELS[profile.role]}</Detail>
      </dl>
    </ProfileCard>
    {student && <ProfileCard id="profile-student-heading" title="Student details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Student ID">{student.studentId}</Detail>
          <Detail label="Student type">{studentType}</Detail>
          <Detail label="Major">{student.major ?? "Not declared"}</Detail>
          <Detail label="Current semester">{student.currentSemester}</Detail>
          <Detail label="Academic standing">{student.academicStanding === "good" ? "Good academic standing" : student.academicStanding === "probation" ? "Probation" : null}</Detail>
        </dl>
    </ProfileCard>}
    </div>
    {student && <aside aria-label="Schedule and advising" className="grid min-w-0 gap-6 sm:grid-cols-2 lg:grid-cols-1">
      {profile.role === "advisingStudent" && student.advisor && <ProfileCard id="profile-advisor-heading" title="Assigned advisor" surface="coral">
        <AdvisorDetails advisor={student.advisor} />
      </ProfileCard>}
      <ProfileCard id="profile-schedule-heading" title="Current schedule" surface="cream">
        <ScheduleSummary schedule={student.schedule} />
      </ProfileCard>
    </aside>}
  </div>;
}
