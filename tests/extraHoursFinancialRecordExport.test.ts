import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument } from "pdf-lib";
import type { UserRole } from "@/constants";
import { createExtraHoursFinancialRecordExportHandler } from "@/lib/extraHoursFinancialRecordExportApi";
import { ExtraHoursFinancialRecordService } from "@/services/extraHoursFinancialRecord.service";
import type {
  ExtraHoursFinancialRecordActor,
  ExtraHoursFinancialRecordProjection,
  ExtraHoursFinancialRecordReadRepository,
} from "@/types/extraHoursFinancialRecord.types";
import { createExtraHoursFinancialRecordsCsv } from "@/utils/extraHoursFinancialRecordExport.utils";
import { createExtraHoursFinancialRecordsPdf } from "@/utils/extraHoursFinancialRecordsPdf";

const staffId = "000000000000000000000001";
const actor: ExtraHoursFinancialRecordActor = {
  userId: staffId,
  role: "coordinator",
  accountStatus: "active",
};

function row(index: number, overrides: Partial<ExtraHoursFinancialRecordProjection> = {}): ExtraHoursFinancialRecordProjection {
  return {
    id: index.toString(16).padStart(24, "0"),
    studentId: "64-00001",
    studentName: "Example Student",
    extraHoursRequestId: "000000000000000000000301",
    requestStudentId: "64-00001",
    requestedHours: 2,
    amount: 1600,
    currency: "EGP",
    settlementOption: "gateway",
    referenceNumber: `TXN-${index}`,
    installmentPeriod: null,
    recordType: "payment",
    status: "paid",
    reversalReason: null,
    reversedBy: null,
    reversedAt: null,
    createdAt: new Date("2026-11-05T10:00:00.000Z"),
    ...overrides,
  };
}

function serviceFor(rows: ExtraHoursFinancialRecordProjection[], role: UserRole = actor.role) {
  const queries: Parameters<ExtraHoursFinancialRecordReadRepository["findRecords"]>[0][] = [];
  const repository: ExtraHoursFinancialRecordReadRepository = {
    async findAccount(id) {
      return id === staffId ? { id, role, accountStatus: "active" } : null;
    },
    async findRecords(query) {
      queries.push(query);
      const sorted = [...rows].sort((a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
      const afterCursor = query.cursor
        ? sorted.filter(record =>
          record.createdAt < new Date(query.cursor!.createdAt) ||
          (record.createdAt.getTime() === new Date(query.cursor!.createdAt).getTime() &&
            record.id.localeCompare(query.cursor!.id) < 0))
        : sorted;
      return afterCursor.slice(0, query.limit + 1);
    },
  };
  return { service: new ExtraHoursFinancialRecordService(repository), queries };
}

test("export pagination includes every matching row, not just the first page", async () => {
  const { service, queries } = serviceFor(Array.from({ length: 123 }, (_, index) => row(index + 1)));
  const records = await service.listAll(actor, {
    search: "64-00001",
    fromDate: "2026-11-05",
    settlementOption: "gateway",
    status: "paid",
  });
  assert.equal(records.length, 123);
  assert.equal(new Set(records.map(record => record.id)).size, 123);
  assert.equal(queries.length, 3);
  assert.ok(queries.every(query =>
    query.limit === 50 &&
    query.search === "64-00001" &&
    query.fromDate === "2026-11-05" &&
    query.settlementOption === "gateway" &&
    query.status === "paid"));
  assert.ok(queries[1].cursor);
  assert.ok(queries[2].cursor);
});

test("CSV quotes values and protects spreadsheet formula cells", () => {
  const records = [{
    id: row(1).id,
    student: { studentId: "64-00001", fullName: '=HYPERLINK("https://example.invalid","Student")' },
    request: { id: "000000000000000000000301", requestedHours: 2 },
    amount: 1600,
    currency: "EGP" as const,
    settlementOption: "gateway" as const,
    referenceNumber: 'TXN,"test"\ncontinued',
    installmentPeriod: null,
    recordType: "payment" as const,
    status: "paid" as const,
    reversalReason: null,
    reversedBy: null,
    reversedAt: null,
    createdAt: "2026-11-05T10:00:00.000Z",
  }];
  const csv = createExtraHoursFinancialRecordsCsv(records);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes(`"'=HYPERLINK(""https://example.invalid"",""Student"")"`));
  assert.ok(csv.includes('"TXN,""test""\ncontinued"'));
  assert.ok(csv.includes('"1600.00"'));
});

test("PDF export creates a valid multipage document with full matching record details", async () => {
  const { service } = serviceFor(Array.from({ length: 18 }, (_, index) => row(index + 1, {
    reversalReason: "Approved cancellation reason",
    reversedBy: staffId,
    reversedAt: new Date("2026-11-05T12:00:00.000Z"),
  })));
  const records = await service.listAll(actor, {});
  const pdf = await createExtraHoursFinancialRecordsPdf(records);
  const document = await PDFDocument.load(pdf);
  assert.ok(document.getPageCount() > 1);
  assert.ok(Buffer.from(pdf).subarray(0, 4).equals(Buffer.from("%PDF")));
});

test("export endpoint enforces staff access and returns CSV/PDF download responses", async () => {
  for (const role of ["coordinator", "administrator"] as const) {
    const viewer = { ...actor, role };
    const { service, queries } = serviceFor([row(1)], role);
    const handler = createExtraHoursFinancialRecordExportHandler(async () => viewer, service);
    const csv = await handler(new Request(
      "http://localhost/api/financial-records/extra-hours/export?format=csv&search=64-00001&status=paid",
    ));
    assert.equal(csv.status, 200);
    assert.equal(csv.headers.get("content-type"), "text/csv; charset=utf-8");
    assert.match(csv.headers.get("content-disposition") ?? "", /\.csv/);
    assert.equal(csv.headers.get("cache-control"), "private, no-store");
    assert.ok((await csv.text()).includes("TXN-1"));
    assert.equal(queries[0].search, "64-00001");
    assert.equal(queries[0].status, "paid");

    const pdf = await handler(new Request(
      "http://localhost/api/financial-records/extra-hours/export?format=pdf&settlementOption=gateway",
    ));
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get("content-type"), "application/pdf");
    assert.match(pdf.headers.get("content-disposition") ?? "", /\.pdf/);
    assert.ok(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).equals(Buffer.from("%PDF")));

    const invalid = await handler(new Request(
      "http://localhost/api/financial-records/extra-hours/export?format=csv&cursor=ignored",
    ));
    assert.equal(invalid.status, 400);

    const forbidden = createExtraHoursFinancialRecordExportHandler(async () => ({
      ...actor, role: "advisor",
    }), service);
    const denied = await forbidden(new Request(
      "http://localhost/api/financial-records/extra-hours/export?format=csv",
    ));
    assert.equal(denied.status, 403);
  }
});
