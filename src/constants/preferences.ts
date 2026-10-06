export const PREFERENCE_KINDS = [
  "preferDay",
  "avoidDay",
  "preferTimeRange",
  "avoidTimeRange",
  "preferGroup",
  "dayOff",
] as const;

export type PreferenceKind = (typeof PREFERENCE_KINDS)[number];

export const PREFERENCE_KIND_LABELS: Record<PreferenceKind, string> = {
  preferDay: "Preferred day",
  avoidDay: "Avoided day",
  preferTimeRange: "Preferred time range",
  avoidTimeRange: "Avoided time range",
  preferGroup: "Preferred group",
  dayOff: "Desired day off",
};
