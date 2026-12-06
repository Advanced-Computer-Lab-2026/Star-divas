import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import OfficeHoursPanel from "@/components/advising-booking/officeHoursPanel";
import AdvisorChatInboxPanel from "@/components/advising-chat/advisorChatInboxPanel";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import { ROLE_HOME_PATHS } from "@/constants/auth";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export const metadata: Metadata = { title: "Office hours" };

export default async function AdvisorOfficeHoursPage() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  if (!actor) redirect("/login");
  if (actor.role !== "advisor") redirect(ROLE_HOME_PATHS[actor.role]);

  return (
    <PageShell>
      <PageHeader title="Office hours" />
      <div className="space-y-section pt-6">
        <OfficeHoursPanel mode="advisor" />
        <AdvisorChatInboxPanel />
      </div>
    </PageShell>
  );
}
