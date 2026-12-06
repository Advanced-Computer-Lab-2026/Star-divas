import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import StaffPreferencesPanel from "@/components/academic-history/staffPreferencesPanel";
import StaffCourseSlotsPanel from "@/components/course-offerings/staffCourseSlotsPanel";
import AdvisingScheduleBuilder from "@/components/student-schedule/advisingScheduleBuilder";
import AutoScheduleGeneratorPanel from "@/components/student-schedule/autoScheduleGeneratorPanel";
import SectionHeading from "@/components/shared/sectionHeading";
import StudentScheduleScreen from "@/components/student-schedule/studentScheduleScreen";

export const metadata: Metadata = {
  title: "Advising schedule workspace",
};

export default async function AdvisingScheduleWorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ termId?: string }>;
}) {
  const [{ studentId }, { termId }] = await Promise.all([
    params,
    searchParams,
  ]);
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  const studentBase = actor?.role === "coordinator" ? "/coordinator/students" : "/advisor/students";
  const backHref = `${studentBase}/${encodeURIComponent(studentId)}${termId ? `?term=${encodeURIComponent(termId)}` : ""}`;

  const canAutoGenerate = actor?.role === "advisor" || actor?.role === "coordinator";

  return (
    <StudentScheduleScreen studentId={studentId} term={termId} termParam="termId" backHref={backHref}>
      {canAutoGenerate ? (
        <AutoScheduleGeneratorPanel studentId={studentId} termId={termId} />
      ) : null}

      <AdvisingScheduleBuilder studentId={studentId} termId={termId} canSubmitExtraHours={actor?.role === "advisor"} />

      <section aria-labelledby="course-slots-heading" className="space-y-4">
        <SectionHeading
          id="course-slots-heading"
          title="Course slots & remaining capacities"
          description="Select a chosen course to inspect its available lecture, tutorial, and lab slots with real-time seat capacities."
        />
        <StaffCourseSlotsPanel
          termId={termId}
          studentId={studentId}
          filterToSelectedDraftCourses
        />
      </section>

      <section aria-labelledby="preferences-heading" className="space-y-4">
        <SectionHeading
          id="preferences-heading"
          title="Scheduling preferences"
          description="Preferences are read-only here and never override academic or scheduling rules."
        />
        <StaffPreferencesPanel studentId={studentId} termId={termId} />
      </section>
    </StudentScheduleScreen>
  );
}
