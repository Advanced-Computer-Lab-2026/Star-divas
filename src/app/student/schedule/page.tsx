/**
 * File overview: Provides the signed-in student's schedule page and forwards an
 * optional selected term to the shared Student Schedule screen.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import StudentScheduleScreen from "@/components/student-schedule/studentScheduleScreen";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { multiWaySwapService } from "@/services/scheduleRequestRuntime.service";

export const metadata: Metadata = { title: "My schedule | GUC Advising" };

export default async function StudentSchedulePage({ searchParams }: {
  searchParams: Promise<{ term?: string | string[] }>;
}) {
  const { term } = await searchParams;
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  const availableTerms = actor?.role === "normalStudent" ? await multiWaySwapService.terms({
    userId: String(actor._id), studentId: actor.studentId, role: actor.role, accountStatus: actor.accountStatus,
  }) : [];
  const requestedTerm = Array.isArray(term) ? term[0] : term;
  // A sole assigned timetable should be visible even when its term is not calendar-current.
  return <StudentScheduleScreen term={requestedTerm ?? (availableTerms.length === 1 ? availableTerms[0].id : undefined)}
    availableTerms={availableTerms} />;
}
