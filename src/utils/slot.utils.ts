// src/utils/slot.utils.ts
import type { TimetableDay, SlotType } from "@/constants";

export interface SlotComparisonInput {
  id?: string;
  slotId?: string;
  type: SlotType | string;
  groupNumber: number;
  day: TimetableDay | string;
  startTime: string;
  endTime: string;
  room: string;
}

export interface SlotCollisionResult {
  hasConflict: boolean;
  groupConflict?: {
    conflictingSlot: SlotComparisonInput;
    message: string;
  };
  roomConflict?: {
    conflictingSlot: SlotComparisonInput;
    message: string;
  };
}

/**
 * Converts 24-hour time string "HH:mm" to total minutes from midnight.
 */
export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.trim().split(":").map((v) => parseInt(v, 10));
  return h * 60 + m;
}

/**
 * Checks whether two time intervals [startA, endA] and [startB, endB] overlap.
 * Intervals that only touch at the boundary (e.g. 08:15–09:45 and 09:45–11:15) do NOT overlap.
 */
export function isTimeOverlapping(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const aStart = timeToMinutes(startA);
  const aEnd = timeToMinutes(endA);
  const bStart = timeToMinutes(startB);
  const bEnd = timeToMinutes(endB);

  return aStart < bEnd && aEnd > bStart;
}

/**
 * Validates a 24-hour time string format and bounds with specific, readable error messages.
 * Returns an error string if invalid, or null if valid.
 */
export function validateTimeFormat(timeStr: string): string | null {
  const trimmed = timeStr?.trim() ?? "";
  if (!trimmed) {
    return "Time is required";
  }

  const parts = trimmed.split(":");
  if (parts.length !== 2) {
    return "Use 24h format HH:mm (e.g. 08:15)";
  }

  const [hStr, mStr] = parts;
  if (!/^\d{1,2}$/.test(hStr) || !/^\d{1,2}$/.test(mStr)) {
    return "Hours and minutes must be numbers";
  }

  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);

  if (isNaN(h) || h < 0 || h > 23) {
    return `Hours must be between 00 and 23 (got "${hStr}")`;
  }

  if (isNaN(m) || m < 0 || m > 59) {
    return `Minutes must be between 00 and 59 (got "${mStr}")`;
  }

  return null;
}

/**
 * Checks a slot candidate against a list of existing slots for timetable collisions:
 * 1. Group Conflict: The same group already has a slot scheduled on this day at overlapping hours.
 * 2. Room Conflict: The same physical room is already booked by another slot on this day at overlapping hours.
 */
export function checkSlotCollisions(
  candidate: SlotComparisonInput,
  existingSlots: SlotComparisonInput[]
): SlotCollisionResult {
  const otherSlots = existingSlots.filter((s) => {
    if (s === candidate) return false;
    const sId = s.id ?? s.slotId;
    const candidateId = candidate.id ?? candidate.slotId;
    if (candidateId && sId && candidateId === sId) {
      return false;
    }
    return true;
  });

  const candidateRoom = candidate.room.trim().toUpperCase();
  let groupConflict: SlotCollisionResult["groupConflict"];
  let roomConflict: SlotCollisionResult["roomConflict"];

  for (const other of otherSlots) {
    // Only slots on the same day can conflict
    if (other.day !== candidate.day) {
      continue;
    }

    const overlaps = isTimeOverlapping(
      candidate.startTime,
      candidate.endTime,
      other.startTime,
      other.endTime
    );

    if (!overlaps) {
      continue;
    }

    // Check Group Collision (cannot be in two slots at once)
    if (!groupConflict && other.groupNumber === candidate.groupNumber) {
      groupConflict = {
        conflictingSlot: other,
        message: `Group ${candidate.groupNumber} already has ${other.type} on ${candidate.day} (${other.startTime}–${other.endTime})`,
      };
    }

    // Check Room Collision (cannot double-book a room)
    const otherRoom = other.room.trim().toUpperCase();
    if (!roomConflict && candidateRoom && otherRoom && candidateRoom === otherRoom) {
      roomConflict = {
        conflictingSlot: other,
        message: `Room ${candidateRoom} is already in use by Group ${other.groupNumber} (${other.type}) on ${candidate.day} (${other.startTime}–${other.endTime})`,
      };
    }

    if (groupConflict && roomConflict) {
      break;
    }
  }

  return {
    hasConflict: !!(groupConflict || roomConflict),
    groupConflict,
    roomConflict,
  };
}
