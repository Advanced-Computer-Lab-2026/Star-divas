"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Alert from "@/components/ui/alert";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import SectionHeading from "@/components/shared/sectionHeading";
import { pickDefaultTerm } from "@/utils/termDates";
import { formatSeason } from "@/utils/format.utils";
import type { AcademicTerm } from "@/types/term.types";
import type { AdvisingScheduleBuilderSnapshot } from "@/types/advisingScheduleBuilder.types";
import ExtraHoursRequestsPanel from "./extraHoursRequestsPanel";

interface AdvisingScheduleBuilderProps {
  studentId: string;
  termId?: string;
  canSubmitExtraHours: boolean;
}

function termLabel(term: AcademicTerm): string {
  return `${formatSeason(term.season)} ${term.academicYear}`;
}

export default function AdvisingScheduleBuilder({ studentId, termId, canSubmitExtraHours }: AdvisingScheduleBuilderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [selectedTermId, setSelectedTermId] = useState(termId ?? "");
  const [termsError, setTermsError] = useState("");
  const [termsLoading, setTermsLoading] = useState(true);
  const [termsReload, setTermsReload] = useState(0);
  const [snapshot, setSnapshot] = useState<AdvisingScheduleBuilderSnapshot | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotError, setSnapshotError] = useState("");
  const [courseToAdd, setCourseToAdd] = useState("");
  const [removingCourse, setRemovingCourse] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [isCreating, setIsCreating] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/terms", { cache: "no-store", credentials: "same-origin" })
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (response.status === 401) {
          window.location.replace("/api/auth/logout");
          return [];
        }
        if (!response.ok || !Array.isArray(result?.data)) {
          throw new Error(result?.error ?? "Unable to load academic terms.");
        }
        return result.data as AcademicTerm[];
      })
      .then((loadedTerms) => {
        if (cancelled) return;
        setTerms(loadedTerms);
        const nextId = loadedTerms.some((term) => term.id === termId)
          ? termId ?? ""
          : loadedTerms.some((term) => term.id === selectedTermId)
            ? selectedTermId
            : pickDefaultTerm(loadedTerms)?.id ?? "";
        setSelectedTermId(nextId);
        if (nextId && nextId !== termId) {
          const params = new URLSearchParams(searchParams.toString());
          params.delete("term");
          params.set("termId", nextId);
          router.replace(`${pathname}?${params.toString()}`, { scroll: false });
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setTermsError(caught instanceof Error ? caught.message : "Unable to load academic terms.");
      })
      .finally(() => {
        if (!cancelled) setTermsLoading(false);
      });
    return () => { cancelled = true; };
  }, [pathname, router, searchParams, selectedTermId, termId, termsReload]);

  useEffect(() => {
    if (!selectedTermId) return;
    let cancelled = false;
    fetch(`/api/advising-schedules/${encodeURIComponent(studentId)}?termId=${encodeURIComponent(selectedTermId)}`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (response.status === 401) {
          window.location.replace("/api/auth/logout");
          return null;
        }
        if (!response.ok || !result?.success || !result.data) {
          throw new Error(result?.error ?? "Unable to load the advising schedule draft.");
        }
        return result.data as AdvisingScheduleBuilderSnapshot;
      })
      .then((data) => {
        if (!cancelled) setSnapshot(data);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setSnapshotError(caught instanceof Error ? caught.message : "Unable to load the advising schedule draft.");
      })
      .finally(() => {
        if (!cancelled) setSnapshotLoading(false);
      });
    return () => { cancelled = true; };
  }, [selectedTermId, studentId, reloadToken]);

  const selectedTerm = useMemo(
    () => terms.find((term) => term.id === selectedTermId),
    [selectedTermId, terms],
  );
  const canEdit = snapshot?.schedule?.status === "draft" || snapshot?.schedule?.status === "reopened";

  function changeTerm(nextId: string) {
    setSelectedTermId(nextId);
    setSnapshot(null);
    setSnapshotLoading(Boolean(nextId));
    setSnapshotError("");
    setActionError("");
    setActionSuccess("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("term");
    params.set("termId", nextId);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  async function mutate(
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body: Record<string, string>,
    successMessage: string,
  ) {
    setActionError("");
    setActionSuccess("");
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        window.location.replace("/api/auth/logout");
        return;
      }
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success || !result.data) {
        throw new Error(result?.error ?? "The schedule change could not be saved.");
      }
      setSnapshot(result.data as AdvisingScheduleBuilderSnapshot);
      setCourseToAdd("");
      setRemovingCourse("");
      setActionSuccess(successMessage);
      window.dispatchEvent(new Event("schedule-updated"));
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "The schedule change could not be saved.");
    }
  }

  async function createDraft() {
    if (!selectedTermId) return;
    setIsCreating(true);
    await mutate(
      `/api/advising-schedules/${encodeURIComponent(studentId)}`,
      "POST",
      { termId: selectedTermId },
      "Draft created. Submitted scheduling preferences are shown below when available.",
    );
    setIsCreating(false);
  }

  async function addCourse() {
    if (!selectedTermId || !courseToAdd) return;
    setIsAdding(true);
    await mutate(
      `/api/advising-schedules/${encodeURIComponent(studentId)}/courses`,
      "POST",
      { termId: selectedTermId, courseCode: courseToAdd },
      `${courseToAdd} added to the draft. Save the incomplete draft at any time and continue later.`,
    );
    setIsAdding(false);
  }

  async function removeCourse() {
    if (!selectedTermId || !removingCourse) return;
    setIsRemoving(true);
    await mutate(
      `/api/advising-schedules/${encodeURIComponent(studentId)}/courses`,
      "DELETE",
      { termId: selectedTermId, courseCode: removingCourse },
      `${removingCourse} removed from the draft and its assigned seats were released.`,
    );
    setIsRemoving(false);
  }

  async function saveDraft() {
    if (!selectedTermId) return;
    setIsSaving(true);
    await mutate(
      `/api/advising-schedules/${encodeURIComponent(studentId)}`,
      "PATCH",
      { termId: selectedTermId },
      "Incomplete draft saved. You can continue editing it later.",
    );
    setIsSaving(false);
  }

  const busy = isCreating || isAdding || isRemoving || isSaving;
  const eligibleCourseOptions = snapshot?.eligibleCourses.map((course) => ({
    label: `${course.code} · ${course.creditHours} hours — ${course.title}`,
    value: course.code,
  })) ?? [];

  return (
    <section aria-labelledby="schedule-builder-heading" className="space-y-4">
      <SectionHeading
        id="schedule-builder-heading"
        title="Advising schedule draft"
        description="Create or continue a term draft, choose eligible non-mandatory courses, and keep an incomplete version saved while assigning its meeting slots."
      />
      {termsLoading ? <Alert>Loading academic terms…</Alert> : null}
      {termsError ? (
        <Alert tone="error" title="Academic terms unavailable">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span>{termsError}</span>
            <SecondaryButton size="sm" onClick={() => { setTermsLoading(true); setTermsError(""); setTermsReload((value) => value + 1); }}>Retry</SecondaryButton>
          </div>
        </Alert>
      ) : null}
      {!termsLoading && terms.length === 0 && !termsError ? (
        <EmptyState title="No academic terms">Create an academic term before building an advising schedule.</EmptyState>
      ) : null}
      {terms.length > 0 ? (
        <div className="max-w-xl">
          <DropDown
            label="Academic term"
            options={terms.map((term) => ({ label: termLabel(term), value: term.id }))}
            value={selectedTermId}
            onChange={(event) => changeTerm(event.target.value)}
            disabled={busy}
          />
        </div>
      ) : null}
      {snapshotLoading ? <Alert>Loading the selected-term schedule draft…</Alert> : null}
      {snapshotError ? (
        <Alert tone="error" title="Unable to load schedule draft">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span>{snapshotError}</span>
            <SecondaryButton size="sm" onClick={() => { setSnapshotLoading(true); setSnapshotError(""); setReloadToken((value) => value + 1); }}>Retry</SecondaryButton>
          </div>
        </Alert>
      ) : null}
      {actionError ? <Alert tone="error">{actionError}</Alert> : null}
      {actionSuccess ? <Alert tone="success">{actionSuccess}</Alert> : null}
      {snapshot && selectedTerm ? (
        <>
          <div className="rounded-md border border-hairline bg-surface-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-body">
                {snapshot.schedule
                  ? `Draft status: ${snapshot.schedule.status === "reopened" ? "Reopened" : snapshot.schedule.status}`
                  : "No draft has been created for this term."}
              </p>
              {!snapshot.schedule ? (
                <SecondaryButton size="sm" onClick={createDraft} disabled={busy || snapshotLoading}>
                  {isCreating ? "Creating draft…" : "Create open draft"}
                </SecondaryButton>
              ) : canEdit ? (
                <SecondaryButton size="sm" onClick={saveDraft} disabled={busy || snapshotLoading}>
                  {isSaving ? "Saving draft…" : "Save incomplete draft"}
                </SecondaryButton>
              ) : null}
            </div>
            <p className="mt-2 text-sm text-muted">
              {snapshot.schedule
                ? `${snapshot.schedule.selectedCourses.length} selected course${snapshot.schedule.selectedCourses.length === 1 ? "" : "s"} · ${snapshot.schedule.assignedSlots.length} meeting slot${snapshot.schedule.assignedSlots.length === 1 ? "" : "s"} assigned`
                : "Scheduling preferences are optional and do not block draft creation. Submitted preferences appear in the panel below."}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Selected hours", snapshot.hours.selected],
              ["Allowed hours", snapshot.hours.allowed],
              ["Approved extra hours", snapshot.hours.extra],
              ["Remaining hours", snapshot.hours.remaining],
            ].map(([label, amount]) => (
              <div key={label} className="rounded-md border border-hairline bg-canvas p-4">
                <p className="text-sm text-muted">{label}</p>
                <p className="mt-1 text-title-md font-normal text-ink">{amount}</p>
              </div>
            ))}
          </div>

          {snapshot.schedule && canEdit ? (
            <div className="rounded-md border border-hairline bg-canvas p-4">
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
                <DropDown
                  label="Eligible non-mandatory course"
                  placeholder="Choose an eligible course"
                  options={eligibleCourseOptions}
                  value={courseToAdd}
                  onChange={(event) => setCourseToAdd(event.target.value)}
                  disabled={busy}
                />
                <SecondaryButton size="sm" onClick={addCourse} disabled={busy || !courseToAdd}>
                  {isAdding ? "Adding course…" : "Add to draft"}
                </SecondaryButton>
              </div>
              {eligibleCourseOptions.length === 0 ? (
                <p className="mt-3 text-sm text-muted">
                  No other non-mandatory courses currently meet the term, progression, prerequisite, and published-offering rules.
                </p>
              ) : null}
              {snapshot.schedule.selectedCourseDetails.length > 0 ? (
                <ul aria-label="Selected draft courses" className="mt-4 divide-y divide-hairline">
                  {snapshot.schedule.selectedCourseDetails.map((course) => {
                    const mandatory = snapshot.mandatoryCourseCodes.includes(course.code);
                    return (
                      <li key={course.code} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div>
                          <p className="text-sm font-medium text-ink">{course.code} · {course.title}</p>
                          <p className="text-sm text-muted">{course.creditHours} credit hours{mandatory ? " · mandatory" : ""}</p>
                        </div>
                        {!mandatory ? (
                          removingCourse === course.code ? (
                            <div className="flex flex-wrap gap-2">
                              <SecondaryButton size="sm" onClick={() => setRemovingCourse("")} disabled={busy}>Cancel</SecondaryButton>
                              <SecondaryButton size="sm" tone="danger" onClick={removeCourse} disabled={busy}>
                                {isRemoving ? "Removing…" : "Confirm removal"}
                              </SecondaryButton>
                            </div>
                          ) : (
                            <SecondaryButton size="sm" onClick={() => setRemovingCourse(course.code)} disabled={busy}>
                              Remove course
                            </SecondaryButton>
                          )
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-4 text-sm text-muted">No courses selected yet. An incomplete draft can still be saved.</p>
              )}
            </div>
          ) : snapshot.schedule ? (
            <Alert tone="info">
              This schedule is {snapshot.schedule.status === "processed" ? "processed" : "ready for student review"} and read-only. Reopen it before making changes.
            </Alert>
          ) : null}
          {snapshot.schedule ? (
            <ExtraHoursRequestsPanel
              studentId={studentId}
              termId={selectedTermId}
              courses={snapshot.extraHoursCourses}
              probation={snapshot.hours.probation}
              graduatingWithinOneYear={snapshot.hours.graduatingWithinOneYear}
              canRequest={Boolean(canEdit) && canSubmitExtraHours}
              isAdvisor={canSubmitExtraHours}
            />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
