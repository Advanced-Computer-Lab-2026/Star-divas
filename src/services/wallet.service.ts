import { FORMAT_PATTERNS } from "@/constants";
import { WALLET_MOVEMENT_RECORD_TYPES, WALLET_SETTLED_STATUSES, type WalletMovementType } from "@/constants/wallet";
import type {
  WalletActor, WalletCursor, WalletFinancialRecord, WalletMovement,
  WalletPage, WalletQuery, WalletReadRepository,
} from "@/types/wallet.types";
import { normalizeWalletAmount } from "@/utils/wallet.utils";

export class WalletAuthenticationError extends Error {}
export class WalletAccessError extends Error {}
export class WalletCursorError extends Error {}
export class WalletDataError extends Error {
  constructor() { super("Some wallet records are unavailable. Please contact university administration."); }
}

function requireActor(actor: WalletActor | null): WalletActor {
  if (!actor || actor.accountStatus !== "active" || !/^[a-f0-9]{24}$/i.test(actor.userId)) {
    throw new WalletAuthenticationError("Sign in to view your wallet.");
  }
  if (actor.role !== "advisingStudent") {
    throw new WalletAccessError("Wallets are available to advising students only.");
  }
  return actor;
}

function toMovement(record: WalletFinancialRecord, studentId: string): WalletMovement {
  const amount = normalizeWalletAmount(record.amount);
  const balance = record.resultingWalletBalance == null ? null : normalizeWalletAmount(record.resultingWalletBalance);
  if (record.studentId !== studentId || record.currency !== "EGP" || record.settlementOption !== "wallet" ||
    !WALLET_MOVEMENT_RECORD_TYPES.some(type => type === record.recordType) ||
    !WALLET_SETTLED_STATUSES.some(status => status === record.status) ||
    amount === null || amount <= 0 ||
    (record.resultingWalletBalance != null && balance === null) ||
    !(record.createdAt instanceof Date) || !Number.isFinite(record.createdAt.getTime()) ||
    typeof record.referenceNumber !== "string" || !record.referenceNumber.trim()) {
    throw new WalletDataError();
  }
  return {
    id: record.id, type: record.recordType as WalletMovementType,
    direction: record.recordType === "refund" || record.recordType === "walletCredit" ? "credit" : "debit",
    amount, createdAt: record.createdAt.toISOString(), referenceNumber: record.referenceNumber,
    relatedRequestId: record.extraHoursRequestId, resultingBalance: balance, status: record.status,
  };
}

/** Read-only wallet rules; the payment owner is responsible for all balance/ledger writes. */
export class WalletService {
  constructor(private readonly repository: WalletReadRepository) {}

  async getOwnWallet(actor: WalletActor | null, query: WalletQuery): Promise<WalletPage> {
    const viewer = requireActor(actor);
    const account = await this.repository.findAccount(viewer.userId);
    if (!account || account.id !== viewer.userId || account.accountStatus !== "active") {
      throw new WalletAuthenticationError("Sign in to view your wallet.");
    }
    if (account.role !== "advisingStudent") throw new WalletAccessError("Wallets are available to advising students only.");
    if (query.cursor && (query.cursor.userId !== viewer.userId || query.cursor.studentId !== account.studentId)) {
      throw new WalletCursorError("Refresh your wallet after changing accounts.");
    }

    const amount = account.walletBalance == null ? null : normalizeWalletAmount(account.walletBalance);
    if (account.walletBalance != null && amount === null) throw new WalletDataError();
    const balance: WalletPage["balance"] = amount === null ? { state: "unavailable" } : { state: "available", amount };
    if (!account.studentId || !FORMAT_PATTERNS.STUDENT_ID.test(account.studentId)) {
      return { currency: "EGP", balance, history: { state: "unavailable", reason: "missingStudentId", items: [], nextCursor: null } };
    }

    const studentId = account.studentId;
    const records = await this.repository.findMovements(studentId, query);
    const visible = records.slice(0, query.limit);
    const items = visible.map(record => toMovement(record, studentId));
    const last = items.at(-1);
    const cursor: WalletCursor | null = records.length > query.limit && last ? {
      version: 1, userId: viewer.userId, studentId: account.studentId, createdAt: last.createdAt, id: last.id,
    } : null;
    return {
      currency: "EGP", balance,
      history: {
        state: "available", items,
        nextCursor: cursor ? Buffer.from(JSON.stringify(cursor)).toString("base64url") : null,
      },
    };
  }
}
