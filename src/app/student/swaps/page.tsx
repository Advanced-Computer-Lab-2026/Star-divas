import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { ROLE_HOME_PATHS } from "@/constants";
import MultiWaySwapWorkspace from "@/components/student-schedule/multiWaySwapWorkspace";

export const metadata: Metadata = { title: "Switch groups | GUC Advising" };

export default async function StudentSwapsPage({ searchParams }: {
  searchParams: Promise<{ term?: string | string[] }>;
}) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  if (!actor) redirect("/login");
  if (actor.role !== "normalStudent") redirect(ROLE_HOME_PATHS[actor.role]);
  const { term } = await searchParams;
  return <MultiWaySwapWorkspace initialTerm={Array.isArray(term) ? term[0] : term} />;
}
