import type { ExtraHoursActor } from "./studentExtraHours.types";
export type PaymentActor = ExtraHoursActor;
export interface PaymentAccount { id: string; studentId?: string; role: string; accountStatus: string; walletBalance?: number; fullName: string; email: string }
export interface PaymentAttempt {
  id: string; requestId: string; userId: string; studentId: string; amount: number;
  status: "creating" | "pending" | "paid" | "failed" | "cancelled" | "reconciliation"; orderId: number | null; transactionId: number | null;
  terminalVerifiedAt?: string | null; previousAttemptId?: string | null; supersededBy?: string | null;
}
export interface PaymentResult { status: "paid"; reference: string; amount: number; method: "wallet" | "gateway" }
export interface Installment { id: string; label: string; dueAt: string; version: number }
export interface DeferredResult { status: "deferredToNextInstallment"; reference: string; amount: number; installment: Installment; confirmedAt: string }
export type InstallmentPreview = { state: "available"; amount: number; installment: Installment } |
  { state: "unavailable"; message: string } | { state: "confirmed"; confirmation: DeferredResult };
export interface PaymentStore {
  account(id: string): Promise<PaymentAccount | null>;
  request(id: string, studentId: string): Promise<unknown | null>;
  references(term: string, courses: Array<{ code: string; creditHours: number }>): Promise<boolean>;
  paidRecord(id: string): Promise<{ reference: string; amount: number; method: string; status: string; requestId: string; studentId: string; term?: string; currency?: string; recordType?: string; confirmedAt?: string } | null>;
  hasRecordReference(reference: string): Promise<boolean>;
  debit(id: string, balance: number, nextBalance: number): Promise<void>;
  settle(requestId: string, recordId: string, method: "wallet" | "gateway", now: Date): Promise<void>;
  record(input: { id: string; requestId: string; studentId: string; term: string; amount: number; method: "wallet" | "gateway";
    reference: string; status: "paid" | "failed" | "cancelled"; resultingBalance: number | null; now: Date }): Promise<void>;
  claim(attempt: PaymentAttempt, version: number): Promise<void>;
  attemptByOrder(order: number): Promise<PaymentAttempt | null>;
  finishAttempt(id: string, status: "paid" | "failed" | "cancelled", transactionId: number): Promise<void>;
  failRequest(id: string, status?: "failed" | "cancelled"): Promise<void>;
  attemptById(id: string): Promise<PaymentAttempt | null>;
  claimRetry(attempt: PaymentAttempt, previousId: string, version: number): Promise<void>;
  reconcileAttempt(requestId: string, attemptId: string, transactionId: number): Promise<void>;
  newId(): string;
  nextInstallment(studentId: string, now: Date): Promise<unknown | null>;
  lockInstallment(installment: Installment, studentId: string): Promise<void>;
  touchAccount(userId: string, studentId: string): Promise<void>;
  recordDeferred(input: { id: string; requestId: string; studentId: string; term: string; amount: number; reference: string; installment: Installment; now: Date }): Promise<void>;
  defer(requestId: string, recordId: string, version: number, now: Date): Promise<void>;
  deferredRecord(id: string): Promise<unknown | null>;
}
export interface PaymentRepository {
  transaction<T>(work: (store: PaymentStore) => Promise<T>): Promise<T>;
  bindOrder(attemptId: string, orderId: number): Promise<void>;
}
export interface PaymobTransaction {
  id: number; order: { id: number }; amount_cents: number; currency: string; integration_id: number;
  success: boolean; pending: boolean; is_auth: boolean; is_capture: boolean; is_refunded: boolean;
  is_voided: boolean; is_standalone_payment: boolean; error_occured: boolean; has_parent_transaction: boolean;
}
export interface PaymobPort {
  assertConfigured(): void;
  create(input: { attemptId: string; amount: number; fullName: string; email: string; phone: string }): Promise<{ orderId: number; checkoutUrl: string }>;
}
