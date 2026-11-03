import type { IScheduleSlot } from "@/types/slot.types";

export class UnattributedExtraHoursScheduleError extends Error {}

export function removeExtraHoursRequestSlots(
  slots: IScheduleSlot[],
  requestId: string,
  requestCourseCodes: string[],
): { remaining: IScheduleSlot[]; removed: IScheduleSlot[] } {
  const courseCodes = new Set(requestCourseCodes);
  const removed: IScheduleSlot[] = [];
  const remaining: IScheduleSlot[] = [];

  for (const slot of slots) {
    const requestOwner = slot.extraHoursRequestId ?? null;
    if (requestOwner === requestId) {
      if (!courseCodes.has(slot.courseCode)) {
        throw new UnattributedExtraHoursScheduleError(
          "The schedule contains an extra-hours slot that does not match its request.",
        );
      }
      removed.push(slot);
    } else {
      if (courseCodes.has(slot.courseCode) && requestOwner === null) {
        throw new UnattributedExtraHoursScheduleError(
          "A requested course is in the schedule without request attribution. Resolve its ownership before reversing this charge.",
        );
      }
      remaining.push(slot);
    }
  }

  return { remaining, removed };
}
