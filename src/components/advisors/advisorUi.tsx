"use client";

export class AdvisorRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "AdvisorRequestError";
  }
}

/** Retrying cannot change a denial or a missing record. */
export function isRetryableRequestError(error: unknown): boolean {
  return !(error instanceof AdvisorRequestError && [401, 403, 404].includes(error.status));
}

export async function advisorRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store", headers: {
    "Content-Type": "application/json", ...options?.headers,
  } });
  const payload = await response.json();
  if (!response.ok) throw new AdvisorRequestError(payload.error || "Unable to complete the request", response.status);
  return payload.data as T;
}
