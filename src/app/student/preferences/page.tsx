import type { Metadata } from "next";
import { cookies } from "next/headers";
import PreferencesEditor from "@/components/academic-history/preferencesEditor";
import { DEMO_STUDENT_ID } from "@/data/mockAcademicHistory";
import {
  getActorFromSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const metadata: Metadata = {
  title: "Scheduling Preferences",
};

export default async function StudentPreferencesPage() {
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
          <h1 className="text-2xl font-normal text-ink">
            Scheduling preferences
          </h1>
          <p role="alert" className="mt-2 text-sm text-error">
            Sign in with an advising-student account to edit preferences.
          </p>
        </div>
      </main>
    );
  }

  return <PreferencesEditor studentId={studentId} />;
}
