export const MULTI_WAY_SWAP_STATUSES = ["pending", "completed", "declined", "expired"] as const;
export type MultiWaySwapStatus = (typeof MULTI_WAY_SWAP_STATUSES)[number];
