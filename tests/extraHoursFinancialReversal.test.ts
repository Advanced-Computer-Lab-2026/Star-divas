import assert from "node:assert/strict";
import test from "node:test";
import { createExtraHoursFinancialReversalHandler } from "@/lib/extraHoursFinancialReversalApi";
import type { UserRole } from "@/constants";
import {
  ExtraHoursFinancialReversalAccessError,
  ExtraHoursFinancialReversalAuthenticationError,
  ExtraHoursFinancialReversalConflictError,
  ExtraHoursFinancialReversalDataError,
  ExtraHoursFinancialReversalService,
} from "@/services/extraHoursFinancialReversal.service";
import type {
  ExtraHoursFinancialReversalActor,
  ExtraHoursFinancialReversalRepository,
  ExtraHoursFinancialReversalResult,
} from "@/types/extraHoursFinancialReversal.types";
import { removeExtraHoursRequestSlots, UnattributedExtraHoursScheduleError } from "@/utils/extraHoursFinancialReversal.utils";

const staffId = "000000000000000000000001";
const recordId = "000000000000000000000101";
const requestId = "000000000000000000000301";
const actor: ExtraHoursFinancialReversalActor = {
  userId: staffId, role: "administrator", accountStatus: "active",
};

function slot(changes: Partial<{
  courseCode: string;
  slotId: string;
  extraHoursRequestId: string | null;
}> = {}) {
  return {
    courseCode: "CSEN 701",
    slotId: "L-71",
    type: "lecture" as const,
    day: "Saturday" as const,
    startTime: "08:30",
    endTime: "10:00",
    room: "C6.201",
    extraHoursRequestId: requestId,
    ...changes,
  };
}

function fixture(role: UserRole = actor.role) {
  let account: { id: string; role: UserRole; accountStatus: "active" | "inactive" } | null =
    { id: staffId, role, accountStatus: "active" };
  let outcome: ExtraHoursFinancialReversalResult = {
    action: "refund",
    financialRecordId: recordId,
    referenceNumber: `REF-${recordId}-unique`,
    amount: 1600,
    walletBalance: 2600,
  };
  const calls: unknown[] = [];
  const repository: ExtraHoursFinancialReversalRepository = {
    async findAccount(id) {
      calls.push(["account", id]);
      return account;
    },
    async reverseRecord(input) {
      calls.push(["reverse", input]);
      return outcome;
    },
  };
  const service = new ExtraHoursFinancialReversalService(repository);
  return {
    service,
    calls,
    setAccount(value: typeof account) { account = value; },
    setOutcome(value: ExtraHoursFinancialReversalResult) { outcome = value; },
    handler(viewer: ExtraHoursFinancialReversalActor | null = actor) {
      return createExtraHoursFinancialReversalHandler(async () => viewer, service);
    },
  };
}

test("service authorizes active administrators and binds the authenticated actor", async () => {
  for (const role of ["administrator"] as const) {
    const f = fixture(role);
    const result = await f.service.reverse(
      { ...actor, role },
      recordId,
      { reason: "Request cancelled after settlement." },
      new Date("2026-11-03T18:00:00.000Z"),
    );
    assert.equal(result.action, "refund");
    const [, input] = f.calls[1] as [string, {
      financialRecordId: string;
      actorId: string;
      reason: string;
      refundReference: string;
      now: Date;
    }];
    assert.equal(input.financialRecordId, recordId);
    assert.equal(input.actorId, staffId);
    assert.equal(input.reason, "Request cancelled after settlement.");
    assert.ok(input.refundReference.startsWith(`REF-${recordId}-`));
    assert.equal(input.now.toISOString(), "2026-11-03T18:00:00.000Z");
  }
});

test("service rechecks current role and account status before mutation", async () => {
  const f = fixture();
  f.setAccount({ id: staffId, role: "administrator", accountStatus: "inactive" });
  await assert.rejects(
    f.service.reverse(actor, recordId, { reason: "Request cancelled." }),
    ExtraHoursFinancialReversalAuthenticationError,
  );
  f.setAccount({ id: staffId, role: "coordinator", accountStatus: "active" });
  await assert.rejects(
    f.service.reverse(actor, recordId, { reason: "Request cancelled." }),
    ExtraHoursFinancialReversalAccessError,
  );
  const count = f.calls.length;
  await assert.rejects(
    f.service.reverse({ ...actor, role: "advisor" }, recordId, { reason: "Request cancelled." }),
    ExtraHoursFinancialReversalAccessError,
  );
  assert.equal(f.calls.length, count);
});

test("schedule reversal removes only slots attributed to the cancelled request", () => {
  const result = removeExtraHoursRequestSlots([
    slot(),
    slot({ courseCode: "CSEN 704", slotId: "T-71" }),
    slot({ courseCode: "CSEN 703", slotId: "L-1", extraHoursRequestId: null }),
    slot({ courseCode: "CSEN 702", slotId: "L-2", extraHoursRequestId: "000000000000000000000999" }),
  ], requestId, ["CSEN 701", "CSEN 704"]);
  assert.deepEqual(result.removed.map(item => item.courseCode), ["CSEN 701", "CSEN 704"]);
  assert.deepEqual(result.remaining.map(item => item.courseCode), ["CSEN 703", "CSEN 702"]);
});

test("schedule reversal refuses to guess ownership of untagged requested-course slots", () => {
  assert.throws(
    () => removeExtraHoursRequestSlots([
      slot({ extraHoursRequestId: null }),
    ], requestId, ["CSEN 701"]),
    UnattributedExtraHoursScheduleError,
  );
  assert.throws(
    () => removeExtraHoursRequestSlots([
      slot({ courseCode: "CSEN 702" }),
    ], requestId, ["CSEN 701"]),
    UnattributedExtraHoursScheduleError,
  );
});

test("mutation endpoint requires same origin, an authorized actor and a valid reason", async () => {
  const f = fixture();
  const request = (body: string, origin = "http://localhost") => new Request(
    `http://localhost/api/financial-records/extra-hours/${recordId}/reverse`,
    {
      method: "POST",
      headers: { origin, host: "localhost", "content-type": "application/json" },
      body,
    },
  );

  const success = await f.handler()(request(JSON.stringify({ reason: "Request cancelled by staff." })), {
    params: Promise.resolve({ id: recordId }),
  });
  assert.equal(success.status, 200);
  assert.equal(success.headers.get("cache-control"), "private, no-store");
  assert.equal(success.headers.get("vary"), "Cookie");
  assert.equal((await success.json() as { success: boolean }).success, true);

  const invalidReason = await f.handler()(request(JSON.stringify({ reason: " " })), {
    params: Promise.resolve({ id: recordId }),
  });
  assert.equal(invalidReason.status, 400);
  const invalidId = await f.handler()(request(JSON.stringify({ reason: "Request cancelled." })), {
    params: Promise.resolve({ id: "invalid" }),
  });
  assert.equal(invalidId.status, 400);
  const crossOrigin = await f.handler()(request(JSON.stringify({ reason: "Request cancelled." }), "http://attacker.example"), {
    params: Promise.resolve({ id: recordId }),
  });
  assert.equal(crossOrigin.status, 403);
  const signedOut = await f.handler(null)(request(JSON.stringify({ reason: "Request cancelled." })), {
    params: Promise.resolve({ id: recordId }),
  });
  assert.equal(signedOut.status, 401);
  const forbidden = await f.handler({ ...actor, role: "advisor" })(request(JSON.stringify({ reason: " " })), {
    params: Promise.resolve({ id: recordId }),
  });
  assert.equal(forbidden.status, 403);
});

test("mutation endpoint maps stale or ineligible records to conflict", async () => {
  const repository: ExtraHoursFinancialReversalRepository = {
    async findAccount() { return { id: staffId, role: "administrator", accountStatus: "active" }; },
    async reverseRecord() { throw new ExtraHoursFinancialReversalConflictError("Already reversed."); },
  };
  const service = new ExtraHoursFinancialReversalService(repository);
  const handler = createExtraHoursFinancialReversalHandler(async () => actor, service);
  const response = await handler(new Request(
    `http://localhost/api/financial-records/extra-hours/${recordId}/reverse`,
    {
      method: "POST",
      headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" },
      body: JSON.stringify({ reason: "Request cancelled by staff." }),
    },
  ), { params: Promise.resolve({ id: recordId }) });
  assert.equal(response.status, 409);
  assert.equal((await response.json() as { error: string }).error, "Already reversed.");
});

test("mutation endpoint maps missing wallet balance to an actionable unavailable response", async () => {
  const repository: ExtraHoursFinancialReversalRepository = {
    async findAccount() { return { id: staffId, role: "administrator", accountStatus: "active" }; },
    async reverseRecord() {
      throw new ExtraHoursFinancialReversalDataError("The student's wallet balance is unavailable.");
    },
  };
  const service = new ExtraHoursFinancialReversalService(repository);
  const handler = createExtraHoursFinancialReversalHandler(async () => actor, service);
  const response = await handler(new Request(
    `http://localhost/api/financial-records/extra-hours/${recordId}/reverse`,
    {
      method: "POST",
      headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" },
      body: JSON.stringify({ reason: "Request cancelled by staff." }),
    },
  ), { params: Promise.resolve({ id: recordId }) });
  assert.equal(response.status, 503);
  assert.equal((await response.json() as { error: string }).error, "The student's wallet balance is unavailable.");
});


test("Coordinators cannot bypass request review through the direct reversal service or API", async () => {
  const f = fixture("coordinator");
  const coordinator = { ...actor, role: "coordinator" as const };
  await assert.rejects(f.service.reverse(coordinator, recordId, { reason: "Direct reversal" }), ExtraHoursFinancialReversalAccessError);
  const response = await f.handler(coordinator)(new Request(`http://localhost/api/financial-records/extra-hours/${recordId}/reverse`, {
    method: "POST", headers: { origin: "http://localhost", host: "localhost", "content-type": "application/json" }, body: JSON.stringify({ reason: "Direct reversal" }),
  }), { params: Promise.resolve({ id: recordId }) });
  assert.equal(response.status, 403);
  assert.deepEqual(f.calls, []);
});
