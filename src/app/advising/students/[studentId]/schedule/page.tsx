import type { Metadata } from "next";
import StaffPreferencesPanel from "@/components/academic-history/staffPreferencesPanel";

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
    <main className="min-h-screen bg-canvas px-4 py-section text-ink sm:px-6">
      <div className="mx-auto max-w-[1280px]">
        <header className="border-b border-hairline pb-6">
          <p className="text-sm font-medium text-muted">Advising student</p>
          <h1 className="mt-2 text-display-md font-normal text-ink">
            Draft schedule workspace
          </h1>
          <p className="mt-2 text-sm text-body">
            Review the student&apos;s priorities while creating or updating
            their draft schedule.
          </p>
        </header>

        <div className="grid gap-section py-section lg:grid-cols-[minmax(0,7fr)_minmax(320px,5fr)]">
          <section aria-labelledby="draft-heading">
            <div className="rounded-md border border-hairline bg-surface-soft p-6">
              <h2
                id="draft-heading"
                className="text-2xl font-normal text-ink"
              >
                Draft schedule
              </h2>
              <p className="mt-2 text-sm text-body">
                Course and slot editing will use this workspace when the draft
                scheduling requirements are implemented. Preferences remain
                read-only and never override academic or scheduling rules.
              </p>
            </div>
          </section>

          <StaffPreferencesPanel studentId={studentId} termId={termId} />
        </div>
      </div>
    </main>
  );
}
