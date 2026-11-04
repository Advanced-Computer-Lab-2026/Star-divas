"use client";

/**
 * File overview: Fetches Student Schedule data on the client and manages its
 * loading, error, cancellation, refresh, and window-focus behavior.
 */
import { useEffect, useState } from "react";
import type { ScheduleQuery, ScheduleTerm, WeeklySchedule } from "@/types/schedule.types";

interface ScheduleResult {
  url: string;
  key: string;
  data?: WeeklySchedule;
  error?: { status: number; message: string; terms?: ScheduleTerm[] };
}

function readTermChoices(value: unknown): ScheduleTerm[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const terms = value.filter((term): term is ScheduleTerm => {
    if (!term || typeof term !== "object") return false;
    const candidate = term as Partial<ScheduleTerm>;
    return typeof candidate.id === "string"
      && typeof candidate.academicYear === "string"
      && typeof candidate.season === "string";
  });
  return terms.length > 1 ? terms : undefined;
}

export function useStudentSchedule({ studentId, term }: ScheduleQuery) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<ScheduleResult | null>(null);
  const params = new URLSearchParams();
  if (studentId) params.set("studentId", studentId);
  if (term) params.set("term", term);
  const url = `/api/schedules/weekly?${params.toString()}`;
  const key = `${url}:${revision}`;

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
        const body = await response.json();
        if (!controller.signal.aborted) {
          setResult(response.ok
            ? { url, key, data: body.data }
            : { url, key, error: {
              status: response.status,
              message: response.status >= 500
                ? "Unable to load your schedule. Please try again."
                : body.error,
              terms: readTermChoices(body?.details?.terms),
            } });
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ url, key, error: { status: 0, message: "Could not connect. Check your connection and try again." } });
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [url, key]);

  useEffect(() => {
    // Re-check access after staff may have reopened the schedule in another tab.
    const refresh = () => setRevision((value) => value + 1);
    window.addEventListener("focus", refresh);
    window.addEventListener("schedule-updated", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("schedule-updated", refresh);
    };
  }, []);

  // Results for the same query stay visible while a background refetch runs.
  const current = result?.url === url ? result : undefined;

  return {
    isLoading: current === undefined,
    isRefreshing: current !== undefined && current.key !== key,
    data: current?.data,
    error: current?.error,
    refresh: () => setRevision((value) => value + 1),
  };
}
