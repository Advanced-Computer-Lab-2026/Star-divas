import assert from "node:assert/strict";
import test from "node:test";
import { SCHEDULE_HISTORY_EXPORT_LIMIT, SCHEDULE_HISTORY_PAGE_SIZE } from "@/constants";
import { createScheduleActivityHandlers } from "@/lib/scheduleActivityApi";
import {
  ScheduleActivityAccessError,
  ScheduleActivityAuthenticationError,
  ScheduleActivityExportLimitError,
  ScheduleActivityService,
  describeScheduleActivityFilters,
} from "@/services/scheduleActivity.service";
import { ScheduleSlotAssignmentService } from "@/services/scheduleSlotAssignment.service";
import type { ScheduleSlotAssignmentRepository } from "@/repositories/scheduleSlotAssignment.repository";
import type { ScheduleActivityActor, ScheduleActivityEntryDTO, ScheduleActivityQuery, ScheduleActivityRepository } from "@/types/scheduleActivity.types";
import { createScheduleActivityCsv } from "@/utils/scheduleActivityExport.utils";
import { toScheduleActivityStaff } from "@/utils/scheduleActivity.utils";
import { navigationForRole } from "@/utils/navigation.utils";
import { scheduleActivityQuerySchema } from "@/validators/scheduleActivity.validator";

const coordinator: ScheduleActivityActor = { userId: "000000000000000000000001", role: "coordinator", accountStatus: "active" };

const processed: ScheduleActivityEntryDTO = {
  id: "000000000000000000000101", studentId: "64-10004", action: "processSchedule", scheduleVersion: 4,
  staff: { id: "000000000000000000000009", fullName: "Noha Adel", email: "noha.adel@guc.edu.eg", role: "coordinator" },
  occurredAt: "2026-11-01T08:30:00.000Z", reopeningReason: null,
};
const reopened: ScheduleActivityEntryDTO = {
  ...processed, id: "000000000000000000000102", action: "reopenSchedule", scheduleVersion: 5,
  occurredAt: "2026-11-02T10:00:00.000Z", reopeningReason: "=HYPERLINK(\"x\") student asked for a new elective",
};

class FakeRepository implements ScheduleActivityRepository {
  calls: Array<{ query: Omit<ScheduleActivityQuery, "page">; skip: number; limit: number }> = [];
  constructor(private readonly entries: ScheduleActivityEntryDTO[], private readonly total = entries.length) {}
  async list(query: Omit<ScheduleActivityQuery, "page">, skip: number, limit: number) {
    this.calls.push({ query, skip, limit });
    return { entries: this.entries.slice(0, limit), total: this.total };
  }
}

const now = () => new Date("2026-11-09T10:00:00.000Z");

test("only active Coordinators and Administrators can read the history", async () => {
  const service = new ScheduleActivityService(new FakeRepository([processed]), now);
  await assert.rejects(service.list(null, { page: 1 }), ScheduleActivityAuthenticationError);
  for (const role of ["advisor", "normalStudent", "advisingStudent"] as const) {
    await assert.rejects(service.list({ ...coordinator, role }, { page: 1 }), ScheduleActivityAccessError);
  }
  await assert.rejects(service.list({ ...coordinator, accountStatus: "inactive" }, { page: 1 }), ScheduleActivityAccessError);
  assert.equal((await service.list({ ...coordinator, role: "administrator" }, { page: 1 })).total, 1);
});

test("list passes filters, search and paging to the repository", async () => {
  const repository = new FakeRepository([processed, reopened], 60);
  const service = new ScheduleActivityService(repository, now);
  const page = await service.list(coordinator, {
    page: 3, studentId: "64-10004", action: "reopenSchedule", fromDate: "2026-11-01", toDate: "2026-11-05", search: "noha",
  });
  assert.deepEqual(repository.calls[0], {
    query: { studentId: "64-10004", action: "reopenSchedule", fromDate: "2026-11-01", toDate: "2026-11-05", search: "noha" },
    skip: 2 * SCHEDULE_HISTORY_PAGE_SIZE,
    limit: SCHEDULE_HISTORY_PAGE_SIZE,
  });
  assert.equal(page.totalPages, Math.ceil(60 / SCHEDULE_HISTORY_PAGE_SIZE));
});

test("query validation rejects bad actions, dates, ranges and student IDs", () => {
  assert.equal(scheduleActivityQuerySchema.parse({}).page, 1);
  assert.equal(scheduleActivityQuerySchema.parse({ search: "   " }).search, undefined);
  assert.throws(() => scheduleActivityQuerySchema.parse({ action: "assignAdvisor" }));
  assert.throws(() => scheduleActivityQuerySchema.parse({ fromDate: "2026-02-30" }));
  assert.throws(() => scheduleActivityQuerySchema.parse({ fromDate: "2026-11-05", toDate: "2026-11-01" }));
  assert.throws(() => scheduleActivityQuerySchema.parse({ studentId: "abc" }));
  assert.throws(() => scheduleActivityQuerySchema.parse({ unexpected: "1" }));
});

test("CSV export has every required column and neutralizes spreadsheet formulas", () => {
  const csv = createScheduleActivityCsv([processed, reopened]);
  const [header, first, second] = csv.replace("﻿", "").trim().split("\r\n");
  assert.equal(header, "\"Date and time (Cairo)\",\"Student ID\",\"Action\",\"Schedule version\",\"Staff full name\",\"Staff GUC email\",\"Staff role\",\"Reopening reason\"");
  assert.match(first, /"64-10004","Processed","4","Noha Adel","noha.adel@guc.edu.eg","Coordinator",""$/);
  assert.match(second, /"Reopened","5",.*"'=HYPERLINK\(""x""\) student asked for a new elective"$/);
});

test("export builds CSV and PDF files from all matching entries and enforces the limit", async () => {
  const repository = new FakeRepository([processed, reopened]);
  const service = new ScheduleActivityService(repository, now);
  const csv = await service.export(coordinator, { studentId: "64-10004" }, "csv");
  assert.equal(csv.filename, "schedule-activity-history-64-10004-2026-11-09.csv");
  assert.equal(repository.calls[0].limit, SCHEDULE_HISTORY_EXPORT_LIMIT + 1);
  const pdf = await service.export(coordinator, {}, "pdf");
  assert.equal(pdf.contentType, "application/pdf");
  assert.equal(Buffer.from(pdf.body as Uint8Array).subarray(0, 5).toString(), "%PDF-");

  const tooMany = new ScheduleActivityService(new FakeRepository([processed], SCHEDULE_HISTORY_EXPORT_LIMIT + 1), now);
  await assert.rejects(tooMany.export(coordinator, {}, "csv"), ScheduleActivityExportLimitError);
  assert.equal(
    describeScheduleActivityFilters({ action: "processSchedule", fromDate: "2026-11-01", search: "noha" }),
    "All advising students - Action: Processed - Dates: 01/11/2026 to any - Search: \"noha\"",
  );
});

test("HTTP: signed-out callers get 401 before validation; bad queries 400; export sends a download", async () => {
  const service = new ScheduleActivityService(new FakeRepository([processed]), now);
  const signedOut = createScheduleActivityHandlers(async () => null, service);
  assert.equal((await signedOut.list(new Request("http://localhost/api/schedule-activity?action=bad"))).status, 401);

  const handlers = createScheduleActivityHandlers(async () => coordinator, service);
  assert.equal((await handlers.list(new Request("http://localhost/api/schedule-activity?action=bad"))).status, 400);
  assert.equal((await handlers.list(new Request("http://localhost/api/schedule-activity?page=1&page=2"))).status, 400);
  const ok = await handlers.list(new Request("http://localhost/api/schedule-activity?action=processSchedule&search=noha"));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).data.entries[0].studentId, "64-10004");

  const download = await handlers.export(new Request("http://localhost/api/schedule-activity/export?format=csv"));
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-disposition") ?? "", /attachment; filename="schedule-activity-history-2026-11-09\.csv"/);
  assert.equal(download.headers.get("cache-control"), "private, no-store");

  const advisor = createScheduleActivityHandlers(async () => ({ ...coordinator, role: "advisor" }), service);
  assert.equal((await advisor.export(new Request("http://localhost/api/schedule-activity/export?format=pdf"))).status, 403);
});

test("processing and reopening pass the staff member to the activity recorder", async () => {
  const calls: Record<string, unknown>[] = [];
  const student = { studentId: "64-10001", role: "advisingStudent", accountStatus: "active" };
  const term = { _id: "6ae4beb7e943ef3b1b133976", advisingDeadline: new Date("2099-01-01T00:00:00.000Z") };
  const slot = { courseCode: "CSEN 701", slotId: "L1", type: "lecture", day: "Sunday", startTime: "08:15", endTime: "09:45", room: "H13" };
  const repo = {
    findStudent: async () => student,
    findTerm: async () => term,
    findSchedule: async () => ({ status: calls.length ? "processed" : "readyForStudentReview", assignedSlots: [slot] }),
    findCourseOffering: async () => ({ courseCode: "CSEN 701", isPublished: true, slots: [slot] }),
    findCoursesByCodes: async () => [{ code: "CSEN 701", creditHours: 4 }],
    findBlockingRequests: async () => ({ pendingSlotChangesCount: 0, unresolvedExtraHoursCount: 0 }),
    commitProcessSchedule: async (input: Record<string, unknown>) => {
      calls.push(input);
      return { scheduleId: "s", studentId: "64-10001", termId: term._id, status: "processed", version: 2, totalCreditHours: 4 };
    },
    commitReopenSchedule: async (input: Record<string, unknown>) => {
      calls.push(input);
      return { scheduleId: "s", studentId: "64-10001", termId: term._id, status: "reopened", version: 3, reopenReason: "x", totalCreditHours: 4 };
    },
  } as unknown as ScheduleSlotAssignmentRepository;
  const actor = {
    _id: "000000000000000000000009", fullName: "Noha Adel", email: "noha.adel@guc.edu.eg",
    role: "coordinator", accountStatus: "active",
  } as unknown as Parameters<ScheduleSlotAssignmentService["processSchedule"]>[0];
  const service = new ScheduleSlotAssignmentService(repo);
  await service.processSchedule(actor, { studentId: "64-10001", termId: term._id });
  await service.reopenSchedule(actor, { studentId: "64-10001", termId: term._id, reason: "Student asked for a new elective" });
  const staff = { id: "000000000000000000000009", fullName: "Noha Adel", email: "noha.adel@guc.edu.eg", role: "coordinator" };
  assert.deepEqual(calls[0].staff, staff);
  assert.deepEqual(calls[1].staff, staff);
  assert.equal(calls[1].reason, "Student asked for a new elective");
  assert.equal(toScheduleActivityStaff(null), null);
});

test("Coordinators and Administrators get an Activity history link; Advisors do not", () => {
  assert.ok(navigationForRole("coordinator", "/profile").links.some((link) => link.href === "/coordinator/activity"));
  assert.ok(navigationForRole("administrator", "/profile").links.some((link) => link.href === "/admin/activity"));
  assert.ok(!navigationForRole("advisor", "/profile").links.some((link) => link.label === "Activity history"));
});
