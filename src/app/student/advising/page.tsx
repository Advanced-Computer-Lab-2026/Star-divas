import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import OfficeHoursPanel from "@/components/advising-booking/officeHoursPanel";
import AdvisingChatPanel from "@/components/advising-chat/advisingChatPanel";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import { ROLE_HOME_PATHS } from "@/constants/auth";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export const metadata: Metadata = { title: "Meet your advisor" };

export default async function StudentAdvisingPage() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  if (!actor) redirect("/login");
  if (actor.role !== "advisingStudent" || !actor.studentId) redirect(ROLE_HOME_PATHS[actor.role]);

  return (
    <PageShell>
      <PageHeader title="Meet your advisor" description="Book office hours or continue your advising conversation." />
      <div className="space-y-section pt-6">
        <OfficeHoursPanel mode="student" />
        <AdvisingChatPanel studentId={actor.studentId} />
      </div>
    </PageShell>
  );
}
