import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import Alert from "@/components/ui/alert";
import { ROLE_HOME_PATHS, USER_ROLE_LABELS } from "@/constants";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Home",
};

/** Sends each signed-in role to its workspace; roles without one yet see a welcome page. */
export default async function HomePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  // If not logged in, redirect to course offerings for testing instead of logout
  if (!actor) redirect("/admin/course-offerings");

  const home = ROLE_HOME_PATHS[actor.role];
  if (home !== "/") redirect(home);

  return (
    <PageShell>
      <PageHeader
        kicker={USER_ROLE_LABELS[actor.role]}
        title={`Welcome, ${actor.fullName}`}
        description={actor.email}
      />
      <section className="py-section">
        <Alert tone="neutral">
          You are logged in. Your schedule and requests will appear here once they are published.
        </Alert>
      </section>
    </PageShell>
  );
}
