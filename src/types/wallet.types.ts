import type { AccountStatus, FinancialRecordStatus, FinancialRecordType, UserRole } from "@/constants";
import type { WalletMovementType } from "@/constants/wallet";

export interface WalletActor {
  userId: string;
  role: UserRole;
  accountStatus: AccountStatus;
}

export interface WalletMovement {
  id: string;
  type: WalletMovementType;
  direction: "credit" | "debit";
  amount: number;
  createdAt: string;
  referenceNumber: string;
  relatedRequestId: string | null;
  resultingBalance: number | null;
  status: FinancialRecordStatus;
}

export interface WalletPage {
  currency: "EGP";
  balance: { state: "available"; amount: number } | { state: "unavailable" };
  history:
    | { state: "available"; items: WalletMovement[]; nextCursor: string | null }
    | { state: "unavailable"; reason: "missingStudentId"; items: []; nextCursor: null };
}

export interface WalletCursor {
  version: 1;
  userId: string;
  studentId: string;
  createdAt: string;
  id: string;
}

export interface WalletQuery { limit: number; cursor?: WalletCursor }

/** Internal projections; only the allowlisted WalletPage is sent to clients. */
export interface WalletAccountRecord {
  id: string;
  role: UserRole;
  accountStatus: AccountStatus;
  studentId: string | null;
  walletBalance: number | null;
}

export interface WalletFinancialRecord {
  id: string;
  studentId: string;
  recordType: FinancialRecordType;
  settlementOption: string;
  currency: string;
  status: FinancialRecordStatus;
  amount: number;
  createdAt: Date;
  referenceNumber: string;
  extraHoursRequestId: string | null;
  resultingWalletBalance: number | null;
}

export interface WalletReadRepository {
  findAccount(userId: string): Promise<WalletAccountRecord | null>;
  findMovements(studentId: string, query: WalletQuery): Promise<WalletFinancialRecord[]>;
}
