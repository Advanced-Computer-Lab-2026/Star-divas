"use client";

import { useEffect, useMemo, useState } from "react";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import { CreateSomethingButton } from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import StatusBadge, { type StatusBadgeTone } from "@/components/ui/statusBadge";
import type { AdvisingRulesView } from "@/types/advisingRules.types";
import { cx } from "@/utils/classNames";
import { humanizeLabel } from "@/utils/format.utils";

function statusTone(status: string | null): StatusBadgeTone {
  if (status === "processed") return "success";
  if (status === "readyForStudentReview" || status === "readyToProcess" || status === "awaitingPaymentChoice") return "info";
  if (status === "reopened" || status === "pendingApproval" || status === "changeRequestPending") return "error";
  return "neutral";
}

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
    fetch(`/api/advising-students/${encodeURIComponent(studentId)}/rules${query}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then((response) => readJson<AdvisingRulesView>(response))
      .then((data) => {
        if (controller.signal.aborted) return;
        setError("");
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
        back={{ href: backHref }}
      />
      <div className="space-y-section py-section">
        {error ? <Alert tone="error">{error}</Alert> : null}
        {message ? <Alert tone="success">{message}</Alert> : null}
        {!view && !error ? <Alert>Loading advising rules…</Alert> : null}
        {view ? (
          <>
            <section className="space-y-4" aria-labelledby="rules-summary-heading">
              <SectionHeading
                id="rules-summary-heading"
                title="Advising reason and allowance"
                description={view.allowance.explanation}
                actions={
                  view.terms.length > 0 ? (
                    <div className="w-52">
                      <DropDown label="Academic term" value={termId} onChange={(event) => setTermId(event.target.value)}>
                        {view.terms.map((term) => (
                          <option key={term.id} value={term.id}>{`${term.season} ${term.academicYear}`}</option>
                        ))}
                      </DropDown>
                    </div>
                  ) : undefined
                }
              />
              <div className="overflow-hidden rounded-xl border border-hairline bg-canvas shadow-[var(--shadow-card)]">
                <dl className="grid gap-6 p-6 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-caption text-muted">Advising reason</dt>
                    <dd className="mt-1.5 text-sm font-medium text-ink">{humanizeLabel(view.student.advisingReason)}</dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">Credit-hour allowance</dt>
                    <dd className="mt-1.5 text-sm font-semibold tabular-nums text-ink">
                      {view.allowance.hours === null ? "Unavailable" : `${view.allowance.hours} hours`}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">Schedule status</dt>
                    <dd className="mt-1.5">
                      <StatusBadge dot tone={statusTone(view.schedule.status)}>
                        {humanizeLabel(view.schedule.status ?? "notStarted")}
                      </StatusBadge>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">Workflow status</dt>
                    <dd className="mt-1.5">
                      <StatusBadge dot tone={statusTone(view.schedule.workflowStatus)}>
                        {humanizeLabel(view.schedule.workflowStatus)}
                      </StatusBadge>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">Bachelor project</dt>
                    <dd className="mt-1.5">
                      <StatusBadge dot tone={view.bachelorEligibility.eligible ? "success" : "neutral"}>
                        {view.bachelorEligibility.eligible ? "Eligible" : "Not eligible"}
                      </StatusBadge>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">GPA</dt>
                    <dd className="mt-1.5 text-sm font-medium tabular-nums text-ink">
                      {typeof view.student.gpa === "number" ? view.student.gpa.toFixed(2) : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">Current semester</dt>
                    <dd className="mt-1.5 text-sm font-medium tabular-nums text-ink">{view.student.currentSemester ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-caption text-muted">Completed hours</dt>
                    <dd className="mt-1.5 text-sm font-medium tabular-nums text-ink">{view.student.completedHours}</dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline bg-surface-soft px-6 py-3.5">
                  <p className="text-sm text-body">{view.bachelorEligibility.explanation}</p>
                  {view.allowance.probation ? <StatusBadge dot tone="error">Probation allowance cannot be increased</StatusBadge> : null}
                </div>
              </div>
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
                <div className="space-y-4 rounded-xl border border-hairline bg-canvas p-6 shadow-[var(--shadow-card)]">
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div className="w-full max-w-xs">
                      <DropDown label="Project season" value={season} disabled={!view.canEdit || busy} onChange={(event) => setSeason(event.target.value as "Winter" | "Spring" | "")}>
                        <option value="">Choose Winter or Spring</option>
                        <option value="Winter">Winter</option>
                        <option value="Spring">Spring</option>
                      </DropDown>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-caption tabular-nums">
                      <StatusBadge tone={coreCount > 2 ? "error" : "neutral"}>{coreCount} / 2 core</StatusBadge>
                      <StatusBadge tone={humanityCount > 2 ? "error" : "neutral"}>{humanityCount} / 2 humanities</StatusBadge>
                      <StatusBadge tone={companions.length > 4 ? "error" : "info"}>{companions.length} / 4 total</StatusBadge>
                    </div>
                  </div>
                  <div className="max-h-72 space-y-2 overflow-y-auto rounded-lg border border-hairline bg-surface-soft/50 p-3">
                    {view.companionChoices.map((course) => {
                      const checked = companions.includes(course.code);
                      return (
                        <label
                          key={course.code}
                          className={cx(
                            "flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors duration-[var(--motion-fast)]",
                            checked
                              ? "border-primary/40 bg-primary-container/40 text-ink"
                              : "border-hairline bg-canvas text-ink hover:bg-surface-hover",
                            (!view.canEdit || busy) && "cursor-not-allowed opacity-70"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-3">
                            <input
                              type="checkbox"
                              className="h-4 w-4 shrink-0 accent-primary"
                              checked={checked}
                              disabled={!view.canEdit || busy}
                              onChange={(event) => {
                                setCompanions((current) =>
                                  event.target.checked
                                    ? [...current, course.code]
                                    : current.filter((code) => code !== course.code)
                                );
                              }}
                            />
                            <span className="min-w-0">
                              <span className="font-medium text-ink">{course.code}</span>
                              <span className="ml-2 text-body">{course.title}</span>
                            </span>
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            {course.kind ? (
                              <StatusBadge tone={course.kind === "humanity" ? "info" : "neutral"}>
                                {humanizeLabel(course.kind)}
                              </StatusBadge>
                            ) : null}
                            <span className="text-caption tabular-nums text-muted">
                              {course.creditHours ?? "—"} h
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {view.canEdit ? (
                    <div className="flex flex-wrap justify-end gap-2 pt-1">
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
                count={view.mandatoryCourses.length}
                description="Failed and unattended courses must be selected before other courses and consume the student's credit allowance."
              />
              <dl className="grid gap-3 rounded-xl border border-hairline bg-surface-soft px-6 py-4 sm:grid-cols-3">
                <div>
                  <dt className="text-caption text-muted">Credit allowance</dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums text-ink">
                    {view.allowance.hours === null ? "Unavailable" : `${view.allowance.hours} hours`}
                  </dd>
                </div>
                <div>
                  <dt className="text-caption text-muted">Selected mandatory</dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums text-ink">{view.schedule.mandatoryHours} hours</dd>
                </div>
                <div>
                  <dt className="text-caption text-muted">Remaining after mandatory</dt>
                  <dd className="mt-1 text-base font-semibold tabular-nums text-ink">
                    {view.schedule.remainingHours === null ? "Unavailable" : `${view.schedule.remainingHours} hours`}
                  </dd>
                </div>
              </dl>
              {view.mandatoryCourses.length === 0 ? <EmptyState>No failed or unattended courses are still mandatory.</EmptyState> : (
                <div className="space-y-3 rounded-xl border border-hairline bg-canvas p-6 shadow-[var(--shadow-card)]">
                  <div className="space-y-2">
                    {view.mandatoryCourses.map((course) => {
                      const checked = mandatoryCodes.includes(course.code);
                      return (
                        <label
                          key={course.code}
                          className={cx(
                            "flex min-h-11 cursor-pointer items-start justify-between gap-3 rounded-lg border px-4 py-3 text-sm transition-colors duration-[var(--motion-fast)]",
                            checked
                              ? "border-primary/40 bg-primary-container/40 text-ink"
                              : "border-hairline bg-canvas text-ink hover:bg-surface-hover",
                            (!view.canEdit || busy) && "cursor-not-allowed opacity-70"
                          )}
                        >
                          <span className="flex min-w-0 items-start gap-3">
                            <input
                              type="checkbox"
                              className="mt-1 h-4 w-4 shrink-0 accent-primary"
                              checked={checked}
                              disabled={!view.canEdit || busy}
                              onChange={(event) => {
                                setMandatoryCodes((current) =>
                                  event.target.checked ? [...current, course.code] : current.filter((code) => code !== course.code)
                                );
                              }}
                            />
                            <span className="min-w-0">
                              <span className="font-medium text-ink">{course.code}</span>
                              <span className="ml-2 text-body">{course.title}</span>
                              <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {course.reasons?.map((reason) => (
                                  <StatusBadge key={reason} tone="error">{humanizeLabel(reason)}</StatusBadge>
                                ))}
                                {course.removalPending ? <StatusBadge dot tone="info">Removal pending</StatusBadge> : null}
                              </span>
                            </span>
                          </span>
                          <span className="shrink-0 text-caption tabular-nums text-muted">
                            {course.creditHours ?? "—"} h
                          </span>
                        </label>
                      );
                    })}
                  </div>
                  {view.canEdit ? (
                    <div className="flex justify-end pt-1">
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
                  className="space-y-4 rounded-xl border border-hairline bg-surface-soft p-6"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void requestRemoval();
                  }}
                >
                  <SectionHeading level="h3" title="Request a mandatory-course removal" description="An Advisor submits the reason. A Coordinator approves or rejects it." />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <DropDown label="Mandatory course" value={removalCourse} onChange={(event) => setRemovalCourse(event.target.value)}>
                      <option value="">Choose a course</option>
                      {view.mandatoryCourses.map((course) => (
                        <option key={course.code} value={course.code}>{`${course.code} · ${course.title}`}</option>
                      ))}
                    </DropDown>
                    <DropDown label="Reason" value={removalReason} onChange={(event) => setRemovalReason(event.target.value as typeof removalReason)}>
                      {REMOVAL_REASONS.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                    </DropDown>
                  </div>
                  <label className="block text-sm font-medium text-ink">
                    Explanation
                    <textarea
                      required
                      minLength={3}
                      value={explanation}
                      onChange={(event) => setExplanation(event.target.value)}
                      placeholder="Explain why this mandatory course should be removed or deferred…"
                      className="mt-2 min-h-24 w-full rounded-lg border border-hairline bg-canvas px-4 py-3 text-sm font-normal text-ink placeholder:text-muted focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus-ring"
                    />
                  </label>
                  <div className="flex justify-end">
                    <SecondaryButton type="submit" disabled={busy || !removalCourse || explanation.trim().length < 3}>Submit removal request</SecondaryButton>
                  </div>
                </form>
              ) : null}
            </section>

            <section className="space-y-4" aria-labelledby="eligible-heading">
              <SectionHeading
                id="eligible-heading"
                title="Eligible courses"
                count={view.eligibleCourses.length}
                description="Other courses this student can take this term. Completed courses, unmet prerequisites, and courses without a published offering are excluded."
              />
              {view.schedule.hoursBlocked ? <Alert tone="info">Mandatory courses already use the full allowance. Another course needs approved extra hours.</Alert> : null}
              {view.eligibleCourses.length === 0 ? <EmptyState>No other courses are eligible for this term.</EmptyState> : (
                <div className="overflow-x-auto rounded-xl border border-hairline bg-canvas shadow-[var(--shadow-card)]">
                  <table className="w-full border-collapse text-left text-sm">
                    <caption className="sr-only">Eligible non-mandatory courses</caption>
                    <thead className="bg-surface-soft text-caption uppercase tracking-[0.04em] text-muted">
                      <tr>{["Course", "Title", "Semester", "Hours", "Prerequisites"].map((label) => <th key={label} scope="col" className="px-4 py-3 font-medium">{label}</th>)}</tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {view.eligibleCourses.map((course) => (
                        <tr key={course.code} className="transition-colors duration-[var(--motion-fast)] hover:bg-surface-hover/60">
                          <td className="px-4 py-3 font-medium text-ink">{course.code}</td>
                          <td className="px-4 py-3 text-body">{course.title}</td>
                          <td className="px-4 py-3 tabular-nums text-body">{course.semester ?? "—"}</td>
                          <td className="px-4 py-3 tabular-nums text-body">{course.creditHours ?? "—"}</td>
                          <td className="px-4 py-3 text-body">{course.prerequisites?.length ? course.prerequisites.join(", ") : "None"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="space-y-4" aria-labelledby="validation-heading">
              <SectionHeading
                id="validation-heading"
                title="Draft validation"
                count={view.schedule.id ? view.validation.issues.length : undefined}
                description="Every issue below has to be clear before the schedule can be processed."
              />
              {!view.schedule.id ? <EmptyState>Save mandatory courses or the bachelor project to open a draft.</EmptyState> : view.validation.isValid ? (
                <Alert tone="success">This draft has no validation issues.</Alert>
              ) : (
                <ul className="space-y-2.5 rounded-xl border border-hairline bg-canvas p-5 shadow-[var(--shadow-card)]">
                  {view.validation.issues.map((issue) => (
                    <li
                      key={`${issue.code}-${issue.message}`}
                      className="flex flex-wrap items-center gap-2.5 rounded-lg border border-error-border bg-error-surface/50 px-4 py-3 text-sm text-ink"
                    >
                      <StatusBadge dot tone="error">{humanizeLabel(issue.code)}</StatusBadge>
                      <span>{issue.message}</span>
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
