export type GraduationMode = "advisor" | "coordinator" | "student";
export async function graduationRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try { response = await fetch(url, { ...options, credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", ...options.headers } }); }
  catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    throw new Error("The connection failed. Please try again.");
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error([payload?.error || "The request failed. Please try again.", ...(payload?.issues ?? [])].join(" "));
  return payload.data as T;
}
export const graduationHome = (mode: GraduationMode) => mode === "student" ? "/student/graduation-plan" : `/${mode}/graduation-plans`;
export const graduationDetail = (mode: GraduationMode, id: string) => mode === "student" ? `/student/graduation-plan/${id}` : `/advising/graduation-plans/${id}`;
