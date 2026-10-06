import type { Metadata } from "next";
import { cookies } from "next/headers";
import AcademicHistoryView from "@/components/academic-history/academicHistoryView";
import { DEMO_STUDENT_ID } from "@/data/mockAcademicHistory";
import {
  getActorFromSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const metadata: Metadata = {
  title: "Academic History",
};

export default async function StudentAcademicHistoryPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  const studentId =
    actor?.role === "advisingStudent" && actor.studentId
      ? actor.studentId
      : process.env.NODE_ENV === "development"
        ? DEMO_STUDENT_ID
        : null;

  if (!studentId) {
    return (
      <main className="min-h-screen bg-canvas px-4 py-section text-ink sm:px-6">
        <div className="mx-auto max-w-[1280px] rounded-md border border-hairline bg-surface-soft p-6">
          <h1 className="text-2xl font-normal text-ink">Academic history</h1>
          <p role="alert" className="mt-2 text-sm text-error">
            Sign in with an advising-student account to view academic history.
          </p>
        </div>
      </main>
    );
  }

  return <AcademicHistoryView studentId={studentId} />;
}
