import type { ScheduleViewer } from "@/types/schedule.types";

/**
 * Integration point for requirement 1 (login), which is not implemented yet.
 * Replace this body with the team's VERIFIED session lookup and current user
 * projection. Return null for missing/expired sessions. Never trust headers,
 * query parameters, localStorage, or unsigned cookies for identity/role.
 * See docs/STUDENT-SCHEDULE.md for the exact contract and handoff.
 */
export async function getScheduleViewer(): Promise<ScheduleViewer | null> {
  return null;
}
