import type { Metadata } from "next";
import { cookies } from "next/headers";
import AdvisingStudentsOnly from "@/components/academic-history/advisingStudentsOnly";
import PreferencesEditor from "@/components/academic-history/preferencesEditor";
import SignInRequired from "@/components/shared/signInRequired";
import { DEMO_STUDENT_ID } from "@/data/mockAcademicHistory";
import {
  getActorFromSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const metadata: Metadata = {
  title: "Scheduling preferences",
};

export default async function StudentPreferencesPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;

  if (actor?.role === "advisingStudent" && actor.studentId) {
    return <PreferencesEditor studentId={actor.studentId} />;
  }

  if (actor) {
    return (
      <AdvisingStudentsOnly
        title="Scheduling preferences"
        message="Scheduling preferences are available to advising students."
        showScheduleLink={actor.role === "normalStudent"}
      />
    );
  }

  if (process.env.NODE_ENV === "development") {
    return <PreferencesEditor studentId={DEMO_STUDENT_ID} />;
  }

  return (
    <SignInRequired
      kicker="My academics"
      title="Scheduling preferences"
      message="Sign in with an advising-student account to edit preferences."
    />
  );
}
