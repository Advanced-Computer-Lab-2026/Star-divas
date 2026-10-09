"use client";

export async function advisorRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store", headers: {
    "Content-Type": "application/json", ...options?.headers,
  } });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || "Unable to complete the request");
  return payload.data as T;
}
