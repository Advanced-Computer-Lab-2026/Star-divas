import type { Metadata } from "next";
import { cookies } from "next/headers";
import AcademicHistoryView from "@/components/academic-history/academicHistoryView";
import AdvisingStudentsOnly from "@/components/academic-history/advisingStudentsOnly";
import SignInRequired from "@/components/shared/signInRequired";
import { DEMO_STUDENT_ID } from "@/data/mockAcademicHistory";
import {
  getActorFromSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const metadata: Metadata = {
  title: "Academic history",
};

export default async function StudentAcademicHistoryPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;

  if (actor?.role === "advisingStudent" && actor.studentId) {
    return <AcademicHistoryView studentId={actor.studentId} />;
  }

  if (actor) {
    return (
      <AdvisingStudentsOnly
        title="Academic history"
        message="Academic history is available to advising students."
        showScheduleLink={actor.role === "normalStudent"}
      />
    );
  }

  if (process.env.NODE_ENV === "development") {
    return <AcademicHistoryView studentId={DEMO_STUDENT_ID} />;
  }

  return (
    <SignInRequired
      kicker="My academics"
      title="Academic history"
      message="Sign in with an advising-student account to view academic history."
    />
  );
}
