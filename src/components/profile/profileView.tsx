"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import PageShell from "@/components/shared/pageShell";
import PageHeader from "@/components/shared/pageHeader";
import Alert from "@/components/ui/alert";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import { LOGIN_PATH, ROLE_HOME_PATHS } from "@/constants";
import type { ProfileResponse } from "@/types/profile.types";
import ProfileCalendarSync from "./profileCalendarSync";
import ProfileCardEditor from "./profileCardEditor";
import { ProfileAcademicDetails, ProfileStudentAside } from "./profileStudentSections";

type LoadState =
  | { status: "loading" }
  | { status: "ready"; profile: ProfileResponse }
  | { status: "error"; message: string; signedOut: boolean };

export default function ProfileView() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/profile/me", {
          credentials: "same-origin", cache: "no-store", signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setState({ status: "error", message: result.error ?? "Unable to load your profile. Please try again.", signedOut: response.status === 401 });
        } else {
          setState({ status: "ready", profile: result.data });
        }
      } catch {
        if (!controller.signal.aborted) setState({ status: "error", message: "Unable to load your profile. Check your connection and try again.", signedOut: false });
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);
  const home = state.status === "ready" ? ROLE_HOME_PATHS[state.profile.role] : null;
  return <PageShell>
    <PageHeader kicker="My account" title="My profile" description="Your photo, bio and university details. Staff can also share an office room and free hours."
      actions={home ? <Link href={home} className={secondaryButtonClasses({ size: "sm" })}>Back to workspace</Link> : null} />
    <div aria-live="polite" aria-busy={state.status === "loading"}>
      {state.status === "loading" && <section className="py-section"><Alert>Loading your profile…</Alert></section>}
      {state.status === "error" && <section className="space-y-4 py-section">
        <Alert tone="error">{state.message}</Alert>
        {state.signedOut
          ? <Link href={LOGIN_PATH} className={secondaryButtonClasses({ size: "sm" })}>Sign in</Link>
          : <SecondaryButton size="sm" onClick={() => { setState({ status: "loading" }); setAttempt(value => value + 1); }}>Retry</SecondaryButton>}
      </section>}
      {state.status === "ready" && <div className="space-y-6 py-section">
        <ProfileCardEditor fullName={state.profile.fullName} email={state.profile.email} role={state.profile.role}
          aside={state.profile.student ? <ProfileStudentAside profile={state.profile} /> : null}>
          {state.profile.student ? <ProfileAcademicDetails profile={state.profile} /> : null}
        </ProfileCardEditor>
      </div>}
      {state.status === "ready" && (state.profile.role === "normalStudent" || state.profile.role === "advisingStudent")
        && <div className="pb-section"><ProfileCalendarSync /></div>}
    </div>
  </PageShell>;
}
