import type { Metadata } from "next";
import { cookies } from "next/headers";
import PreferencesEditor from "@/components/academic-history/preferencesEditor";
import SignInRequired from "@/components/shared/signInRequired";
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
      <SignInRequired
        kicker="My schedule"
        title="Scheduling preferences"
        message="Sign in with an advising-student account to edit preferences."
      />
    );
  }

  return <PreferencesEditor studentId={studentId} />;
}
