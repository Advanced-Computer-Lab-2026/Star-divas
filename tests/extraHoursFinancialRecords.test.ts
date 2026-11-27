import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import ExtraHoursFinancialRecordDetailsDialog from "@/components/financial-records/extraHoursFinancialRecordDetailsDialog";
import ExtraHoursFinancialRecordList, {
  ExtraHoursFinancialRecordRow,
} from "@/components/financial-records/extraHoursFinancialRecordList";
import { ROLE_HOME_PATHS, USER_ROLES, type UserRole } from "@/constants";
import { createExtraHoursFinancialRecordHandler } from "@/lib/extraHoursFinancialRecordApi";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/session";
import { ExtraHoursFinancialRecordService, ExtraHoursFinancialRecordAccessError, ExtraHoursFinancialRecordAuthenticationError, ExtraHoursFinancialRecordCursorError, ExtraHoursFinancialRecordDataError } from "@/services/extraHoursFinancialRecord.service";
import type {
  ExtraHoursFinancialRecordActor,
  ExtraHoursFinancialRecord,
  ExtraHoursFinancialRecordProjection,
  ExtraHoursFinancialRecordReadRepository,
} from "@/types/extraHoursFinancialRecord.types";
import { extraHoursFinancialRecordQuerySchema } from "@/validators/extraHoursFinancialRecord.validator";
import {
  buildExtraHoursFinancialRecordSearchConditions,
  cairoDateRange,
} from "@/utils/extraHoursFinancialRecords.utils";
import { formatCairoDateTime } from "@/utils/format.utils";
import { navigationForRole } from "@/utils/navigation.utils";
import { proxy } from "@/proxy";

process.env.SESSION_SECRET = "extra-hours-financial-records-test-secret";

const staffId = "000000000000000000000001";
const recordId = "000000000000000000000101";
const requestId = "000000000000000000000301";
const otherId = "000000000000000000000002";
const actor: ExtraHoursFinancialRecordActor = {
  userId: staffId, role: "coordinator", accountStatus: "active",
};

function row(changes: Partial<ExtraHoursFinancialRecordProjection> = {}): ExtraHoursFinancialRecordProjection {
  return {
    id: recordId,
    studentId: "64-00001",
    studentName: "Example Student",
    extraHoursRequestId: requestId,
    requestStudentId: "64-00001",
    requestedHours: 2,
    amount: 1600,
    currency: "EGP",
    settlementOption: "gateway",
    referenceNumber: "TXN-EXAMPLE-001",
    installmentPeriod: null,
    recordType: "payment",
    status: "paid",
    reversalReason: null,
    reversedBy: null,
    reversedAt: null,
    createdAt: new Date("2026-10-09T10:00:00.000Z"),
    ...changes,
  };
}

function fixture(role: UserRole = actor.role) {
  let account: { id: string; role: UserRole; accountStatus: "active" | "inactive" } | null =
    { id: staffId, role, accountStatus: "active" };
  let records = [row()];
  const calls: unknown[][] = [];
  const repository: ExtraHoursFinancialRecordReadRepository = {
    async findAccount(id) { calls.push(["account", id]); return account; },
    async findRecords(query) { calls.push(["records", query]); return records; },
  };
  const service = new ExtraHoursFinancialRecordService(repository);
  return {
    service,
    calls,
    setAccount(value: typeof account | null) { account = value; },
    setRecords(value: ExtraHoursFinancialRecordProjection[]) { records = value; },
    handler(viewer: ExtraHoursFinancialRecordActor | null = actor) {
      return createExtraHoursFinancialRecordHandler(async () => viewer, service);
    },
  };
}

for (const role of USER_ROLES) {
  test(`${role} financial-record access matches the role policy`, async () => {
    const f = fixture(role);
    const viewer = { ...actor, role };
    const response = await f.handler(viewer)(new Request("http://localhost/api/financial-records/extra-hours"));
    const allowed = role === "coordinator" || role === "administrator";
    assert.equal(response.status, allowed ? 200 : 403);
    assert.equal(navigationForRole(role, "/profile").links.some(link => link.href ===
      (role === "coordinator" ? "/coordinator/financial-records" : "/admin/financial-records")), allowed);

    for (const pathname of ["/coordinator/financial-records", "/admin/financial-records"]) {
      const token = createSessionToken(staffId, new Date(Date.now() + 60_000), undefined, role);
      const page = proxy(new NextRequest(`http://localhost${pathname}`, {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      }));
      const pathAllowed = pathname.startsWith("/coordinator/")
        ? role === "coordinator"
        : role === "administrator";
      assert.equal(page.headers.get("location"), pathAllowed ? null : `http://localhost${ROLE_HOME_PATHS[role]}`);
    }
  });
}

test("DTO contains only the linked student, request and financial details", async () => {
  const f = fixture();
  const data = await f.service.list(actor, { limit: 20 });
  assert.deepEqual(data.items[0], {
    id: recordId,
    student: { studentId: "64-00001", fullName: "Example Student" },
    request: { id: requestId, requestedHours: 2 },
    amount: 1600,
    currency: "EGP",
    settlementOption: "gateway",
    referenceNumber: "TXN-EXAMPLE-001",
    installmentPeriod: null,
    recordType: "payment",
    status: "paid",
    reversalReason: null,
    reversedBy: null,
    reversedAt: null,
    createdAt: "2026-10-09T10:00:00.000Z",
  });
  assert.equal(JSON.stringify(data).includes("passwordHash"), false);
  assert.equal(JSON.stringify(data).includes("studentId"), true);
});

test("lists the documented record statuses and settlement options without normalizing history", async () => {
  const f = fixture();
  f.setRecords([
    row({ status: "paid", settlementOption: "wallet", recordType: "payment" }),
    row({ id: "000000000000000000000102", status: "deferred", settlementOption: "installment", recordType: "deferredCharge", installmentPeriod: "Spring installment" }),
    row({ id: "000000000000000000000103", status: "failed", settlementOption: "gateway" }),
    row({ id: "000000000000000000000104", status: "cancelled", settlementOption: "installment" }),
    row({ id: "000000000000000000000105", status: "refunded", settlementOption: "gateway", recordType: "refund" }),
  ]);
  const data = await f.service.list(actor, { limit: 20 });
  assert.deepEqual(data.items.map(item => item.status), ["paid", "deferred", "failed", "cancelled", "refunded"]);
  assert.deepEqual(data.items.map(item => item.settlementOption), ["wallet", "installment", "gateway", "installment", "gateway"]);
  assert.equal(data.items[1].installmentPeriod, "Spring installment");
});

test("service rechecks active account and role before reading records", async () => {
  const f = fixture();
  for (const value of [
    null,
    { id: otherId, role: "coordinator" as const, accountStatus: "active" as const },
    { id: staffId, role: "coordinator" as const, accountStatus: "inactive" as const },
  ]) {
    f.setAccount(value);
    await assert.rejects(f.service.list(actor, { limit: 20 }), ExtraHoursFinancialRecordAuthenticationError);
  }
  f.setAccount({ id: staffId, role: "administrator", accountStatus: "active" });
  await assert.rejects(f.service.list(actor, { limit: 20 }), ExtraHoursFinancialRecordAccessError);
  const priorCalls = f.calls.length;
  await assert.rejects(f.service.list({ ...actor, role: "advisor" }, { limit: 20 }), ExtraHoursFinancialRecordAccessError);
  assert.equal(f.calls.length, priorCalls);
});

test("rejects unlinked, cross-student, malformed and invalid-money rows explicitly", async () => {
  const f = fixture();
  for (const changes of [
    { extraHoursRequestId: "" },
    { requestStudentId: "64-99999" },
    { studentName: null },
    { requestedHours: 0 },
    { amount: 0 },
    { amount: 12.345 },
    { currency: "USD" },
    { settlementOption: "cash" },
    { recordType: "adjustment" },
    { status: "processing" },
    { referenceNumber: "" },
    { createdAt: new Date("invalid") },
  ]) {
    f.setRecords([row(changes)]);
    await assert.rejects(f.service.list(actor, { limit: 20 }), ExtraHoursFinancialRecordDataError);
  }
});

test("cursor is stable, paginated and bound to the current staff account", async () => {
  const f = fixture();
  f.setRecords([row(), row({
    id: "000000000000000000000100",
    createdAt: new Date("2026-10-09T10:00:00.000Z"),
  })]);
  const data = await f.service.list(actor, { limit: 1 });
  assert.equal(data.items.length, 1);
  assert.ok(data.nextCursor);

  f.setRecords([row(), row({ id: "000000000000000000000100" })]);
  const first = await f.service.list(actor, { limit: 1 });
  assert.ok(first.nextCursor);
  const query = extraHoursFinancialRecordQuerySchema.parse({ cursor: first.nextCursor });
  assert.equal(query.cursor?.id, recordId);
  assert.equal(query.cursor?.createdAt, row().createdAt.toISOString());
  assert.equal(query.cursor?.search, null);
  await assert.rejects(
    f.service.list(actor, { ...query, cursor: { ...query.cursor!, userId: otherId } }),
    ExtraHoursFinancialRecordCursorError,
  );
});

test("search query is trimmed, bounded, and searches the documented fields safely", async () => {
  const parsed = extraHoursFinancialRecordQuerySchema.parse({ search: "  txn-123  " });
  assert.equal(parsed.search, "txn-123");
  assert.equal(extraHoursFinancialRecordQuerySchema.parse({ search: "   " }).search, undefined);
  assert.throws(() => extraHoursFinancialRecordQuerySchema.parse({ search: "x".repeat(101) }));
  assert.deepEqual(buildExtraHoursFinancialRecordSearchConditions("64-00001"), [
    { studentId: "64-00001" },
    { referenceNumber: { $regex: "64-00001", $options: "i" } },
  ]);
  assert.deepEqual(buildExtraHoursFinancialRecordSearchConditions(requestId), [
    { studentId: requestId },
    { referenceNumber: { $regex: requestId, $options: "i" } },
    { extraHoursRequestId: requestId },
  ]);
  assert.deepEqual(buildExtraHoursFinancialRecordSearchConditions("TXN.+123")[1], {
    referenceNumber: { $regex: "TXN\\.\\+123", $options: "i" },
  });

  const f = fixture();
  await f.service.list(actor, { limit: 20, search: "64-00001" });
  assert.deepEqual(f.calls.at(-1), ["records", { limit: 20, search: "64-00001" }]);
});

test("search cursor is bound to the normalized search term", async () => {
  const f = fixture();
  f.setRecords([row(), row({ id: "000000000000000000000100" })]);
  const first = await f.service.list(actor, { limit: 1, search: "TXN-EXAMPLE" });
  assert.ok(first.nextCursor);
  const cursor = extraHoursFinancialRecordQuerySchema.parse({ search: "TXN-EXAMPLE", cursor: first.nextCursor });
  assert.equal(cursor.cursor?.search, "TXN-EXAMPLE");
  await assert.rejects(
    f.service.list(actor, { ...cursor, search: "another-reference" }),
    ExtraHoursFinancialRecordCursorError,
  );
});

test("date, settlement and status filters validate, including inclusive range order", () => {
  assert.deepEqual(extraHoursFinancialRecordQuerySchema.parse({
    fromDate: "2026-11-01",
    toDate: "2026-11-03",
    settlementOption: "installment",
    status: "deferred",
  }), {
    limit: 20,
    fromDate: "2026-11-01",
    toDate: "2026-11-03",
    settlementOption: "installment",
    status: "deferred",
  });
  for (const query of [
    { fromDate: "2026-02-30" },
    { toDate: "2026-11-01", fromDate: "2026-11-02" },
    { settlementOption: "cash" },
    { status: "processing" },
  ]) {
    assert.throws(() => extraHoursFinancialRecordQuerySchema.parse(query));
  }
});

test("date filters use Cairo midnight boundaries and include the full end date", () => {
  assert.deepEqual(cairoDateRange("2026-11-03", "2026-11-03"), {
    $gte: new Date("2026-11-02T22:00:00.000Z"),
    $lt: new Date("2026-11-03T22:00:00.000Z"),
  });
  assert.deepEqual(cairoDateRange("2026-11-03"), {
    $gte: new Date("2026-11-02T22:00:00.000Z"),
  });
  assert.deepEqual(cairoDateRange(undefined, "2026-11-03"), {
    $lt: new Date("2026-11-03T22:00:00.000Z"),
  });
});

test("filters are passed to the read repository and search cursor is bound to filter state", async () => {
  const f = fixture();
  const filters = {
    fromDate: "2026-11-01",
    toDate: "2026-11-03",
    settlementOption: "installment" as const,
    status: "deferred" as const,
  };
  await f.service.list(actor, { limit: 20, search: "64-00001", ...filters });
  assert.deepEqual(f.calls.at(-1), ["records", { limit: 20, search: "64-00001", ...filters }]);

  f.setRecords([row(), row({ id: "000000000000000000000100" })]);
  const first = await f.service.list(actor, { limit: 1, search: "64-00001", ...filters });
  assert.ok(first.nextCursor);
  const query = extraHoursFinancialRecordQuerySchema.parse({
    search: "64-00001",
    ...filters,
    cursor: first.nextCursor,
  });
  assert.deepEqual(query.cursor?.filters, filters);
  await assert.rejects(
    f.service.list(actor, { ...query, status: "paid" }),
    ExtraHoursFinancialRecordCursorError,
  );
});

test("staff list renders search and all filter controls", () => {
  const markup = renderToStaticMarkup(createElement(ExtraHoursFinancialRecordList));
  assert.ok(markup.includes('label for="'));
  assert.ok(markup.includes("Search financial records"));
  assert.ok(markup.includes("Student IDs match exactly"));
  assert.ok(markup.includes("references match any part, ignoring case"));
  for (const label of ["From date", "To date", "Settlement option", "Status", "Filters", ">Apply<", "Export CSV", "Export PDF"]) {
    assert.ok(markup.includes(label));
  }
});

test("financial-record row exposes an accessible details action", () => {
  const record: ExtraHoursFinancialRecord = {
    id: recordId,
    student: { studentId: "64-00001", fullName: "Example Student" },
    request: { id: requestId, requestedHours: 2 },
    amount: 1600,
    currency: "EGP",
    settlementOption: "gateway",
    referenceNumber: "TXN-EXAMPLE-001",
    installmentPeriod: null,
    recordType: "payment",
    status: "paid",
    reversalReason: "Request cancelled after settlement.",
    reversedBy: staffId,
    reversedAt: "2026-10-10T12:30:00.000Z",
    createdAt: "2026-10-09T10:00:00.000Z",
  };
  const markup = renderToStaticMarkup(createElement(ExtraHoursFinancialRecordRow, {
    record,
    onSelect() {},
  }));
  assert.ok(markup.includes('type="button"'));
  assert.ok(markup.includes(`aria-label="View details for financial record ${recordId}"`));
  assert.ok(markup.includes("View details"));
});

test("financial-record details dialog shows linked and financial fields with an accessible title", () => {
  const record: ExtraHoursFinancialRecord = {
    id: recordId,
    student: { studentId: "64-00001", fullName: "Example Student" },
    request: { id: requestId, requestedHours: 2 },
    amount: 1600,
    currency: "EGP",
    settlementOption: "gateway",
    referenceNumber: "TXN-EXAMPLE-001",
    installmentPeriod: "Winter installment",
    recordType: "payment",
    status: "paid",
    reversalReason: "Request cancelled after settlement.",
    reversedBy: staffId,
    reversedAt: "2026-10-10T12:30:00.000Z",
    createdAt: "2026-10-09T10:00:00.000Z",
  };
  const markup = renderToStaticMarkup(createElement(ExtraHoursFinancialRecordDetailsDialog, {
    record,
    onClose() {},
    onReversed() {},
    canReverseDirectly: true,
  }));
  assert.ok(markup.includes('aria-labelledby="financial-record-details-title"'));
  assert.ok(markup.includes('id="financial-record-details-title"'));
  for (const value of [
    "Example Student",
    "64-00001",
    requestId,
    "2 extra hours",
    "EGP",
    "Gateway",
    "TXN-EXAMPLE-001",
    "Winter installment",
    "Payment",
    "Paid",
    "Request cancelled after settlement.",
    staffId,
    "Reversed on",
    formatCairoDateTime("2026-10-10T12:30:00.000Z"),
    "Refund this payment",
    "Reason for reversal",
    "Refund to wallet",
    recordId,
    "Relevant date",
    "Cairo time",
    "Close",
  ]) {
    assert.ok(markup.includes(value), `Expected details dialog to include ${value}`);
  }
});

test("HTTP handler validates parameters, rejects duplicate parameters and returns private responses", async () => {
  const f = fixture();
  const handler = f.handler();
  const success = await handler(new Request("http://localhost/api/financial-records/extra-hours?limit=1"));
  assert.equal(success.status, 200);
  assert.equal(success.headers.get("cache-control"), "private, no-store");
  assert.equal(success.headers.get("vary"), "Cookie");
  assert.equal((await success.json() as { success: boolean }).success, true);
  const filtered = await handler(new Request(
    "http://localhost/api/financial-records/extra-hours?fromDate=2026-11-01&toDate=2026-11-03&settlementOption=installment&status=deferred",
  ));
  assert.equal(filtered.status, 200);
  assert.deepEqual(f.calls.at(-1), ["records", {
    limit: 20,
    fromDate: "2026-11-01",
    toDate: "2026-11-03",
    settlementOption: "installment",
    status: "deferred",
  }]);

  for (const url of [
    "http://localhost/api/financial-records/extra-hours?limit=51",
    "http://localhost/api/financial-records/extra-hours?limit=1&limit=2",
    "http://localhost/api/financial-records/extra-hours?studentId=64-00001",
    "http://localhost/api/financial-records/extra-hours?search=x&unknown=1",
    `http://localhost/api/financial-records/extra-hours?search=${"x".repeat(101)}`,
    "http://localhost/api/financial-records/extra-hours?cursor=garbage",
  ]) {
    const response = await handler(new Request(url));
    assert.equal(response.status, 400);
  }
  const unauthorized = await f.handler(null)(new Request("http://localhost/api/financial-records/extra-hours"));
  assert.equal(unauthorized.status, 401);
});
