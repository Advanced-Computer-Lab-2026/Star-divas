"use client";

export function displayLabel(value?: string | null) {
  if (!value) return "—";
  return value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, character => character.toUpperCase());
}

export function formatCairoDateTime(value: string) {
  return new Date(value).toLocaleString("en-GB", { timeZone: "Africa/Cairo", dateStyle: "medium", timeStyle: "short" });
}

export function formatCairoDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", { timeZone: "Africa/Cairo" });
}

export async function advisorRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const workspace = window.location.pathname.startsWith("/coordinator/") || new URLSearchParams(window.location.search).get("workspace") === "coordinator" ? "coordinator" : "advisor";
  const response = await fetch(url, { ...options, cache: "no-store", headers: {
    "Content-Type": "application/json", "X-Advising-Workspace": workspace, ...options?.headers,
  } });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Unable to complete the request");
  return payload.data as T;
}
