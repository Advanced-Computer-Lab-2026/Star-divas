const currencyFormat = new Intl.NumberFormat("en-GB", {
  style: "currency", currency: "EGP", currencyDisplay: "code",
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

/** Stored and serialized values stay in EGP. Accept only nonnegative two-decimal money. */
export function normalizeWalletAmount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  const rounded = Number(value.toFixed(2));
  if (!Number.isSafeInteger(Math.round(rounded * 100))) return null;
  // Compare in EGP and cap the tolerance: relative epsilon alone becomes large
  // enough to accept a real third decimal when the stored amount is very large.
  const tolerance = Math.min(0.0000001, Math.max(0.01, value) * Number.EPSILON * 2);
  if (Math.abs(value - rounded) > tolerance) return null;
  return rounded;
}

export function formatWalletAmount(value: number): string {
  return currencyFormat.format(value);
}
