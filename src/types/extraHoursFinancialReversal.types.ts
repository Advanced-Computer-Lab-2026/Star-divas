import type {
  AccountStatus,
  UserRole,
} from "@/constants";

export interface ExtraHoursFinancialReversalActor {
  userId: string;
  role: UserRole;
  accountStatus: AccountStatus;
}

export interface ExtraHoursFinancialReversalResult {
  action: "refund" | "cancel";
  financialRecordId: string;
  referenceNumber: string;
  amount: number;
  walletBalance: number | null;
}

export interface ExtraHoursFinancialReversalRepository {
  findAccount(userId: string): Promise<{
    id: string;
    role: UserRole;
    accountStatus: AccountStatus;
  } | null>;
  reverseRecord(input: {
    financialRecordId: string;
    actorId: string;
    reason: string;
    refundReference: string;
    now: Date;
  }): Promise<ExtraHoursFinancialReversalResult>;
}
