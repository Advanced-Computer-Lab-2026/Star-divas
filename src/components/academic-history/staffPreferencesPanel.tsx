"use client";

import { useEffect, useState } from "react";
import Alert from "@/components/ui/alert";
import EmptyState from "@/components/ui/emptyState";
import SecondaryButton from "@/components/ui/secondaryButton";
import {
  DEMO_ADVISOR_EMAIL,
  MOCK_PREFERENCES,
} from "@/data/mockAcademicHistory";
import type {
  PreferencesResponse,
  RankedPreference,
} from "@/types/academicHistory.types";
import { formatCairoDateTime } from "@/utils/format.utils";

const ALLOW_DEMO_FALLBACK = process.env.NODE_ENV === "development";
const DEMO_HEADERS = ALLOW_DEMO_FALLBACK
  ? { "x-demo-user-email": DEMO_ADVISOR_EMAIL }
  : undefined;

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

const PREFERENCE_LABELS: Record<RankedPreference["kind"], string> = {
  preferDay: "Preferred day",
  avoidDay: "Avoided day",
  preferTimeRange: "Preferred time range",
  avoidTimeRange: "Avoided time range",
  preferGroup: "Preferred group",
  dayOff: "Desired day off",
};

/** Read-only, priority-ordered preference card. The caller owns the section heading. */
export function ReadOnlyPreferences({
  preferences,
}: {
  preferences: PreferencesResponse;
}) {
  if (preferences.ranked.length === 0 && !preferences.note) {
    return <EmptyState>No scheduling preferences submitted.</EmptyState>;
  }

  return (
    <div className="rounded-md border border-hairline bg-canvas p-6">
      {preferences.ranked.length === 0 ? (
        <p className="text-sm text-muted">No ranked preferences submitted.</p>
      ) : (
        <ol className="divide-y divide-hairline">
          {[...preferences.ranked]
            .sort((a, b) => a.priority - b.priority)
            .map((preference) => (
              <li
                key={`${preference.kind}-${preference.priority}`}
                className="flex gap-4 py-3 first:pt-0 last:pb-0"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline text-sm font-medium text-ink">
                  {preference.priority}
                </span>
                <div>
                  <p className="text-sm font-medium text-ink">
                    {PREFERENCE_LABELS[preference.kind]}
                  </p>
                  <p className="mt-1 text-sm text-body">{formatPreference(preference)}</p>
                </div>
              </li>
            ))}
        </ol>
      )}
      {preferences.note ? (
        <div className="mt-4 border-t border-hairline pt-4">
          <p className="text-sm font-medium text-ink">Student note</p>
          <p className="mt-1 text-sm text-body">{preferences.note}</p>
        </div>
      ) : null}
      <p className="mt-4 text-sm text-muted">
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
  const [usingFallback, setUsingFallback] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const query = termId ? `?termId=${encodeURIComponent(termId)}` : "";

  useEffect(() => {
    let cancelled = false;
    fetch(
      `/api/students/${encodeURIComponent(studentId)}/preferences${query}`,
      { headers: DEMO_HEADERS }
    )
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error())
      )
      .then((result) => {
        if (cancelled) return;
        if (!result?.data) throw new Error();
        setPreferences(result.data);
        setUsingFallback(false);
        setError("");
      })
      .catch(() => {
        if (cancelled) return;
        if (ALLOW_DEMO_FALLBACK) {
          setPreferences(MOCK_PREFERENCES);
          setUsingFallback(true);
          setError("");
        } else {
          setError("Scheduling preferences could not be loaded.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [query, reloadKey, studentId]);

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

  return (
    <div className="space-y-4">
      {usingFallback ? (
        <Alert tone="info">Showing demonstration data while live records are unavailable.</Alert>
      ) : null}
      <ReadOnlyPreferences preferences={preferences} />
    </div>
  );
}
