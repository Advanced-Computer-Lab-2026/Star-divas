"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton, { secondaryButtonClasses } from "@/components/ui/secondaryButton";
import StatusBadge from "@/components/ui/statusBadge";
import TextField from "@/components/ui/textField";
import type { AdvisingRulesView } from "@/types/advisingRules.types";
import { humanizeLabel } from "@/utils/format.utils";

const REMOVAL_REASONS = [
  { value: "firstMakeup", label: "First makeup" },
  { value: "secondMakeup", label: "Second makeup" },
  { value: "completed157Hours", label: "Completed more than 157 hours" },
  { value: "restrictedCoursePair", label: "Restricted CS, Math, or Physics pair" },
] as const;

async function readJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Request failed");
  return body.data as T;
}

export default function AdvisingRulesScreen({
  studentId,
  backHref,
}: {
  studentId: string;
  backHref: string;
}) {
  const [termId, setTermId] = useState("");
  const [view, setView] = useState<AdvisingRulesView | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [mandatoryCodes, setMandatoryCodes] = useState<string[]>([]);
  const [season, setSeason] = useState<"Winter" | "Spring" | "">("");
  const [companions, setCompanions] = useState<string[]>([]);
  const [removalCourse, setRemovalCourse] = useState("");
  const [removalReason, setRemovalReason] = useState<(typeof REMOVAL_REASONS)[number]["value"]>("firstMakeup");
  const [explanation, setExplanation] = useState("");

  const query = termId ? `?termId=${encodeURIComponent(termId)}` : "";

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    fetch(`/api/advising-students/${encodeURIComponent(studentId)}/rules${query}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then((response) => readJson<AdvisingRulesView>(response))
      .then((data) => {
        if (controller.signal.aborted) return;
        setView(data);
        setMandatoryCodes(data.mandatoryCourses.filter((course) => course.selected).map((course) => course.code));
        setSeason(data.schedule.bachelorProjectSeason ?? "");
        setCompanions(data.companionCourses.map((course) => course.code));
        if (!termId && data.term) setTermId(data.term.id);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Unable to load advising rules");
      });
    return () => controller.abort();
  }, [studentId, query, termId]);

  const coreCount = useMemo(
    () => view?.companionChoices.filter((course) => companions.includes(course.code) && course.kind === "core").length ?? 0,
    [companions, view]
  );
  const humanityCount = useMemo(
    () => view?.companionChoices.filter((course) => companions.includes(course.code) && course.kind === "humanity").length ?? 0,
    [companions, view]
  );

  async function send(url: string, body: unknown, success: string) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(url, {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await readJson<AdvisingRulesView>(response);
      setView(data);
      setMandatoryCodes(data.mandatoryCourses.filter((course) => course.selected).map((course) => course.code));
      setSeason(data.schedule.bachelorProjectSeason ?? "");
      setCompanions(data.companionCourses.map((course) => course.code));
      setMessage(success);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function requestRemoval() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/advising-students/${encodeURIComponent(studentId)}/rules/removal-requests`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ termId: view?.term?.id, courseCode: removalCourse, reason: removalReason, explanation }),
        }
      );
      const data = await readJson<AdvisingRulesView>(response);
      setView(data);
      setExplanation("");
      setMessage("Removal request submitted.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell>
      <PageHeader
        kicker={`Advising rules · ${studentId}`}
        title={view?.student.fullName || "Schedule rules"}
        description="Credit allowance, bachelor project, mandatory courses, eligible courses, and draft validation."
        actions={
          <Link href={backHref} className={secondaryButtonClasses({ size: "sm" })}>
            Back to student
          </Link>
        }
      />
      <div className="space-y-section py-section">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}
        {!view && !error ? <Alert>Loading advising rules…</Alert> : null}
        {view ? (
          <>
            <section className="space-y-4" aria-labelledby="rules-summary-heading">
              <SectionHeading id="rules-summary-heading" title="Advising reason and allowance" description={view.allowance.explanation} />
              {view.terms.length > 0 ? (
                <DropDown label="Academic term" value={termId} onChange={(event) => setTermId(event.target.value)}>
                  {view.terms.map((term) => (
                    <option key={term.id} value={term.id}>{`${term.season} ${term.academicYear}`}</option>
                  ))}
                </DropDown>
              ) : null}
              <dl className="grid gap-4 rounded-md border border-hairline bg-canvas p-6 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Advising reason", humanizeLabel(view.student.advisingReason)],
                  ["Credit-hour allowance", view.allowance.hours === null ? "Unavailable" : `${view.allowance.hours} hours`],
                  ["Schedule status", humanizeLabel(view.schedule.status ?? "notStarted")],
                  ["Workflow status", humanizeLabel(view.schedule.workflowStatus)],
                  ["Bachelor project", view.bachelorEligibility.eligible ? "Eligible" : "Not eligible"],
                  ["GPA", view.student.gpa ?? "—"],
                  ["Current semester", view.student.currentSemester ?? "—"],
                  ["Completed hours", view.student.completedHours],
                ].map(([label, value]) => (
                  <div key={String(label)}>
                    <dt className="text-caption text-muted">{label}</dt>
                    <dd className="mt-1 text-sm font-medium text-ink">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-body">{view.bachelorEligibility.explanation}</p>
              {view.allowance.probation ? <StatusBadge tone="error">Probation allowance cannot be increased</StatusBadge> : null}
            </section>

            <section className="space-y-4" aria-labelledby="bachelor-heading">
              <SectionHeading
                id="bachelor-heading"
                title="Bachelor project"
                description="Eligible students can take the project in Winter or Spring, with at most two core courses and two humanities. Those courses are extra hours."
              />
              {!view.bachelorEligibility.eligible ? (
                <EmptyState>This student cannot be registered for the bachelor project yet.</EmptyState>
              ) : (
                <div className="space-y-4 rounded-md border border-hairline bg-canvas p-6">
                  <DropDown label="Project season" value={season} disabled={!view.canEdit || busy} onChange={(event) => setSeason(event.target.value as "Winter" | "Spring" | "")}>
                    <option value="">Choose Winter or Spring</option>
                    <option value="Winter">Winter</option>
                    <option value="Spring">Spring</option>
                  </DropDown>
                  <p className="text-sm text-muted">Selected with the project: {coreCount} core, {humanityCount} humanities, {companions.length} of 4.</p>
                  <div className="max-h-64 space-y-2 overflow-y-auto rounded-sm border border-hairline p-3">
                    {view.companionChoices.map((course) => (
                      <label key={course.code} className="flex min-h-11 items-center gap-3 text-sm text-ink">
                        <input
                          type="checkbox"
                          className="h-4 w-4"
                          checked={companions.includes(course.code)}
                          disabled={!view.canEdit || busy}
                          onChange={(event) => {
                            setCompanions((current) =>
                              event.target.checked
                                ? [...current, course.code]
                                : current.filter((code) => code !== course.code)
                            );
                          }}
                        />
                        <span>{`${course.code} · ${course.title} · ${course.kind} · ${course.creditHours ?? "—"} hours`}</span>
                      </label>
                    ))}
                  </div>
                  {view.canEdit ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      {view.schedule.hasBachelorProject ? (
                        <SecondaryButton
                          disabled={busy}
                          onClick={() => send(
                            `/api/advising-students/${encodeURIComponent(studentId)}/rules/bachelor-project`,
                            { termId: view.term?.id, remove: true },
                            "Bachelor project removed from the draft."
                          )}
                        >
                          Remove project
                        </SecondaryButton>
                      ) : null}
                      <CreateSomethingButton
                        showIcon={false}
                        label={busy ? "Saving…" : "Add bachelor project"}
                        disabled={busy || !season}
                        onClick={() => send(
                          `/api/advising-students/${encodeURIComponent(studentId)}/rules/bachelor-project`,
                          { termId: view.term?.id, season, companionCodes: companions },
                          "Bachelor project saved on the draft."
                        )}
                      />
                    </div>
                  ) : null}
                </div>
              )}
            </section>

            <section className="space-y-4" aria-labelledby="mandatory-heading">
              <SectionHeading
                id="mandatory-heading"
                title="Mandatory courses"
                description={`Selected mandatory courses use ${view.schedule.mandatoryHours} hours. ${view.schedule.remainingHours === null ? "Remaining hours are unavailable." : `${view.schedule.remainingHours} hours remain.`} ${view.schedule.hoursBlocked ? "No other course may be added without approved extra hours." : ""}`}
              />
              {view.mandatoryCourses.length === 0 ? <EmptyState>No failed or unattended courses are still mandatory.</EmptyState> : (
                <div className="space-y-3 rounded-md border border-hairline bg-canvas p-6">
                  {view.mandatoryCourses.map((course) => (
                    <label key={course.code} className="flex min-h-11 items-start gap-3 text-sm text-ink">
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4"
                        checked={mandatoryCodes.includes(course.code)}
                        disabled={!view.canEdit || busy}
                        onChange={(event) => {
                          setMandatoryCodes((current) =>
                            event.target.checked ? [...current, course.code] : current.filter((code) => code !== course.code)
                          );
                        }}
                      />
                      <span>
                        <span className="font-medium">{course.code}</span> · {course.title} · {course.creditHours ?? "—"} hours
                        <span className="mt-1 block text-muted">{course.reasons?.map(humanizeLabel).join(", ")}{course.removalPending ? " · Removal pending" : ""}</span>
                      </span>
                    </label>
                  ))}
                  {view.canEdit ? (
                    <div className="flex justify-end">
                      <CreateSomethingButton
                        showIcon={false}
                        label={busy ? "Saving…" : "Save mandatory courses"}
                        disabled={busy}
                        onClick={() => send(
                          `/api/advising-students/${encodeURIComponent(studentId)}/rules/mandatory`,
                          { termId: view.term?.id, courseCodes: mandatoryCodes },
                          "Mandatory courses saved on the draft."
                        )}
                      />
                    </div>
                  ) : null}
                </div>
              )}
              {view.canRequestRemoval ? (
                <form
                  className="space-y-4 rounded-md border border-hairline bg-surface-soft p-6"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void requestRemoval();
                  }}
                >
                  <SectionHeading level="h3" title="Request a mandatory-course removal" description="An Advisor submits the reason. A Coordinator approves or rejects it." />
                  <DropDown label="Mandatory course" value={removalCourse} onChange={(event) => setRemovalCourse(event.target.value)}>
                    <option value="">Choose a course</option>
                    {view.mandatoryCourses.map((course) => (
                      <option key={course.code} value={course.code}>{`${course.code} · ${course.title}`}</option>
                    ))}
                  </DropDown>
                  <DropDown label="Reason" value={removalReason} onChange={(event) => setRemovalReason(event.target.value as typeof removalReason)}>
                    {REMOVAL_REASONS.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                  </DropDown>
                  <label className="block text-sm text-ink">
                    Explanation
                    <textarea
                      required
                      minLength={3}
                      value={explanation}
                      onChange={(event) => setExplanation(event.target.value)}
                      className="mt-2 min-h-24 w-full rounded-sm border border-hairline bg-canvas px-4 py-3 text-sm text-ink"
                    />
                  </label>
                  <div className="flex justify-end">
                    <SecondaryButton type="submit" disabled={busy || !removalCourse || explanation.trim().length < 3}>Submit removal request</SecondaryButton>
                  </div>
                </form>
              ) : null}
            </section>

            <section className="space-y-4" aria-labelledby="eligible-heading">
              <SectionHeading id="eligible-heading" title="Eligible courses" description="Other courses this student can take this term. Completed courses, unmet prerequisites, and courses without a published offering are excluded." />
              {view.schedule.hoursBlocked ? <Alert tone="info">Mandatory courses already use the full allowance. Another course needs approved extra hours.</Alert> : null}
              {view.eligibleCourses.length === 0 ? <EmptyState>No other courses are eligible for this term.</EmptyState> : (
                <div className="overflow-x-auto rounded-md border border-hairline">
                  <table className="w-full border-collapse text-left text-sm">
                    <caption className="sr-only">Eligible non-mandatory courses</caption>
                    <thead className="bg-surface-soft text-muted">
                      <tr>{["Course", "Title", "Semester", "Hours", "Prerequisites"].map((label) => <th key={label} scope="col" className="px-4 py-3 font-medium">{label}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {view.eligibleCourses.map((course) => (
                        <tr key={course.code}>
                          <td className="px-4 py-3 font-medium text-ink">{course.code}</td>
                          <td className="px-4 py-3 text-body">{course.title}</td>
                          <td className="px-4 py-3 text-body">{course.semester ?? "—"}</td>
                          <td className="px-4 py-3 text-body">{course.creditHours ?? "—"}</td>
                          <td className="px-4 py-3 text-body">{course.prerequisites?.length ? course.prerequisites.join(", ") : "None"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="space-y-4" aria-labelledby="validation-heading">
              <SectionHeading id="validation-heading" title="Draft validation" description="Every issue below has to be clear before the schedule can be processed." />
              {!view.schedule.id ? <EmptyState>Save mandatory courses or the bachelor project to open a draft.</EmptyState> : view.validation.isValid ? (
                <Alert tone="success">This draft has no validation issues.</Alert>
              ) : (
                <ul className="space-y-2 rounded-md border border-hairline bg-canvas p-6">
                  {view.validation.issues.map((issue) => (
                    <li key={`${issue.code}-${issue.message}`} className="text-sm text-ink">
                      <StatusBadge tone="error">{humanizeLabel(issue.code)}</StatusBadge>
                      <span className="ml-2">{issue.message}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </div>
    </PageShell>
  );
}
