"use client";

/**
 * File overview: Fetches Student Schedule data on the client and manages its
 * loading, error, cancellation, refresh, and window-focus behavior.
 */
import { useEffect, useState } from "react";
import type { ScheduleQuery, WeeklySchedule } from "@/types/schedule.types";

interface ScheduleResult {
  key: string;
  data?: WeeklySchedule;
  error?: { status: number; message: string };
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
            ? { key, data: body.data }
            : { key, error: { status: response.status, message: response.status >= 500
              ? "Unable to load your schedule. Please try again." : body.error } });
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ key, error: { status: 0, message: "Could not connect. Check your connection and try again." } });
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
    return () => window.removeEventListener("focus", refresh);
  }, []);

  return {
    isLoading: result?.key !== key,
    data: result?.key === key ? result.data : undefined,
    error: result?.key === key ? result.error : undefined,
    refresh: () => setRevision((value) => value + 1),
  };
}
