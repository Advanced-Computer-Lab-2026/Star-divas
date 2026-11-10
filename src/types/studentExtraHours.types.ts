import type { AccountStatus, ExtraHoursPaymentChoice, SettlementOption, SettlementStatus, UserRole } from "@/constants";

export interface ExtraHoursActor { userId: string; role: UserRole; accountStatus: AccountStatus }
export interface ApprovedExtraHours {
  id: string;
  academicYear: string;
  season: string | null;
  requestedHours: number;
  courses: Array<{ code: string; creditHours: number; isRepeat: boolean; pricePerHour: number; subtotal: number }>;
  totalCost: number;
  coordinatorNote: string | null;
  resolvedAt: string | null;
  submittedAt: string;
  settlementOption: SettlementOption | null;
  settlementStatus: SettlementStatus;
  paymentChoice: ExtraHoursPaymentChoice | null;
  paymentChoiceVersion: number;
  gatewayPending?: boolean;
  gatewayAttemptId?: string | null;
  paymentReconciliationRequired?: boolean;
}

export interface ExtraHoursChoiceInput { choice: ExtraHoursPaymentChoice; expectedVersion: number }
export interface StudentExtraHoursChoiceRepositoryPort {
  account: StudentExtraHoursRepositoryPort["account"];
  choiceRequest(studentId: string, id: string): Promise<{
    details: unknown; coordinatorDecision: unknown; financialRecordId: unknown;
    reversedAt: unknown; settlementOption: unknown;
  } | null>;
  saveChoice(input: { studentId: string; requestId: string; choice: ExtraHoursPaymentChoice; expectedVersion: number; now: Date }): Promise<boolean>;
}
export interface ExtraHoursCursor { version: 1; userId: string; studentId: string; submittedAt: string; id: string }
export interface ExtraHoursQuery { limit: number; cursor?: ExtraHoursCursor }
export interface ApprovedExtraHoursPage { items: ApprovedExtraHours[]; nextCursor: string | null }
export interface StudentExtraHoursRepositoryPort {
  account(id: string): Promise<{ id: string; role: UserRole; accountStatus: AccountStatus; studentId?: string } | null>;
  approved(studentId: string, query: ExtraHoursQuery): Promise<unknown[]>;
}
