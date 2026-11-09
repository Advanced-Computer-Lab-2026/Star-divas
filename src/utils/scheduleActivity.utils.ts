import type { ScheduleActivityStaff } from "@/types/scheduleActivity.types";

/** Snapshot of the staff member who processed or reopened a schedule (requirement 123). */
export function toScheduleActivityStaff(
  actor: { _id?: unknown; fullName?: string; email?: string; role?: string } | null | undefined,
): ScheduleActivityStaff | null {
  if (!actor) return null;
  return {
    id: actor._id ? String(actor._id) : null,
    fullName: actor.fullName ?? "",
    email: actor.email ?? "",
    role: actor.role ?? "",
  };
}
