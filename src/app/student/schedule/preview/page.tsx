/**
 * File overview: Loads the development-only schedule preview from MongoDB
 * through the same repository and service used by the protected schedule API.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { SPACING } from "@/constants";
import StudentScheduleView from "@/components/student-schedule/studentScheduleView";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { ScheduleService } from "@/services/schedule.service";

export const dynamic = "force-dynamic";

const PREVIEW_USER_ID = "68df00000000000000000001";
const PREVIEW_STUDENT_ID = "00-00001";
const PREVIEW_TERM_ID = "68df00000000000000000002";

export default async function SchedulePreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  const schedule = await new ScheduleService(scheduleRepository).getWeeklySchedule(
    {
      userId: PREVIEW_USER_ID,
      studentId: PREVIEW_STUDENT_ID,
      role: "normalStudent",
      accountStatus: "active",
    },
    { term: PREVIEW_TERM_ID },
  );

  return (
    <main className="min-h-screen w-full min-w-0 bg-canvas px-md py-lg font-sans text-body md:px-lg">
      <div className="mx-auto w-full min-w-0 space-y-lg" style={{ maxWidth: `calc(${SPACING.xl} * 40)` }}>
        <aside className="rounded-md bg-signature-cream p-md text-sm text-ink">
          Development preview · Live MongoDB preview data.
          <Link href="/student/schedule" className="ml-sm text-link underline">Open my schedule</Link>
        </aside>
        <StudentScheduleView schedule={schedule} />
      </div>
    </main>
  );
}
