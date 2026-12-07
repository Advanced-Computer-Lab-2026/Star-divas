import type { SwapRecord } from "@/types/scheduleRequest.types";
import { haveSameCourseCodeSet } from "./schedule.utils";

/** Canonicalize rotations while preserving directed order (reverse cycles differ). */
export function multiWayCycleKey(requests: SwapRecord[]): string {
  const ids = requests.map(request => request.id);
  return `${requests[0].term}:${ids.map((_, index) => [...ids.slice(index), ...ids.slice(0, index)].join(":")).sort()[0]}`;
}

export function findThreeWayCycles(requests: SwapRecord[]): SwapRecord[][] {
  const groups = new Map<number, SwapRecord[]>();
  for (const request of requests.filter(row => row.status === "open")) {
    groups.set(request.currentGroup, [...(groups.get(request.currentGroup) ?? []), request]);
  }
  const found = new Map<string, SwapRecord[]>();
  for (const a of requests.filter(row => row.status === "open")) {
    for (const destination of a.desiredGroups) for (const b of groups.get(destination) ?? []) {
      if (a.term !== b.term || a.currentGroup === b.currentGroup
        || a.requesterStudentId === b.requesterStudentId
        || !haveSameCourseCodeSet(a.registeredCourseCodes, b.registeredCourseCodes)) continue;
      for (const next of b.desiredGroups) for (const c of groups.get(next) ?? []) {
        if (c.term !== a.term || !c.desiredGroups.includes(a.currentGroup)
          || new Set([a.currentGroup, b.currentGroup, c.currentGroup]).size !== 3
          || new Set([a.requesterStudentId, b.requesterStudentId, c.requesterStudentId]).size !== 3
          || !haveSameCourseCodeSet(a.registeredCourseCodes, c.registeredCourseCodes)) continue;
        const cycle = [a, b, c];
        found.set(multiWayCycleKey(cycle), cycle);
      }
    }
  }
  return [...found.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, cycle]) => cycle);
}
