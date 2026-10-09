import type { Metadata } from "next";
import { cookies } from "next/headers";
import AdvisingStudentsOnly from "@/components/academic-history/advisingStudentsOnly";
import TranscriptView from "@/components/academic-history/transcriptView";
import SignInRequired from "@/components/shared/signInRequired";
import { DEMO_STUDENT_ID } from "@/data/mockAcademicHistory";
import {
  getActorFromSessionToken,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export const metadata: Metadata = {
  title: "Transcript",
};

export default async function StudentTranscriptPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;

  if (actor?.role === "advisingStudent" && actor.studentId) {
    return <TranscriptView studentId={actor.studentId} />;
  }

  if (actor) {
    return (
      <AdvisingStudentsOnly
        title="Transcript"
        message="The transcript is available to advising students."
        showScheduleLink={actor.role === "normalStudent"}
      />
    );
  }

  if (process.env.NODE_ENV === "development") {
    return <TranscriptView studentId={DEMO_STUDENT_ID} />;
  }

  return (
    <SignInRequired
      kicker="My academics"
      title="Transcript"
      message="Sign in with an advising-student account to view your transcript."
    />
  );
}
