"use client";

import { useEffect, useState } from "react";
import { ReadOnlyPreferences } from "./academicHistoryView";
import {
  DEMO_ADVISOR_EMAIL,
  MOCK_PREFERENCES,
} from "@/data/mockAcademicHistory";
import type { PreferencesResponse } from "@/types/academicHistory.types";

const ALLOW_DEMO_FALLBACK = process.env.NODE_ENV === "development";
const DEMO_HEADERS = ALLOW_DEMO_FALLBACK
  ? { "x-demo-user-email": DEMO_ADVISOR_EMAIL }
  : undefined;

export default function StaffPreferencesPanel({
  studentId,
  termId,
}: {
  studentId: string;
  termId?: string;
}) {
  const [preferences, setPreferences] = useState<PreferencesResponse | null>(
    ALLOW_DEMO_FALLBACK ? MOCK_PREFERENCES : null
  );
  const [error, setError] = useState("");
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
        if (!cancelled && result?.data) setPreferences(result.data);
      })
      .catch(() => {
        if (!cancelled && !ALLOW_DEMO_FALLBACK) {
          setError("Scheduling preferences could not be loaded.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [query, studentId]);

  if (error) {
    return (
      <p
        role="alert"
        className="rounded-md border border-error-border bg-error-surface p-4 text-sm text-error"
      >
        {error}
      </p>
    );
  }

  if (!preferences) {
    return (
      <p
        role="status"
        className="rounded-md border border-hairline bg-surface-soft p-4 text-sm text-muted"
      >
        Loading scheduling preferences…
      </p>
    );
  }

  return <ReadOnlyPreferences preferences={preferences} />;
}
