import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { FinancialRecord } from "@/models/FinancialRecord";
import { User } from "@/models/User";
import { WALLET_MOVEMENT_RECORD_TYPES, WALLET_SETTLED_STATUSES } from "@/constants/wallet";
import type { WalletAccountRecord, WalletFinancialRecord, WalletQuery, WalletReadRepository } from "@/types/wallet.types";

export class WalletRepository implements WalletReadRepository {
  async findAccount(userId: string): Promise<WalletAccountRecord | null> {
    await connectToDatabase();
    const user = await User.findById(userId).select("_id role accountStatus studentId walletBalance").lean().exec();
    return user ? {
      id: String(user._id), role: user.role, accountStatus: user.accountStatus,
      studentId: user.studentId ?? null, walletBalance: user.walletBalance ?? null,
    } : null;
  }

  async findMovements(studentId: string, query: WalletQuery): Promise<WalletFinancialRecord[]> {
    await connectToDatabase();
    const cursor = query.cursor;
    const records = await FinancialRecord.find({
      studentId,
      settlementOption: "wallet",
      recordType: { $in: WALLET_MOVEMENT_RECORD_TYPES },
      status: { $in: WALLET_SETTLED_STATUSES },
      ...(cursor ? { $or: [
        { createdAt: { $lt: new Date(cursor.createdAt) } },
        { createdAt: new Date(cursor.createdAt), _id: { $lt: new Types.ObjectId(cursor.id) } },
      ] } : {}),
    }).select("_id studentId recordType settlementOption currency status amount createdAt referenceNumber extraHoursRequestId resultingWalletBalance")
      .sort({ createdAt: -1, _id: -1 }).limit(query.limit + 1).lean().exec();
    return records.map(record => ({
      id: String(record._id), studentId: record.studentId, recordType: record.recordType,
      settlementOption: record.settlementOption, currency: record.currency, status: record.status,
      amount: record.amount, createdAt: record.createdAt, referenceNumber: record.referenceNumber,
      extraHoursRequestId: record.extraHoursRequestId ? String(record.extraHoursRequestId) : null,
      resultingWalletBalance: record.resultingWalletBalance ?? null,
    }));
  }
}

export const walletRepository = new WalletRepository();
