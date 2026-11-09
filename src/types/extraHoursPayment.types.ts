import type { ExtraHoursActor } from "./studentExtraHours.types";
export type PaymentActor = ExtraHoursActor;
export interface PaymentAccount { id: string; studentId?: string; role: string; accountStatus: string; walletBalance?: number; fullName: string; email: string }
export interface PaymentAttempt {
  id: string; requestId: string; userId: string; studentId: string; amount: number;
  status: "creating" | "pending" | "paid" | "failed"; orderId: number | null; transactionId: number | null;
}
export interface PaymentResult { status: "paid"; reference: string; amount: number; method: "wallet" | "gateway" }
export interface PaymentStore {
  account(id: string): Promise<PaymentAccount | null>;
  request(id: string, studentId: string): Promise<unknown | null>;
  references(term: string, courses: Array<{ code: string; creditHours: number }>): Promise<boolean>;
  paidRecord(id: string): Promise<{ reference: string; amount: number; method: string; status: string; requestId: string; studentId: string } | null>;
  debit(id: string, balance: number, nextBalance: number): Promise<void>;
  settle(requestId: string, recordId: string, method: "wallet" | "gateway", now: Date): Promise<void>;
  record(input: { id: string; requestId: string; studentId: string; term: string; amount: number; method: "wallet" | "gateway";
    reference: string; status: "paid" | "failed"; resultingBalance: number | null; now: Date }): Promise<void>;
  claim(attempt: PaymentAttempt, version: number): Promise<void>;
  attemptByOrder(order: number): Promise<PaymentAttempt | null>;
  finishAttempt(id: string, status: "paid" | "failed", transactionId: number): Promise<void>;
  failRequest(id: string): Promise<void>;
  newId(): string;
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
