import type { Metadata } from "next";
import { cookies } from "next/headers";
import AdvisingRulesScreen from "@/components/advising-rules/advisingRulesScreen";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export const metadata: Metadata = { title: "Advising rules" };

export default async function AdvisingRulesPage({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  const base = actor?.role === "coordinator" ? "/coordinator/students" : "/advisor/students";
  return (
    <AdvisingRulesScreen
      studentId={studentId}
      backHref={`${base}/${encodeURIComponent(studentId)}`}
    />
  );
}
