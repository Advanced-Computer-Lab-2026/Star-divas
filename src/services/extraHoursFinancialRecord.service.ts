import {
  FINANCIAL_RECORD_STATUSES,
  FINANCIAL_RECORD_TYPES,
  FORMAT_PATTERNS,
  SETTLEMENT_OPTIONS,
} from "@/constants";
import type {
  ExtraHoursFinancialRecordActor,
  ExtraHoursFinancialRecordExportQuery,
  ExtraHoursFinancialRecordPage,
  ExtraHoursFinancialRecordProjection,
  ExtraHoursFinancialRecordQuery,
  ExtraHoursFinancialRecordReadRepository,
} from "@/types/extraHoursFinancialRecord.types";
import { normalizeWalletAmount } from "@/utils/wallet.utils";
import {
  extraHoursFinancialRecordCursorFilters,
  extraHoursFinancialRecordFilterKey,
} from "@/utils/extraHoursFinancialRecords.utils";

export class ExtraHoursFinancialRecordAuthenticationError extends Error {}
export class ExtraHoursFinancialRecordAccessError extends Error {}
export class ExtraHoursFinancialRecordCursorError extends Error {}
export class ExtraHoursFinancialRecordDataError extends Error {
  constructor() {
    super("Some extra-hours financial records are unavailable. Please contact university administration.");
  }
}

function includes<const T extends readonly string[]>(values: T, value: string): value is T[number] {
  return values.some(candidate => candidate === value);
}

function isStaffRole(role: string): role is "coordinator" | "administrator" {
  return role === "coordinator" || role === "administrator";
}

function requireActor(actor: ExtraHoursFinancialRecordActor | null): ExtraHoursFinancialRecordActor {
  if (!actor || actor.accountStatus !== "active" || !/^[a-f0-9]{24}$/i.test(actor.userId)) {
    throw new ExtraHoursFinancialRecordAuthenticationError("Sign in to view financial records.");
  }
  if (!isStaffRole(actor.role)) throw new ExtraHoursFinancialRecordAccessError("You cannot view financial records.");
  return actor;
}

function toRecord(record: ExtraHoursFinancialRecordProjection): ExtraHoursFinancialRecordPage["items"][number] {
  const amount = normalizeWalletAmount(record.amount);
  if (typeof record.id !== "string" ||
    !/^[a-f0-9]{24}$/i.test(record.id) ||
    typeof record.studentId !== "string" ||
    !FORMAT_PATTERNS.STUDENT_ID.test(record.studentId) ||
    typeof record.studentName !== "string" ||
    !record.studentName.trim() ||
    record.requestStudentId !== record.studentId ||
    typeof record.extraHoursRequestId !== "string" ||
    !/^[a-f0-9]{24}$/i.test(record.extraHoursRequestId) ||
    !Number.isSafeInteger(record.requestedHours) ||
    (record.requestedHours ?? 0) <= 0 ||
    amount === null || amount <= 0 ||
    record.currency !== "EGP" ||
    !includes(SETTLEMENT_OPTIONS, record.settlementOption) ||
    !includes(FINANCIAL_RECORD_TYPES, record.recordType) ||
    !includes(FINANCIAL_RECORD_STATUSES, record.status) ||
    (record.reversalReason !== null && typeof record.reversalReason !== "string") ||
    (record.reversedBy !== null && (typeof record.reversedBy !== "string" ||
      !/^[a-f0-9]{24}$/i.test(record.reversedBy))) ||
    (record.reversedAt !== null && (!(record.reversedAt instanceof Date) ||
      !Number.isFinite(record.reversedAt.getTime()))) ||
    typeof record.referenceNumber !== "string" ||
    !record.referenceNumber.trim() ||
    (record.installmentPeriod !== null && typeof record.installmentPeriod !== "string") ||
    !(record.createdAt instanceof Date) ||
    !Number.isFinite(record.createdAt.getTime())) {
    throw new ExtraHoursFinancialRecordDataError();
  }

  return {
    id: record.id,
    student: { studentId: record.studentId, fullName: record.studentName },
    request: { id: record.extraHoursRequestId, requestedHours: record.requestedHours! },
    amount,
    currency: "EGP",
    settlementOption: record.settlementOption,
    referenceNumber: record.referenceNumber,
    installmentPeriod: record.installmentPeriod,
    recordType: record.recordType,
    status: record.status,
    reversalReason: record.reversalReason,
    reversedBy: record.reversedBy,
    reversedAt: record.reversedAt?.toISOString() ?? null,
    createdAt: record.createdAt.toISOString(),
  };
}

export class ExtraHoursFinancialRecordService {
  constructor(private readonly repository: ExtraHoursFinancialRecordReadRepository) {}

  async list(actor: ExtraHoursFinancialRecordActor | null, query: ExtraHoursFinancialRecordQuery): Promise<ExtraHoursFinancialRecordPage> {
    const viewer = requireActor(actor);
    const account = await this.repository.findAccount(viewer.userId);
    if (!account || account.id !== viewer.userId || account.accountStatus !== "active") {
      throw new ExtraHoursFinancialRecordAuthenticationError("Sign in to view financial records.");
    }
    if (account.role !== viewer.role || !isStaffRole(account.role)) {
      throw new ExtraHoursFinancialRecordAccessError("You cannot view financial records.");
    }
    if (query.cursor && (query.cursor.userId !== viewer.userId ||
      query.cursor.search !== (query.search ?? null) ||
      JSON.stringify(query.cursor.filters) !== extraHoursFinancialRecordFilterKey(query))) {
      throw new ExtraHoursFinancialRecordCursorError("Refresh the financial-record list after changing search or filters.");
    }

    const records = await this.repository.findRecords(query);
    const items = records.slice(0, query.limit).map(toRecord);
    const last = items.at(-1);
    const nextCursor: ExtraHoursFinancialRecordPage["nextCursor"] =
      records.length > query.limit && last
        ? Buffer.from(JSON.stringify({
          version: 1,
          userId: viewer.userId,
          search: query.search ?? null,
          filters: extraHoursFinancialRecordCursorFilters(query),
          createdAt: last.createdAt,
          id: last.id,
        })).toString("base64url")
        : null;
    return { items, nextCursor };
  }

  async listAll(
    actor: ExtraHoursFinancialRecordActor | null,
    query: ExtraHoursFinancialRecordExportQuery,
  ): Promise<ExtraHoursFinancialRecordPage["items"]> {
    const viewer = requireActor(actor);
    const items: ExtraHoursFinancialRecordPage["items"] = [];
    let cursor: ExtraHoursFinancialRecordQuery["cursor"];

    while (true) {
      const page = await this.list(viewer, {
        ...query,
        limit: 50,
        ...(cursor ? { cursor } : {}),
      });
      items.push(...page.items);
      if (!page.nextCursor) return items;

      const last = page.items.at(-1);
      if (!last) return items;
      cursor = {
        version: 1,
        userId: viewer.userId,
        search: query.search ?? null,
        filters: extraHoursFinancialRecordCursorFilters(query),
        createdAt: last.createdAt,
        id: last.id,
      };
    }
  }
}
