import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import AdvisingChatPanel from "@/components/advising-chat/advisingChatPanel";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import Alert from "@/components/ui/alert";
import { LOGIN_PATH, ROLE_HOME_PATHS } from "@/constants/auth";
import { getActorFromSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { advisingChatService, toChatActor } from "@/services/advisingChat.runtime";
import { AdvisingChatError } from "@/services/advisingChat.service";
import { chatObjectIdSchema, chatStudentIdSchema } from "@/validators/advisingChat.validator";

export const metadata: Metadata = { title: "Student advising chat" };

export default async function AdvisingStudentChatPage({ params, searchParams }: {
  params: Promise<{ studentId: string }>;
  searchParams: Promise<{ termId?: string | string[] }>;
}) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const actor = token ? await getActorFromSessionToken(token) : null;
  if (!actor) redirect(LOGIN_PATH);
  if (actor.role !== "advisor" && actor.role !== "coordinator") redirect(ROLE_HOME_PATHS[actor.role]);

  const [{ studentId }, { termId: rawTermId }] = await Promise.all([params, searchParams]);
  if (!chatStudentIdSchema.safeParse(studentId).success) notFound();
  const initialTermId = chatObjectIdSchema.safeParse(rawTermId).data;
  const studentBase = actor.role === "coordinator" ? "/coordinator/students" : "/advisor/students";
  const backHref = `${studentBase}/${encodeURIComponent(studentId)}${initialTermId ? `?term=${encodeURIComponent(initialTermId)}` : ""}`;
  let studentName: string;
  try {
    studentName = await advisingChatService.inspectStudent(toChatActor(actor), studentId);
  } catch (error) {
    if (!(error instanceof AdvisingChatError)) throw error;
    return (
      <PageShell>
        <PageHeader title="Student conversation" back={{ href: studentBase, label: "Back to students" }} />
        <Alert tone="error" className="mt-6">{error.message}</Alert>
      </PageShell>
    );
  }
  return (
    <PageShell>
      <PageHeader title="Student conversation" kicker={`${studentName} · ${studentId}`}
        back={{ href: backHref, label: "Back to student details" }} />
      <div className="pt-6">
        <AdvisingChatPanel studentId={studentId} initialTermId={initialTermId} />
      </div>
    </PageShell>
  );
}
