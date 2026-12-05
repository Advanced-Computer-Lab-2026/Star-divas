import assert from "node:assert/strict";
import test from "node:test";
import { createOfficeHoursHandlers } from "@/lib/officeHoursApi";
import { OfficeHoursAccessError } from "@/services/officeHours.errors";
import { OfficeHoursService } from "@/services/officeHours.service";
import { cairoOfficeHoursInstant, officeHoursWeeklyDates } from "@/utils/officeHoursDates.utils";
import { publishOfficeHoursSchema, updateAppointmentSchema } from "@/validators/officeHours.validator";

const id = "000000000000000000000001";

test("Cairo recurring slots keep the same wall clock through DST with fixed calendar spacing", () => {
  const dates = officeHoursWeeklyDates("2026-04-17", "2026-05-01");
  assert.deepEqual(dates, ["2026-04-17", "2026-04-24", "2026-05-01"]);
  assert.deepEqual(dates?.map((day) => cairoOfficeHoursInstant(day, "09:30")?.toISOString()), [
    "2026-04-17T07:30:00.000Z",
    "2026-04-24T06:30:00.000Z",
    "2026-05-01T06:30:00.000Z",
  ]);
  assert.equal(cairoOfficeHoursInstant("2026-04-24", "00:00"), null);
  assert.equal(cairoOfficeHoursInstant("2026-10-29", "23:30"), null);
  assert.equal(officeHoursWeeklyDates("2026-05-01", "2026-04-01"), null);
  assert.equal(officeHoursWeeklyDates("2026-05-01", "2030-04-01"), null);
});

test("publication and appointment schemas reject invalid dates, unknown ownership fields and malformed actions", () => {
  const input = { termId: id, date: "2026-12-10", time: "14:30" };
  const update = { appointmentId: id, version: 1, action: "cancel" };
  assert.ok(publishOfficeHoursSchema.safeParse(input).success);
  for (const patch of [{ date: "2026-02-29" }, { time: "12:45" }, { time: "24:00" }, { advisorId: id }]) {
    assert.equal(publishOfficeHoursSchema.safeParse({ ...input, ...patch }).success, false);
  }
  assert.ok(updateAppointmentSchema.safeParse(update).success);
  assert.ok(updateAppointmentSchema.safeParse({ ...update, action: "reschedule", slotId: id }).success);
  for (const patch of [{ version: 0 }, { version: "1" }, { slotId: id }, { action: "reschedule" }, { studentId: id }]) {
    assert.equal(updateAppointmentSchema.safeParse({ ...update, ...patch }).success, false);
  }
});

const noDatabase = new OfficeHoursService({
  read() { throw new Error("Unauthorized requests must never read from the booking store."); },
  transact() { throw new Error("Invalid requests must never start a booking transaction."); },
});

test("booking service rejects role overrides without touching the store", () => {
  const student = { id, role: "advisingStudent" as const };
  const advisor = { id, role: "advisor" as const };
  assert.throws(() => noDatabase.availability({ id, role: "coordinator" }), OfficeHoursAccessError);
  assert.throws(() => noDatabase.withdraw(student, id), OfficeHoursAccessError);
  assert.throws(() => noDatabase.book(advisor, id), OfficeHoursAccessError);
  assert.throws(() => noDatabase.update(advisor, { appointmentId: id, action: "cancel", version: 1 }), OfficeHoursAccessError);
});

test("booking HTTP authenticates first, requires same-origin writes, and validates query/body", async () => {
  const base = "https://advising.example/api/advising";
  const actor = { id, role: "advisingStudent" as const };
  const signedOut = createOfficeHoursHandlers(async () => null, noDatabase);
  const authorized = createOfficeHoursHandlers(async () => actor, noDatabase);
  const invalidQuery = new Request(`${base}/availability?termId=${id}&termId=${id}`);
  const invalidBody = (origin: string) => new Request(`${base}/appointments`, {
    method: "POST", headers: { origin, "content-type": "application/json" }, body: "not JSON",
  });
  assert.equal((await signedOut.availability(invalidQuery)).status, 401);
  assert.equal((await authorized.availability(invalidQuery)).status, 400);
  assert.equal((await authorized.book(invalidBody("https://other.example"))).status, 403);
  const badBody = await authorized.book(invalidBody("https://advising.example"));
  assert.equal(badBody.status, 400);
  assert.equal(badBody.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await badBody.json(), { error: "A valid JSON request body is required." });
});
