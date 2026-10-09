import type { FinancialRecordStatus, FinancialRecordType } from "./financial";

/** One effective wallet movement per financial event; see docs/WALLET.md. */
export const WALLET_MOVEMENT_RECORD_TYPES = [
  "payment", "refund", "walletCredit", "walletDebit",
] as const satisfies readonly FinancialRecordType[];
export type WalletMovementType = (typeof WALLET_MOVEMENT_RECORD_TYPES)[number];

// Refunded payments retain their original debit; the refund is a separate credit.
export const WALLET_SETTLED_STATUSES = ["paid", "refunded"] as const satisfies readonly FinancialRecordStatus[];

export const WALLET_MOVEMENT_LABELS: Record<WalletMovementType, string> = {
  payment: "Payment debit",
  refund: "Refund credit",
  walletCredit: "Wallet credit",
  walletDebit: "Wallet debit",
};
