import type { Metadata } from "next";
import StaffPreferencesPanel from "@/components/academic-history/staffPreferencesPanel";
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

  return (
    <StudentScheduleScreen studentId={studentId} term={termId} termParam="termId">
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
