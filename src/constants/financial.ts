// src/constants/financial.ts

/**
 * Financial settlement options, transaction record types, rates, and statuses.
 * @see docs/DATABASE.md Section: Standardized Enums and Formats
 */

export const SETTLEMENT_OPTIONS = [
  "wallet",
  "gateway",
  "installment",
] as const;
export type SettlementOption = (typeof SETTLEMENT_OPTIONS)[number];

/** Student intent; distinct from the method recorded by an actual settlement. */
export const EXTRA_HOURS_PAYMENT_CHOICES = ["payNow", "nextInstallment"] as const;
export type ExtraHoursPaymentChoice = (typeof EXTRA_HOURS_PAYMENT_CHOICES)[number];

export const SETTLEMENT_STATUSES = [
  "awaitingPaymentChoice",
  "paid",
  "deferredToNextInstallment",
  "failed",
  "cancelled",
  "refunded",
] as const;
export type SettlementStatus = (typeof SETTLEMENT_STATUSES)[number];

export const FINANCIAL_RECORD_TYPES = [
  "payment",
  "deferredCharge",
  "refund",
  "walletCredit",
  "walletDebit",
] as const;
export type FinancialRecordType = (typeof FINANCIAL_RECORD_TYPES)[number];

export const FINANCIAL_RECORD_STATUSES = [
  "paid",
  "deferred",
  "refunded",
  "cancelled",
  "failed",
] as const;
export type FinancialRecordStatus = (typeof FINANCIAL_RECORD_STATUSES)[number];

export const CURRENCIES = ["EGP"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const FINANCIAL_RATES = {
  CURRENCY: "EGP",
  REPEATED_COURSE_PER_HOUR: 1000,
  NEW_COURSE_PER_HOUR: 800,
} as const;
