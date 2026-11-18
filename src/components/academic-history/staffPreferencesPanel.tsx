"use client";

import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import type {
  PreferencesResponse,
  RankedPreference,
} from "@/types/academicHistory.types";
import { PREFERENCE_KIND_LABELS } from "@/constants";
import { formatCairoDateTime } from "@/utils/format.utils";

const INCOMPLETE_RECORD_ERROR = "Student academic record is incomplete";

function formatPreference(preference: RankedPreference): string {
  switch (preference.kind) {
    case "preferDay":
    case "avoidDay":
    case "dayOff":
      return preference.value;
    case "preferTimeRange":
    case "avoidTimeRange":
      return `${preference.value.startTime}–${preference.value.endTime}`;
    case "preferGroup":
      return `${preference.value.courseCode ?? "Any course"}, group ${preference.value.groupNumber}`;
  }
}

/** Read-only, priority-ordered Apple grouped preference card. The caller owns the section heading. */
export function ReadOnlyPreferences({
  preferences,
}: {
  preferences: PreferencesResponse;
}) {
  if (preferences.ranked.length === 0 && !preferences.note) {
    return <EmptyState>No scheduling preferences submitted.</EmptyState>;
  }

  return (
    <div className="rounded-lg border border-hairline bg-canvas p-5 shadow-[var(--shadow-card)]">
      {preferences.ranked.length === 0 ? (
        <p className="text-sm text-muted">No ranked preferences submitted.</p>
      ) : (
        <ol className="divide-y divide-hairline">
          {[...preferences.ranked]
            .sort((a, b) => a.priority - b.priority)
            .map((preference) => (
              <li
                key={`${preference.kind}-${preference.priority}`}
                className="flex items-center gap-4 py-3 first:pt-0 last:pb-0"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-info-pill-border bg-info-surface text-sm font-semibold tabular-nums text-info">
                  {preference.priority}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold tracking-[-0.008em] text-ink">
                    {PREFERENCE_KIND_LABELS[preference.kind]}
                  </p>
                  <p className="mt-0.5 text-sm text-body tabular-nums">{formatPreference(preference)}</p>
                </div>
              </li>
            ))}
        </ol>
      )}
      {preferences.note ? (
        <div className="mt-4 rounded-md border border-hairline bg-surface-soft p-3.5">
          <p className="text-caption font-semibold text-ink">Student note</p>
          <p className="mt-1 text-sm text-body">{preferences.note}</p>
        </div>
      ) : null}
      <p className="mt-4 border-t border-hairline pt-3 text-caption text-muted tabular-nums">
        {preferences.updatedAt
          ? `Last updated ${formatCairoDateTime(preferences.updatedAt)}`
          : "Not submitted yet"}
      </p>
    </div>
  );
}

export default function StaffPreferencesPanel({
  studentId,
  termId,
}: {
  studentId: string;
  termId?: string;
}) {
  const [preferences, setPreferences] = useState<PreferencesResponse | null>(null);
  const [error, setError] = useState("");
  const [recordIncomplete, setRecordIncomplete] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const query = termId ? `?termId=${encodeURIComponent(termId)}` : "";

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/students/${encodeURIComponent(studentId)}/preferences${query}`)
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
          setError("");
          return;
        }
        if (!result?.data) throw new Error();
        setPreferences(result.data);
        setRecordIncomplete(false);
        setError("");
      })
      .catch(() => {
        if (cancelled) return;
        setError("Scheduling preferences could not be loaded.");
      });
    return () => {
      cancelled = true;
    };
  }, [query, reloadKey, studentId]);

  if (recordIncomplete) {
    return <Alert tone="error">This student&apos;s academic record is incomplete.</Alert>;
  }

  if (error) {
    return (
      <Alert tone="error">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p>{error}</p>
          <SecondaryButton
            size="sm"
            onClick={() => {
              setError("");
              setPreferences(null);
              setReloadKey((current) => current + 1);
            }}
          >
            Retry
          </SecondaryButton>
        </div>
      </Alert>
    );
  }

  if (!preferences) {
    return <Alert>Loading scheduling preferences…</Alert>;
  }

  return <ReadOnlyPreferences preferences={preferences} />;
}
