export const EXTRA_HOURS_DECISIONS = ["pending", "approved", "rejected", "withdrawn"] as const;
export type ExtraHoursDecision = (typeof EXTRA_HOURS_DECISIONS)[number];
