"use client";

import { useEffect, useState } from "react";
import { PREFERENCE_KIND_LABELS, PREFERENCE_KINDS, TIMETABLE_DAYS } from "@/constants";
import PageHeader from "@/components/shared/pageHeader";
import PageShell from "@/components/shared/pageShell";
import SectionHeading from "@/components/shared/sectionHeading";
import Alert from "@/components/ui/alert";
import CreateSomethingButton from "@/components/ui/createSomethingButton";
import DropDown from "@/components/ui/dropDown";
import IconButton, { ArrowIcon } from "@/components/ui/iconButton";
import SecondaryButton from "@/components/ui/secondaryButton";
import TextField from "@/components/ui/textField";
import {
  DEMO_STUDENT_EMAIL,
  MOCK_PREFERENCES,
} from "@/data/mockAcademicHistory";
import type {
  PreferencesResponse,
  RankedPreference,
} from "@/types/academicHistory.types";
import type { PreferenceKind } from "@/constants";

const DEMO_HEADERS =
  process.env.NODE_ENV === "development"
    ? { "x-demo-user-email": DEMO_STUDENT_EMAIL }
    : undefined;
const ALLOW_DEMO_FALLBACK = process.env.NODE_ENV === "development";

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

export default function PreferencesEditor({ studentId }: { studentId: string }) {
  const initialData: PreferencesResponse = ALLOW_DEMO_FALLBACK
    ? MOCK_PREFERENCES
    : {
        studentId,
        term: null,
        ranked: [],
        note: "",
        updatedAt: null,
        advisingDeadline: null,
        deadlinePassed: false,
      };
  const [data, setData] = useState<PreferencesResponse>(initialData);
  const [ranked, setRanked] = useState<RankedPreference[]>(initialData.ranked);
  const [note, setNote] = useState(initialData.note);
  const [newKind, setNewKind] = useState<PreferenceKind>("preferDay");
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [usingFallback, setUsingFallback] = useState(false);
  const [isLoaded, setIsLoaded] = useState(ALLOW_DEMO_FALLBACK);
  const canEdit = isLoaded && Boolean(data.term) && !data.deadlinePassed;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/students/${encodeURIComponent(studentId)}/preferences`, {
      headers: DEMO_HEADERS,
    })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((result) => {
        if (cancelled || !result?.data) return;
        setData(result.data);
        setRanked(result.data.ranked);
        setNote(result.data.note);
        setUsingFallback(false);
        setIsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) {
          if (ALLOW_DEMO_FALLBACK) {
            setUsingFallback(true);
          } else {
            setMessage("Preferences could not be loaded.");
            setIsLoaded(false);
          }
        }
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const updateItem = (index: number, item: RankedPreference) => {
    setRanked((current) =>
      current.map((existing, itemIndex) =>
        itemIndex === index ? { ...item, priority: existing.priority } : existing
      )
    );
  };

  const moveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= ranked.length) return;
    const next = [...ranked];
    [next[index], next[target]] = [next[target], next[index]];
    setRanked(renumber(next));
  };

  const save = async () => {
    if (!canEdit || !data.term) return;
    setIsSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/students/${encodeURIComponent(studentId)}/preferences`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...DEMO_HEADERS,
        },
        body: JSON.stringify({
          termId: data.term,
          ranked: renumber(ranked),
          note,
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.error ?? "Could not save preferences");
      if (result?.data) setData(result.data);
      setMessage("Preferences saved.");
      setUsingFallback(false);
    } catch {
      setMessage(
        ALLOW_DEMO_FALLBACK
          ? "Live saving is unavailable. Your edits remain on this page."
          : "Preferences could not be saved."
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageShell>
        <PageHeader
          kicker="My schedule"
          title="Scheduling preferences"
          description="Rank what matters most. Preferences are considered when feasible and cannot override mandatory courses, prerequisites, capacity, clashes, or credit-hour rules."
        />

        <section aria-label="Advising deadline" className="py-section">
          <Alert
            tone={data.deadlinePassed ? "error" : "neutral"}
            title={data.deadlinePassed ? "Advising deadline passed" : "Preferences are open"}
          >
            <p className={data.deadlinePassed ? undefined : "text-body"}>
              {data.advisingDeadline
                ? `${data.deadlinePassed ? "Closed" : "Submit by"} ${new Date(data.advisingDeadline).toLocaleString()}.`
                : "The advising deadline is not available."}
              {data.updatedAt
                ? ` Last saved ${new Date(data.updatedAt).toLocaleString()}.`
                : " No preferences have been submitted yet."}
            </p>
          </Alert>
          {usingFallback ? (
            <div className="mt-3">
              <Alert tone="info">Showing demonstration data while live preferences are unavailable.</Alert>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="ranked-heading" className="space-y-4">
          <SectionHeading
            id="ranked-heading"
            title="Priority order"
            description="Use the arrow controls to put the most important request first."
          />

          <ol className="space-y-3">
            {ranked.map((preference, index) => (
              <li key={`${preference.kind}-${index}`} className="rounded-md border border-hairline bg-canvas p-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline text-sm font-medium text-ink">
                    {index + 1}
                  </span>
                  <div className="grid flex-1 gap-4 md:grid-cols-2">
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
                      <div className="grid grid-cols-2 gap-3">
                        <TextField
                          label="Start time"
                          type="time"
                          value={preference.value.startTime}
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
                      <div className="grid grid-cols-2 gap-3">
                        <TextField
                          label="Course code"
                          value={preference.value.courseCode ?? ""}
                          placeholder="CSEN 704"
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
                          value={preference.value.groupNumber}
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
                  <div className="flex items-center gap-2">
                    <IconButton label={`Move priority ${index + 1} up`} disabled={index === 0 || !canEdit} onClick={() => moveItem(index, -1)}>
                      <ArrowIcon direction="up" />
                    </IconButton>
                    <IconButton label={`Move priority ${index + 1} down`} disabled={index === ranked.length - 1 || !canEdit} onClick={() => moveItem(index, 1)}>
                      <ArrowIcon direction="down" />
                    </IconButton>
                    <SecondaryButton size="sm" tone="danger" aria-label={`Remove priority ${index + 1}`} disabled={!canEdit} onClick={() => setRanked((current) => renumber(current.filter((_, itemIndex) => itemIndex !== index)))}>
                      Remove
                    </SecondaryButton>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <div className="grid gap-3 rounded-md border border-hairline bg-surface-soft p-4 sm:grid-cols-[1fr_auto] sm:items-end">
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

        <section className="py-section">
          <TextField
            label="Optional note"
            value={note}
            maxLength={1000}
            disabled={!canEdit}
            helperText={`${note.length}/1000 characters`}
            onChange={(event) => setNote(event.target.value)}
          />
          <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <CreateSomethingButton
              label="Save preferences"
              showIcon={false}
              isLoading={isSaving}
              disabled={!canEdit}
              onClick={save}
            />
            {message ? <p role="status" className="text-sm text-body">{message}</p> : null}
          </div>
        </section>
    </PageShell>
  );
}
