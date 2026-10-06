"use client";

import { useId, type ReactNode, type SelectHTMLAttributes } from "react";

export const secondaryButton = "inline-flex items-center justify-center rounded-lg border border-hairline bg-canvas px-lg py-sm text-sm font-medium text-ink active:bg-surface-strong focus-visible:outline-2 focus-visible:outline-info-border disabled:cursor-not-allowed disabled:opacity-50";

export function displayLabel(value?: string | null) {
  if (!value) return "—";
  return value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, character => character.toUpperCase());
}

export function AdvisorSelect({ label, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; children: ReactNode }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return <div className="flex flex-col gap-xs">
    <label htmlFor={id} className="text-xs font-medium text-ink">{label}</label>
    <select {...props} id={id} className="min-h-11 w-full rounded-sm border border-hairline bg-canvas px-md py-sm text-sm text-ink focus:border-info-border focus:outline-none disabled:opacity-50">
      {children}
    </select>
  </div>;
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
