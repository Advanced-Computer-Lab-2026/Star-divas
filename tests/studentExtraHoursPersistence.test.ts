import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { createServer } from "node:net";

// Opt-in: launches its own loopback-only database, never reads .env.local.
const executable = process.env.STUDENT_EXTRA_HOURS_TEST_MONGOD;
test("approved extra-hours reader and choices against disposable local MongoDB", { skip: !executable, timeout: 120000 }, async t => {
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
  const processHandle = spawn(executable!, ["--dbpath", directory, "--bind_ip", "127.0.0.1", "--port", String(port), "--replSet", "historyTest", "--quiet"], { windowsHide: true, stdio: "ignore" });
  let startError: Error | undefined;
  processHandle.on("error", error => { startError = error; });
  const uri = `mongodb://127.0.0.1:${port}/acl_extra_hours_reader_test?directConnection=true`;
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
  await client.db("admin").command({ replSetInitiate: { _id: "historyTest", members: [{ _id: 0, host: "127.0.0.1:" + port }] } });
  for (let attempt = 0; ; attempt++) {
    if ((await client.db("admin").command({ hello: 1 })).isWritablePrimary) break;
    assert.ok(attempt < 80); await new Promise(accept => setTimeout(accept, 250));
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
  const { ExtraHoursHistoryRepository } = await import("@/repositories/extraHoursHistory.repository");
  const { ExtraHoursHistoryService } = await import("@/services/extraHoursHistory.service");
  const { extraHoursHistoryQuerySchema } = await import("@/validators/extraHoursHistory.validator");
  const history = new ExtraHoursHistoryService(new ExtraHoursHistoryRepository());
  const historyIds: string[] = [];
  let historyCursor: string | null = null;
  do {
    const result = await history.list(actor, extraHoursHistoryQuerySchema.parse({ limit: "5", ...(historyCursor ? { cursor: historyCursor } : {}) }));
    historyIds.push(...result.items.map(item => item.id)); historyCursor = result.nextCursor;
    assert.ok(!JSON.stringify(result).includes("privateField")); assert.ok(!JSON.stringify(result).includes("advisorId"));
  } while (historyCursor);
  const ownRows = before.filter(row => row.studentId === base.studentId).sort((a, b) => String(b._id).localeCompare(String(a._id)));
  assert.deepEqual(historyIds, ownRows.map(row => String(row._id))); assert.equal(new Set(historyIds).size, 14);
  assert.equal((await history.list(actor, { limit: 10, decision: "rejected" })).items.length, 1);
  const foreign = before.find(row => row.studentId !== base.studentId)!;
  await assert.rejects(history.detail(actor, String(foreign._id), { limit: 10 }));
  assert.deepEqual((await history.detail(actor, seen[0], { limit: 10 })).records, []);
  assert.deepEqual(await database.collection("extra_hours_requests").find().toArray(), before);
  const { ExtraHoursChoiceService } = await import("@/services/extraHoursChoice.service");
  const repository = new StudentExtraHoursRepository();
  const choices = new ExtraHoursChoiceService(repository);
  const requestId = seen[0];
  const old = await database.collection("extra_hours_requests").findOne({ _id: new ObjectId(requestId) });
  const results = await Promise.allSettled([
    choices.choose(actor, requestId, { choice: "payNow", expectedVersion: 0 }),
    choices.choose(actor, requestId, { choice: "nextInstallment", expectedVersion: 0 }),
  ]);
  assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
  assert.equal(results.filter(result => result.status === "rejected").length, 1);
  const saved = await database.collection("extra_hours_requests").findOne({ _id: new ObjectId(requestId) });
  assert.ok(saved);
  assert.equal(saved.paymentChoiceVersion, 1);
  assert.equal(await database.collection("extra_hours_choice_history").countDocuments({ requestId: new ObjectId(requestId) }), 1);
  await database.command({ collMod: "extra_hours_choice_history", validator: { choice: "reject-all-test-writes" } });
  await assert.rejects(choices.choose(actor, requestId, { choice: saved.paymentChoice === "payNow" ? "nextInstallment" : "payNow", expectedVersion: 1 }));
  assert.equal((await database.collection("extra_hours_requests").findOne({ _id: new ObjectId(requestId) }))?.paymentChoiceVersion, 1);
  await database.command({ collMod: "extra_hours_choice_history", validator: {} });
  const timeline = (await history.detail(actor, requestId, { limit: 10 })).timeline;
  assert.deepEqual(timeline.map(event => event.title), ["Request submitted", "Approved; awaiting payment choice", "Settlement choice saved"]);
  const extraEvents = Array.from({ length: 24 }, (_, i) => ({ _id: new ObjectId(), requestId: new ObjectId(requestId), studentId: base.studentId, choice: "payNow", version: i + 100, at: new Date(2100, 0, 1) }));
  await database.collection("extra_hours_choice_history").insertMany([...extraEvents, { _id: new ObjectId(), requestId: new ObjectId(requestId), studentId: "foreign-student", choice: "nextInstallment", version: 999, at: new Date(2100, 0, 1) }]);
  const firstEvents = await history.detail(actor, requestId, { limit: 10, timelinePage: 1 });
  const lastEvents = await history.detail(actor, requestId, { limit: 10, timelinePage: 2 });
  assert.equal(firstEvents.timeline.length, 20); assert.equal(firstEvents.timelineHasMore, true);
  assert.equal(lastEvents.timeline.length, 7); assert.equal(lastEvents.timelineHasMore, false);
  assert.equal(new Set([...firstEvents.timeline, ...lastEvents.timeline].map(event => event.key)).size, 27);
  await database.collection("extra_hours_choice_history").deleteMany({ version: { $gte: 100 } });
  const staffId = new ObjectId();
  await database.collection("users").insertOne({ _id: staffId, email: "assignment.test@guc.edu.eg", role: "advisor", accountStatus: "active", inAdvisingSystem: true });
  const staffActor = { userId: String(staffId), role: "advisor" as const, accountStatus: "active" as const };
  await assert.rejects(history.detail(staffActor, requestId, { limit: 10 }));
  await database.collection("users").updateOne({ _id: owner }, { $set: { assignedAdvisorId: staffId } });
  assert.equal((await history.detail(staffActor, requestId, { limit: 10 })).request.id, requestId);
  await database.collection("users").updateOne({ _id: owner }, { $unset: { assignedAdvisorId: "" } });
  await assert.rejects(history.list(staffActor, { limit: 10, studentId: base.studentId }));
  await database.collection("users").deleteOne({ _id: staffId });

  assert.equal(saved.settlementStatus, "awaitingPaymentChoice");
  assert.equal(saved.financialRecordId, undefined);
  assert.equal(saved.settlementOption, undefined);
  const { paymentChoice, paymentChoiceVersion, paymentChoiceUpdatedAt, updatedAt, ...unchanged } = saved;
  assert.ok(["payNow", "nextInstallment"].includes(paymentChoice));
  assert.equal(paymentChoiceVersion, 1);
  assert.ok(paymentChoiceUpdatedAt instanceof Date && updatedAt instanceof Date);
  assert.deepEqual(unchanged, old);
  await choices.choose(actor, requestId, { choice: "nextInstallment", expectedVersion: 1 });
  assert.equal((await repository.choiceRequest(actor.userId, requestId)), null);
  const refreshed = await choices.choose(actor, requestId, { choice: "payNow", expectedVersion: 2 });
  assert.equal(refreshed.version, 3);
  await database.collection("extra_hours_requests").updateOne({ _id: new ObjectId(requestId) }, { $set: { settlementStatus: "paid" } });
  assert.equal(await repository.saveChoice({ studentId: base.studentId, requestId, choice: "nextInstallment", expectedVersion: 3, now: new Date() }), false);
  assert.equal(await database.collection("financial_records").countDocuments(), 0);
  assert.equal(await database.collection("schedules").countDocuments(), 0);
  assert.equal((await database.collection("users").findOne({ _id: owner }))?.walletBalance, undefined);
  if (process.env.STUDENT_EXTRA_HOURS_TEST_BROWSER === "1") {
    const { chromium } = await import("playwright");
    const { default: bcrypt } = await import("bcryptjs");
    const password = "Local-fixture-only-123!";
    const email = "extra.hours.fixture@student.guc.edu.eg";
    await database.collection("users").updateOne({ _id: owner }, { $set: { email, fullName: "Extra Hours Fixture", passwordHash: await bcrypt.hash(password, 4) } });
    for (const role of ["advisor", "coordinator", "administrator", "normalStudent"] as const) {
      await database.collection("users").insertOne({ _id: new ObjectId(), role, accountStatus: "active", inAdvisingSystem: true,
        email: `${role}.history.fixture@${role === "normalStudent" ? "student.guc.edu.eg" : "guc.edu.eg"}`.toLowerCase(), fullName: `${role} History Fixture`, passwordHash: await bcrypt.hash(password, 4) });
    }
    const assigned = await database.collection("users").findOne({ role: "advisor" });
    await database.collection("users").updateOne({ _id: owner }, { $set: { assignedAdvisorId: assigned!._id } });
    await database.collection("extra_hours_requests").updateOne({ _id: new ObjectId(requestId) }, { $set: { settlementStatus: "awaitingPaymentChoice" } });
    const appPort = await new Promise<number>((accept, reject) => {
      const server = createServer(); server.on("error", reject); server.listen(0, "127.0.0.1", () => {
        const address = server.address(); if (!address || typeof address === "string") return reject(new Error("No browser-test port."));
        server.close(() => accept(address.port));
      });
    });
    const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--port", String(appPort), "--hostname", "127.0.0.1"], {
      windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, MONGODB_URI: uri,
        SESSION_SECRET: "isolated-extra-hours-browser-fixture-secret", ADVISING_REMINDERS: "disabled", ADVISING_REMINDER_EMAILS: "disabled" },
    });
    let appLog = "";
    app.stdout?.on("data", data => { appLog = (appLog + data.toString()).slice(-6000); });
    app.stderr?.on("data", data => { appLog = (appLog + data.toString()).slice(-6000); });
    t.after(async () => {
      if (app.exitCode === null && app.signalCode === null) {
        const stopped = new Promise<void>(accept => app.once("exit", () => accept())); app.kill(); await stopped;
      }
    });
    const origin = `http://127.0.0.1:${appPort}`;
    for (let attempt = 0; ; attempt++) {
      assert.equal(app.exitCode, null, appLog);
      try { await fetch(origin + "/login"); break; }
      catch (error) { if (attempt >= 40) throw error; await new Promise(accept => setTimeout(accept, 250)); }
    }
    const browser = await chromium.launch({ channel: "msedge", headless: true });
    try {
      const context = await browser.newContext();
      const login = await context.request.post(origin + "/api/auth/login", { data: { email, password } });
      assert.equal(login.status(), 200);
      const page = await context.newPage();
      for (const width of [1280, 900, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(origin + "/student/extra-hours");
        await page.getByRole("heading", { name: "Approved extra hours", exact: true }).waitFor();
        const form = page.locator("article").filter({ hasText: requestId }).locator("form");
        await form.getByRole("radio", { name: /Next university installment/ }).check();
        await form.getByRole("button", { name: "Save payment choice" }).click();
        await form.getByText("Your choice is saved.", { exact: false }).waitFor();
        await page.reload();
        const refreshedForm = page.locator("article").filter({ hasText: requestId }).locator("form");
        assert.equal(await refreshedForm.getByRole("radio", { name: /Next university installment/ }).isChecked(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await refreshedForm.getByRole("radio", { name: /Pay now/ }).check();
        await refreshedForm.getByRole("button", { name: "Save payment choice" }).click();
        await refreshedForm.getByText("Your choice is saved.", { exact: false }).waitFor();
      }
      await context.close();
      for (const role of ["advisingStudent", "advisor", "coordinator", "administrator", "normalStudent"] as const) {
        const historyContext = await browser.newContext();
        assert.equal((await historyContext.request.post(origin + "/api/auth/login", { data: {
          email: role === "advisingStudent" ? email : `${role}.history.fixture@${role === "normalStudent" ? "student.guc.edu.eg" : "guc.edu.eg"}`.toLowerCase(), password } })).status(), 200, role);
        if (role === "administrator" || role === "normalStudent") {
          assert.equal((await historyContext.request.get(origin + "/api/extra-hours/history?studentId=" + base.studentId)).status(), 403);
          assert.equal((await historyContext.request.get(origin + `/api/extra-hours/${requestId}/history`)).status(), 403);
          await historyContext.close(); continue;
        }
        const historyPage = await historyContext.newPage();
        for (const width of [1280, 900, 390]) {
          await historyPage.setViewportSize({ width, height: 900 });
          await historyPage.goto(origin + (role === "advisingStudent" ? "/student/extra-hours/history" : "/advising/extra-hours/history"));
          if (role !== "advisingStudent") {
            await historyPage.getByLabel("Student ID", { exact: true }).fill(base.studentId);
            await historyPage.getByRole("button", { name: "Find request history", exact: true }).click();
          }
          await historyPage.locator("article").first().waitFor();
          await historyPage.locator("article").first().getByRole("button", { name: "View settlement history", exact: true }).click();
          await historyPage.getByText("No financial outcomes recorded", { exact: true }).waitFor();
          await historyPage.screenshot({ path: join(tmpdir(), `profile-template-history-${role}-${width}.png`), fullPage: true });
          assert.equal(await historyPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          const next = historyPage.getByRole("button", { name: "Next", exact: true });
          assert.equal(await next.isEnabled(), true); await next.click();
          await historyPage.getByText("Page 2", { exact: true }).waitFor();
          await historyPage.getByRole("button", { name: /^Filters/ }).click();
          await historyPage.getByRole("combobox", { name: "Coordinator decision", exact: true }).click();
          await historyPage.getByRole("option", { name: "Rejected", exact: true }).click();
          await historyPage.locator("article").first().waitFor();
          assert.equal(await historyPage.locator("article").count(), 1);
          assert.equal(await historyPage.getByRole("button", { name: "Next", exact: true }).count(), 0);
        }
        await historyContext.close();
      }
    } finally { await browser.close(); }
    assert.equal(await database.collection("financial_records").countDocuments(), 0);
    assert.equal(await database.collection("schedules").countDocuments(), 0);
  }
});
