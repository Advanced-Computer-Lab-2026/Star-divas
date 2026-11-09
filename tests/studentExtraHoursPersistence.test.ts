import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { createServer } from "node:net";

// Opt-in: launches its own loopback-only database, never reads .env.local.
const executable = process.env.STUDENT_EXTRA_HOURS_TEST_MONGOD;
test("approved extra-hours reader against disposable local MongoDB", { skip: !executable, timeout: 60000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), "acl-extra-hours-"));
  const port = await new Promise<number>((accept, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") return reject(new Error("No test port."));
      server.close(() => accept(address.port));
    });
  });
  const processHandle = spawn(executable!, ["--dbpath", directory, "--bind_ip", "127.0.0.1", "--port", String(port), "--quiet"], { windowsHide: true, stdio: "ignore" });
  let startError: Error | undefined;
  processHandle.on("error", error => { startError = error; });
  const uri = `mongodb://127.0.0.1:${port}/acl_extra_hours_reader_test`;
  process.env.MONGODB_URI = uri;
  const { MongoClient, ObjectId } = await import("mongodb");
  const { default: mongoose } = await import("mongoose");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 500 });
  t.after(async () => {
    await mongoose.disconnect();
    await client.close();
    if (processHandle.exitCode === null && !startError) {
      const stopped = new Promise<void>(accept => processHandle.once("exit", () => accept()));
      processHandle.kill();
      await stopped;
    }
    const target = resolve(directory);
    assert.ok(target.startsWith(resolve(tmpdir()) + sep));
    assert.ok(target.split(sep).at(-1)?.startsWith("acl-extra-hours-"));
    await rm(target, { recursive: true, force: true });
  });
  for (let attempt = 0; ; attempt++) {
    if (startError) throw startError;
    try { await client.connect(); break; }
    catch (error) { if (attempt >= 30) throw error; await new Promise(accept => setTimeout(accept, 250)); }
  }
  const { StudentExtraHoursRepository } = await import("@/repositories/studentExtraHours.repository");
  const { StudentExtraHoursService } = await import("@/services/studentExtraHours.service");
  const { studentExtraHoursQuerySchema } = await import("@/validators/studentExtraHours.validator");
  const database = client.db();
  const owner = new ObjectId();
  await database.collection("users").insertOne({ _id: owner, studentId: "98-90101", role: "advisingStudent", accountStatus: "active", passwordHash: "private" });
  const base = { studentId: "98-90101", coordinatorDecision: "approved", academicYear: "2026/2027", season: "Winter",
    submittedAt: new Date("2026-11-08T10:00:00.000Z"), resolvedAt: new Date("2026-11-09T10:00:00.000Z"),
    requestedHours: 2, courses: [{ code: "CSEN 901", creditHours: 2, isRepeat: false, pricePerHour: 800, subtotal: 1600, courseId: new ObjectId() }],
    totalCost: 1600, settlementStatus: "awaitingPaymentChoice", advisorId: new ObjectId(), privateField: "hidden" };
  await database.collection("extra_hours_requests").insertMany([
    ...Array.from({ length: 12 }, () => ({ ...base, _id: new ObjectId() })),
    { ...base, _id: new ObjectId(), studentId: "98-90102" },
    { ...base, _id: new ObjectId(), coordinatorDecision: "pending" },
    { ...base, _id: new ObjectId(), coordinatorDecision: "rejected" },
  ]);
  const before = await database.collection("extra_hours_requests").find().toArray();
  const service = new StudentExtraHoursService(new StudentExtraHoursRepository());
  const actor = { userId: String(owner), role: "advisingStudent" as const, accountStatus: "active" as const };
  const seen: string[] = [];
  let cursor: string | null = null;
  do {
    const page = await service.list(actor, studentExtraHoursQuerySchema.parse({ limit: "5", ...(cursor ? { cursor } : {}) }));
    assert.ok(page.items.length <= 5);
    assert.ok(!JSON.stringify(page).includes("privateField"));
    assert.ok(!JSON.stringify(page).includes("advisorId"));
    seen.push(...page.items.map(item => item.id));
    cursor = page.nextCursor;
  } while (cursor);
  const expected = await database.collection("extra_hours_requests").find({ studentId: base.studentId, coordinatorDecision: "approved" }).sort({ submittedAt: -1, _id: -1 }).toArray();
  assert.deepEqual(seen, expected.map(row => String(row._id)));
  assert.equal(new Set(seen).size, 12);
  assert.deepEqual(await database.collection("extra_hours_requests").find().toArray(), before);
});
