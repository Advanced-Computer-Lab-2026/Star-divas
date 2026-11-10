export const EXTRA_HOURS_DECISIONS = ["pending", "approved", "rejected", "withdrawn"] as const;
export const EXTRA_HOURS_DECISION_LABELS = { pending: "Pending", approved: "Approved", rejected: "Rejected", withdrawn: "Withdrawn" } as const;
export const EXTRA_HOURS_SETTLEMENT_LABELS = { awaitingPaymentChoice: "Awaiting Payment Choice", paid: "Paid",
  deferredToNextInstallment: "Deferred to Next Installment", failed: "Failed", cancelled: "Cancelled", refunded: "Refunded" } as const;
