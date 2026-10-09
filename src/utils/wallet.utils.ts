const currencyFormat = new Intl.NumberFormat("en-GB", {
  style: "currency", currency: "EGP", currencyDisplay: "code",
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

/** Stored and serialized values stay in EGP. Accept only nonnegative two-decimal money. */
export function normalizeWalletAmount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  const scaled = value * 100;
  const rounded = Math.round(scaled);
  if (!Number.isSafeInteger(rounded)) return null;
  // Allow floating-point representation noise, never a material third decimal.
  if (Math.abs(scaled - rounded) > Math.max(1, Math.abs(scaled)) * Number.EPSILON * 2) return null;
  return rounded / 100;
}

export function formatWalletAmount(value: number): string {
  return currencyFormat.format(value);
}
