"use client";
import { useEffect, useState } from "react";

export async function scheduleRequestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const unavailable = "Schedule requests are temporarily unavailable. Please try again.";
  let response: Response;
  try { response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...options }); }
  catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new Error(unavailable);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(response.status < 500 && typeof body?.error === "string" ? body.error : unavailable);
  if (!body || typeof body !== "object" || !("data" in body)) throw new Error(unavailable);
  return body.data as T;
}
export function useScheduleRequests<T>(url: string) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ url: string; revision: number; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    scheduleRequestJson<T>(url, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) setResult({ url, revision, data });
    }).catch(error => { if (!controller.signal.aborted) setResult({ url, revision, error: error.message }); });
    return () => controller.abort();
  }, [url, revision]);
  useEffect(() => {
    const refresh = () => setRevision(value => value + 1);
    window.addEventListener("focus", refresh);
    window.addEventListener("schedule-updated", refresh);
    return () => { window.removeEventListener("focus", refresh); window.removeEventListener("schedule-updated", refresh); };
  }, []);
  const current = result?.url === url ? result : undefined;
  return { data: current?.data, error: current?.error, loading: !current || current.revision !== revision,
    refresh: () => setRevision(value => value + 1) };
}
