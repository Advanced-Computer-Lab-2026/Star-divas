"use client";

import { useEffect, useState } from "react";
import { PREFERENCE_KIND_LABELS, PREFERENCE_KINDS, TIMETABLE_DAYS } from "@/constants";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import EmptyState from "@/components/ui/emptyState";
import IconButton, { ArrowIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import TextField from "@/components/ui/textField";
import type {
  PreferencesResponse,
  RankedPreference,
} from "@/types/academicHistory.types";
import type { PreferenceKind } from "@/constants";
import { formatCairoDateTime } from "@/utils/format.utils";

const INCOMPLETE_RECORD_ERROR = "Student academic record is incomplete";

function createPreference(kind: PreferenceKind, priority: number): RankedPreference {
  if (kind === "preferTimeRange" || kind === "avoidTimeRange") {
    return { kind, value: { startTime: "08:15", endTime: "09:45" }, priority };
  }
  if (kind === "preferGroup") {
    return { kind, value: { courseCode: "", groupNumber: 1 }, priority };
  }
  return { kind, value: "Sunday", priority };
}

function renumber(items: RankedPreference[]): RankedPreference[] {
  return items.map((item, index) => ({ ...item, priority: index + 1 }));
}

type RowErrors = Partial<Record<"startTime" | "endTime" | "groupNumber", string>>;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function validatePreference(preference: RankedPreference): RowErrors {
  const errors: RowErrors = {};
  if (preference.kind === "preferTimeRange" || preference.kind === "avoidTimeRange") {
    const { startTime, endTime } = preference.value;
    if (!TIME_PATTERN.test(startTime)) errors.startTime = "Enter a start time.";
    if (!TIME_PATTERN.test(endTime)) errors.endTime = "Enter an end time.";
    else if (!errors.startTime && endTime <= startTime) {
      errors.endTime = "End time must be after the start time.";
    }
  }
  if (preference.kind === "preferGroup") {
    const { groupNumber } = preference.value;
    if (!Number.isInteger(groupNumber) || groupNumber < 1) {
      errors.groupNumber = "Enter a group number of 1 or more.";
    }
  }
  return errors;
}

/** Collects the readable messages from a flattened Zod validation response. */
function serverValidationMessages(result: unknown): string[] {
  const body = (result as { details?: { body?: { formErrors?: unknown; fieldErrors?: unknown } } })
    ?.details?.body;
  if (!body) return [];
  const fieldMessages = body.fieldErrors && typeof body.fieldErrors === "object"
    ? Object.values(body.fieldErrors as Record<string, unknown>).flat()
    : [];
  const formMessages = Array.isArray(body.formErrors) ? body.formErrors : [];
  const messages = [...formMessages, ...fieldMessages]
    .filter((message): message is string => typeof message === "string")
    .map((message) => message.trim().replace(/\.$/, ""))
    .filter(Boolean);
  return [...new Set(messages)];
}

export default function PreferencesEditor({ studentId }: { studentId: string }) {
  const [data, setData] = useState<PreferencesResponse | null>(null);
  const [ranked, setRanked] = useState<RankedPreference[]>([]);
  const [note, setNote] = useState("");
  const [newKind, setNewKind] = useState<PreferenceKind>("preferDay");
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [saveResult, setSaveResult] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [recordIncomplete, setRecordIncomplete] = useState(false);
  const [rowErrors, setRowErrors] = useState<Record<number, RowErrors>>({});
  const canEdit = Boolean(data?.term) && !data?.deadlinePassed;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/students/${encodeURIComponent(studentId)}/preferences`)
      .then(async (response) => {
        const result = await response.json().catch(() => null);
        if (response.ok) return result;
        if (response.status === 404 && result?.error === INCOMPLETE_RECORD_ERROR) {
          return { recordIncomplete: true };
        }
        throw new Error();
      })
      .then((result) => {
        if (cancelled) return;
        if (result?.recordIncomplete) {
          setRecordIncomplete(true);
          setLoadError("");
          return;
        }
        if (!result?.data) throw new Error();
        setData(result.data);
        setRanked(result.data.ranked);
        setNote(result.data.note);
        setLoadError("");
        setRecordIncomplete(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError("Preferences could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, studentId]);

  const updateItem = (index: number, item: RankedPreference) => {
    setRanked((current) =>
      current.map((existing, itemIndex) =>
        itemIndex === index ? { ...item, priority: existing.priority } : existing
      )
    );
    setRowErrors((current) => {
      if (!current[index]) return current;
      const next = { ...current };
      delete next[index];
      return next;
    });
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= ranked.length) return;
    const next = [...ranked];
    [next[index], next[target]] = [next[target], next[index]];
    setRanked(renumber(next));
    setRowErrors({});
  };

  const removeItem = (index: number) => {
    setRanked((current) => renumber(current.filter((_, itemIndex) => itemIndex !== index)));
    setRowErrors({});
  };

  const save = async () => {
    if (!canEdit || !data?.term) return;
    setSaveResult(null);
    const errors: Record<number, RowErrors> = {};
    ranked.forEach((preference, index) => {
      const rowError = validatePreference(preference);
      if (Object.keys(rowError).length > 0) errors[index] = rowError;
    });
    setRowErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSaveResult({ tone: "error", message: "Fix the highlighted preferences before saving." });
      return;
    }
    setIsSaving(true);
    try {
      const response = await fetch(`/api/students/${encodeURIComponent(studentId)}/preferences`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          termId: data.term,
          ranked: renumber(ranked),
          note,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) {
        const messages = serverValidationMessages(result);
        setSaveResult({
          tone: "error",
          message: messages.length > 0
            ? `Preferences could not be saved. ${messages.join(". ")}.`
            : response.status === 422 && typeof result?.error === "string"
              ? `Preferences could not be saved. ${result.error.replace(/\.$/, "")}.`
              : "Preferences could not be saved.",
        });
        return;
      }
      if (result?.data) setData(result.data);
      setSaveResult({ tone: "success", message: "Preferences saved." });
    } catch {
      setSaveResult({ tone: "error", message: "Preferences could not be saved." });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageShell>
      <PageHeader
        kicker="My academics"
        title="Scheduling preferences"
        description="Rank what matters most. Preferences are considered when feasible and cannot override mandatory courses, prerequisites, capacity, clashes, or credit-hour rules."
      />

      {!data || recordIncomplete ? (
        <section className="py-section">
          {recordIncomplete ? (
            <Alert tone="error">
              Your academic record is incomplete. Contact university administration.
            </Alert>
          ) : loadError ? (
            <Alert tone="error">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p>{loadError}</p>
                <SecondaryButton
                  size="sm"
                  onClick={() => {
                    setLoadError("");
                    setReloadKey((current) => current + 1);
                  }}
                >
                  Retry
                </SecondaryButton>
              </div>
            </Alert>
          ) : (
            <Alert>Loading preferences…</Alert>
          )}
        </section>
      ) : (
      <div className="space-y-section py-section">
        <section aria-label="Advising deadline">
          <Alert
            tone={data.deadlinePassed ? "error" : "neutral"}
            title={
              data.deadlinePassed
                ? `Advising deadline passed${data.termLabel ? ` for ${data.termLabel}` : ""}`
                : data.term && data.advisingDeadline
                  ? `Preferences${data.termLabel ? ` for ${data.termLabel}` : ""} are open`
                  : "Advising deadline unavailable"
            }
          >
            <p className={data.deadlinePassed ? undefined : "text-body"}>
              {data.advisingDeadline
                ? `${data.deadlinePassed ? "Closed on" : "Submit by"} ${formatCairoDateTime(data.advisingDeadline)}.`
                : data.term
                  ? "The advising deadline is not available."
                  : "There is no open advising term."}
              {data.updatedAt
                ? ` Last saved ${formatCairoDateTime(data.updatedAt)}.`
                : " No preferences have been submitted yet."}
            </p>
          </Alert>
        </section>

        <section aria-labelledby="ranked-heading" className="space-y-4">
          <SectionHeading
            id="ranked-heading"
            title="Priority order"
            description="Use the arrow controls to put the most important request first."
          />

          {ranked.length === 0 ? (
            <EmptyState>No preferences added yet. Add one below to start your priority order.</EmptyState>
          ) : (
          <ol className="space-y-4">
            {ranked.map((preference, index) => (
              <li key={`${preference.kind}-${index}`} className="rounded-md border border-hairline bg-canvas p-4">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline text-sm font-medium text-ink">
                    {index + 1}
                  </span>
                  <div className="grid min-w-0 flex-1 gap-4 md:grid-cols-2">
                    <DropDown
                      label="Preference type"
                      value={preference.kind}
                      options={PREFERENCE_KINDS.map((kind) => ({
                        label: PREFERENCE_KIND_LABELS[kind],
                        value: kind,
                      }))}
                      disabled={!canEdit}
                      onChange={(event) =>
                        updateItem(index, createPreference(event.target.value as PreferenceKind, preference.priority))
                      }
                    />

                    {preference.kind === "preferDay" ||
                    preference.kind === "avoidDay" ||
                    preference.kind === "dayOff" ? (
                      <DropDown
                        label="Day"
                        value={preference.value}
                        options={TIMETABLE_DAYS.map((day) => ({ label: day, value: day }))}
                        disabled={!canEdit}
                        onChange={(event) =>
                          updateItem(index, { ...preference, value: event.target.value as typeof preference.value })
                        }
                      />
                    ) : null}

                    {preference.kind === "preferTimeRange" ||
                    preference.kind === "avoidTimeRange" ? (
                      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                        <TextField
                          label="Start time"
                          type="time"
                          value={preference.value.startTime}
                          error={rowErrors[index]?.startTime}
                          disabled={!canEdit}
                          onChange={(event) =>
                            updateItem(index, {
                              ...preference,
                              value: { ...preference.value, startTime: event.target.value },
                            })
                          }
                        />
                        <TextField
                          label="End time"
                          type="time"
                          value={preference.value.endTime}
                          error={rowErrors[index]?.endTime}
                          disabled={!canEdit}
                          onChange={(event) =>
                            updateItem(index, {
                              ...preference,
                              value: { ...preference.value, endTime: event.target.value },
                            })
                          }
                        />
                      </div>
                    ) : null}

                    {preference.kind === "preferGroup" ? (
                      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                        <TextField
                          label="Course code (optional)"
                          value={preference.value.courseCode ?? ""}
                          placeholder="CSEN 704"
                          helperText="Leave blank for any course."
                          disabled={!canEdit}
                          onChange={(event) =>
                            updateItem(index, {
                              ...preference,
                              value: { ...preference.value, courseCode: event.target.value },
                            })
                          }
                        />
                        <TextField
                          label="Group"
                          type="number"
                          min={1}
                          value={Number.isNaN(preference.value.groupNumber) ? "" : preference.value.groupNumber}
                          error={rowErrors[index]?.groupNumber}
                          disabled={!canEdit}
                          onChange={(event) =>
                            updateItem(index, {
                              ...preference,
                              value: { ...preference.value, groupNumber: Number(event.target.value) },
                            })
                          }
                        />
                      </div>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <IconButton label={`Move priority ${index + 1} up`} disabled={index === 0 || !canEdit} onClick={() => moveItem(index, -1)}>
                      <ArrowIcon direction="up" />
                    </IconButton>
                    <IconButton label={`Move priority ${index + 1} down`} disabled={index === ranked.length - 1 || !canEdit} onClick={() => moveItem(index, 1)}>
                      <ArrowIcon direction="down" />
                    </IconButton>
                    <SecondaryButton size="sm" tone="danger" aria-label={`Remove priority ${index + 1}`} disabled={!canEdit} onClick={() => removeItem(index)}>
                      Remove
                    </SecondaryButton>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          )}

          <div className="grid gap-4 rounded-md border border-hairline bg-surface-soft p-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <DropDown
              label="Add a preference"
              value={newKind}
              options={PREFERENCE_KINDS.map((kind) => ({
                label: PREFERENCE_KIND_LABELS[kind],
                value: kind,
              }))}
              disabled={!canEdit || ranked.length >= 20}
              onChange={(event) => setNewKind(event.target.value as PreferenceKind)}
            />
            <SecondaryButton
              size="sm"
              disabled={!canEdit || ranked.length >= 20}
              onClick={() => setRanked((current) => [...current, createPreference(newKind, current.length + 1)])}
            >
              Add preference
            </SecondaryButton>
          </div>
        </section>

        <section aria-label="Note and save" className="space-y-4">
          <TextField
            label="Optional note"
            value={note}
            maxLength={1000}
            disabled={!canEdit}
            helperText={`${note.length}/1000 characters`}
            onChange={(event) => setNote(event.target.value)}
          />
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <CreateSomethingButton
              label="Save preferences"
              showIcon={false}
              isLoading={isSaving}
              disabled={!canEdit}
              onClick={save}
            />
          </div>
          {saveResult ? <Alert tone={saveResult.tone}>{saveResult.message}</Alert> : null}
        </section>
      </div>
      )}
    </PageShell>
  );
}
