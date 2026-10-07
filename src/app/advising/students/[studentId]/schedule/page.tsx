import type { Metadata } from "next";
import StaffPreferencesPanel from "@/components/academic-history/staffPreferencesPanel";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";

export const metadata: Metadata = {
  title: "Advising Schedule Workspace",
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
    <PageShell>
      <PageHeader
        kicker="Advising student"
        title="Draft schedule workspace"
        description="Review the student's priorities while creating or updating their draft schedule."
      />

      <div className="grid gap-section py-section lg:grid-cols-[minmax(0,7fr)_minmax(320px,5fr)]">
        <section aria-labelledby="draft-heading" className="space-y-3">
          <SectionHeading
            id="draft-heading"
            title="Draft schedule"
            description="Course and slot editing will use this workspace when the draft scheduling requirements are implemented."
          />
          <div className="rounded-md border border-hairline bg-surface-soft p-6 text-sm text-body">
            Preferences remain read-only and never override academic or
            scheduling rules.
          </div>
        </section>

        <StaffPreferencesPanel studentId={studentId} termId={termId} />
      </div>
    </PageShell>
  );
}
