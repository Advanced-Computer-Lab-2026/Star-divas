import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { createServer } from "node:net";

const executable = process.env.COORDINATOR_NOTIFICATION_TEST_MONGOD;
test("Coordinator notification hook: recipient scope, replay and atomic fan-out", { skip: !executable, timeout: 180000 }, async t => {
  const directory = await mkdtemp(join(tmpdir(), "acl-coordinator-notification-"));
  const port = await new Promise<number>((accept, reject) => {
    const server = createServer(); server.on("error", reject); server.listen(0, "127.0.0.1", () => {
      const address = server.address(); if (!address || typeof address === "string") return reject(new Error("No fixture port"));
      server.close(() => accept(address.port));
    });
  });
  const mongod = spawn(executable!, ["--dbpath", directory, "--bind_ip", "127.0.0.1", "--port", String(port), "--replSet", "coordinatorNotifications", "--quiet"], { windowsHide: true, stdio: "ignore" });
  let startError: Error | undefined; mongod.on("error", error => { startError = error; });
  const uri = `mongodb://127.0.0.1:${port}/acl_coordinator_notification_test?directConnection=true`;
  process.env.MONGODB_URI = uri;
  const { MongoClient, ObjectId } = await import("mongodb");
  const { default: mongoose } = await import("mongoose");
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 500 });
  t.after(async () => {
    await mongoose.disconnect(); await client.close();
    if (mongod.exitCode === null && mongod.signalCode === null && !startError) {
      const stopped = new Promise<void>(accept => mongod.once("exit", () => accept())); mongod.kill(); await stopped;
    }
    const target = resolve(directory);
    assert.ok(target.startsWith(resolve(tmpdir()) + sep) && target.split(sep).at(-1)?.startsWith("acl-coordinator-notification-"));
    await rm(target, { recursive: true, force: true });
  });
  for (let attempt = 0; ; attempt++) {
    if (startError) throw startError;
    try { await client.connect(); break; } catch (error) { if (attempt >= 40) throw error; await new Promise(accept => setTimeout(accept, 250)); }
  }
  await client.db("admin").command({ replSetInitiate: { _id: "coordinatorNotifications", members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
  for (let attempt = 0; ; attempt++) {
    if ((await client.db("admin").command({ hello: 1 })).isWritablePrimary) break;
    assert.ok(attempt < 80); await new Promise(accept => setTimeout(accept, 250));
  }
  const db = client.db();
  const { connectToDatabase } = await import("@/lib/db");
  const { coordinatorNotificationRepository: publisher } = await import("@/repositories/coordinatorNotification.repository");
  const { notificationRepository } = await import("@/repositories/notification.repository");
  const { NotificationService } = await import("@/services/notification.service");
  const { COORDINATOR_NOTIFICATION_EVENTS } = await import("@/constants/coordinatorNotifications");
  await connectToDatabase(); await publisher.prepare();
  const ids = Array.from({ length: 6 }, () => new ObjectId());
  const roles = ["coordinator", "coordinator", "coordinator", "administrator", "advisor", "advisingStudent"] as const;
  const { hash } = await import("bcryptjs");
  const password = "Local-coordinator-fixture-only-123!";
  const passwordHash = await hash(password, 4);
  await db.collection("users").insertMany(ids.map((_id, i) => ({ _id, role: roles[i], accountStatus: i === 2 ? "inactive" : "active",
    email: i === 5 ? "coordinator.fixture.student@student.guc.edu.eg" : "coordinator.fixture." + i + "@guc.edu.eg", fullName: "Coordinator fixture " + i,
    passwordHash, ...(i === 5 ? { studentId: "98-90601" } : {}) })));
  const notices = db.collection("notifications");
  const session = await mongoose.startSession();
  const event = { event: "extraHoursRequested" as const, entityId: new ObjectId().toHexString(), studentId: "98-90601", revision: 1 };
  try {
    await assert.rejects(publisher.publish(event, session), /domain transaction/);
    for (const kind of COORDINATOR_NOTIFICATION_EVENTS) {
      await session.withTransaction(async () => { assert.equal(await publisher.publish({ ...event, event: kind }, session), 2); });
    }
    assert.equal(await notices.countDocuments(), 10);
    for (let i = 2; i < ids.length; i++) assert.equal(await notices.countDocuments({ recipientId: ids[i] }), 0);
    const read = new NotificationService(notificationRepository);
    const first = (await read.listOwn({ userId: String(ids[0]), role: "coordinator", accountStatus: "active" }, { limit: 50, status: "all" })).items;
    assert.equal(first.length, 5);
    const original = await notices.findOne({ recipientId: ids[0], title: "Extra-hours request needs review" });
    await read.markOwnRead({ userId: String(ids[0]), role: "coordinator", accountStatus: "active" }, String(original!._id));
    const marked = await notices.findOne({ _id: original!._id });
    await session.withTransaction(() => publisher.publish(event, session));
    assert.deepEqual(await notices.findOne({ _id: original!._id }), marked);
    assert.equal(await notices.countDocuments(), 10);
    await session.withTransaction(() => publisher.publish({ ...event, revision: 2 }, session));
    assert.equal(await notices.countDocuments(), 12);
    // An injected second-recipient failure must roll back the first alert AND the domain write.
    const publishOnce = notificationRepository.publishOnce.bind(notificationRepository);
    let calls = 0;
    notificationRepository.publishOnce = async (...args) => { if (++calls === 2) throw new Error("Injected second-recipient failure"); return publishOnce(...args); };
    const failedId = new ObjectId();
    try {
      await assert.rejects(session.withTransaction(async () => {
        await mongoose.connection.db!.collection("extra_hours_requests").insertOne({ _id: failedId, studentId: event.studentId, coordinatorDecision: "pending" }, { session });
        await publisher.publish({ ...event, entityId: String(failedId) }, session);
      }), /Injected second-recipient/);
    } finally { notificationRepository.publishOnce = publishOnce; }
    assert.equal(await db.collection("extra_hours_requests").countDocuments({ _id: failedId }), 0);
    assert.equal(await notices.countDocuments(), 12);
    await assert.rejects(session.withTransaction(() => publisher.publish({ ...event, studentId: "98-99999" }, session)), /existing advising student/);
    await db.collection("users").updateMany({ _id: { $in: ids.slice(0, 2) } }, { $set: { accountStatus: "inactive" } });
    await session.withTransaction(async () => assert.equal(await publisher.publish({ ...event, revision: 3 }, session), 0));
    assert.equal(await notices.countDocuments(), 12);
    await db.collection("users").updateMany({ _id: { $in: ids.slice(0, 2) } }, { $set: { accountStatus: "active" } });
  } finally { await session.endSession(); }
  // Real mandatory-removal repository integration, separate from generic publisher examples.
  const { advisingRulesRepository } = await import("@/repositories/advisingRules.repository");
  const { MandatoryCourseRemovalRequest } = await import("@/models/MandatoryCourseRemovalRequest");
  await MandatoryCourseRemovalRequest.init(); await advisingRulesRepository.prepareRemovalNotifications();
  const removalSession = await mongoose.startSession();
  const removal = { studentId: event.studentId, advisorId: String(ids[4]), term: { id: new ObjectId().toHexString(), academicYear: "2026/2027", season: "Winter" as const, advisingDeadline: new Date("2099-12-31") },
    courseId: new ObjectId().toHexString(), courseCode: "CSEN 704", reason: "firstMakeup" as const, explanation: "Isolated removal notification test" };
  try {
    let requestId = "";
    await removalSession.withTransaction(async () => { const row = await advisingRulesRepository.createRemoval(removal, removalSession); assert.ok(row); requestId = String(row._id); });
    assert.equal(await notices.countDocuments({ title: "Mandatory-course removal needs review", "relatedEntity.entityId": new ObjectId(requestId) }), 2);
    await removalSession.withTransaction(async () => assert.equal(await advisingRulesRepository.createRemoval(removal, removalSession), null));
    assert.equal(await notices.countDocuments({ "relatedEntity.entityId": new ObjectId(requestId) }), 2);
    const originalPublish = notificationRepository.publishOnce.bind(notificationRepository);
    notificationRepository.publishOnce = async () => { throw new Error("Injected removal publication failure"); };
    try { await assert.rejects(removalSession.withTransaction(() => advisingRulesRepository.createRemoval({ ...removal, courseCode: "CSEN 705" }, removalSession)), /Injected removal/); }
    finally { notificationRepository.publishOnce = originalPublish; }
    assert.equal(await MandatoryCourseRemovalRequest.countDocuments({ courseCode: "CSEN 705" }), 0);
  } finally { await removalSession.endSession(); }
  await t.test("actual extra-hours submission/decisions publish atomically without duplicate decisions", async () => {
    const { extraHoursRequestRepository: requests } = await import("@/repositories/extraHoursRequest.repository");
    const { ExtraHoursRequest } = await import("@/models/ExtraHoursRequest");
    const input = { studentId: event.studentId, advisorId: new mongoose.Types.ObjectId(String(ids[4])),
      academicYear: "2026/2027", term: new mongoose.Types.ObjectId(), season: "Winter" as const,
      requestedHours: 3, totalCost: 2400, courses: [{ courseId: new mongoose.Types.ObjectId(), code: "CSEN 999", creditHours: 3, isRepeat: false, pricePerHour: 800, subtotal: 2400 }],
      eligibilityChecks: { probation: false, graduatingWithinOneYear: false, standardAllowance: 28, selectedHours: 25, maximumTotalHours: 31, requestedHoursWithinLimit: true },
      coordinatorDecision: "pending" as const };
    const row = await requests.create(input);
    const related = { "relatedEntity.entityId": new ObjectId(String(row._id)) };
    assert.equal(await notices.countDocuments({ ...related, actionUrl: "/coordinator/extra-hours" }), 2);
    for (const id of ids.slice(2)) assert.equal(await notices.countDocuments({ ...related, recipientId: id }), 0);
    const decision = { requestId: String(row._id), decision: "approved" as const, note: "Approved notification fixture", resolvedBy: new mongoose.Types.ObjectId(String(ids[0])), eligibilityChecks: input.eligibilityChecks };
    const competing = await Promise.all([requests.decide(decision), requests.decide(decision)]);
    assert.equal(competing.filter(Boolean).length, 1);
    assert.equal((await ExtraHoursRequest.findById(row._id).lean())?.settlementStatus, "awaitingPaymentChoice");
    const notice = await notices.findOne({ ...related, recipientId: ids[5] });
    assert.ok(notice); assert.match(notice.message, /CSEN 999/); assert.match(notice.message, /Requested hours: 3/); assert.match(notice.message, /Approved notification fixture/);
    assert.equal(await notices.countDocuments({ ...related, recipientId: ids[5] }), 1);
    const rejected = await requests.create(input);
    await requests.decide({ ...decision, requestId: String(rejected._id), decision: "rejected", note: "Not eligible" });
    assert.equal(await notices.countDocuments({ "relatedEntity.entityId": new ObjectId(String(rejected._id)), title: "Extra hours rejected", recipientId: ids[5] }), 1);
    const pending = await requests.create(input);
    const originalPublish = notificationRepository.publishOnce;
    const before = await ExtraHoursRequest.countDocuments();
    notificationRepository.publishOnce = async () => { throw new Error("Injected extra-hours publication failure"); };
    try {
      await assert.rejects(requests.create(input), /Injected extra-hours/);
      await assert.rejects(requests.decide({ ...decision, requestId: String(pending._id) }), /Injected extra-hours/);
    } finally { notificationRepository.publishOnce = originalPublish; }
    assert.equal(await ExtraHoursRequest.countDocuments(), before);
    assert.equal((await ExtraHoursRequest.findById(pending._id).lean())?.coordinatorDecision, "pending");
    assert.equal(await notices.countDocuments({ "relatedEntity.entityId": new ObjectId(String(pending._id)), recipientId: ids[5] }), 0);
  });
  if (process.env.COORDINATOR_NOTIFICATION_TEST_BROWSER === "1") {
    const { chromium } = await import("playwright");
    const server = createServer(); await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
    const address = server.address(); assert.ok(address && typeof address !== "string"); const appPort = address.port;
    await new Promise<void>((r, j) => server.close(error => error ? j(error) : r()));
    const origin = "http://127.0.0.1:" + appPort;
    const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", String(appPort)], {
      windowsHide: true, stdio: "ignore", env: { ...process.env, MONGODB_URI: uri, SESSION_SECRET: "isolated-coordinator-notification-session-secret",
        ADVISING_REMINDERS: "disabled", ADVISING_REMINDER_EMAILS: "disabled", SMTP_USER: "", SMTP_PASS: "" },
    });
    t.after(async () => { if (app.exitCode === null && app.signalCode === null) { const stopped = new Promise<void>(r => app.once("exit", () => r())); app.kill(); await stopped; } });
    for (let i = 0; ; i++) { try { if ((await fetch(origin + "/login")).ok) break; } catch {} assert.ok(i < 80); await new Promise(r => setTimeout(r, 250)); }
    const browser = await chromium.launch({ channel: "msedge", headless: true });
    try {
      const context = await browser.newContext({ baseURL: origin });
      const login = await context.request.post("/api/auth/login", { data: { email: "coordinator.fixture.0@guc.edu.eg", password }, headers: { origin } });
      assert.equal(login.status(), 200);
      const page = await context.newPage();
      for (const width of [1280, 900, 390]) {
        await page.setViewportSize({ width, height: 900 }); await page.goto("/notifications");
        await page.getByRole("heading", { name: "Graduation plan submitted", exact: true }).waitFor();
        await page.getByRole("heading", { name: "Financial-reversal request needs review", exact: true }).waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      }
      await page.getByRole("button", { name: "Mark as read: Graduation plan submitted", exact: true }).click();
      const row = page.locator("li").filter({ has: page.getByRole("heading", { name: "Graduation plan submitted", exact: true }) });
      await row.getByRole("button", { name: "Mark as read: Graduation plan submitted", exact: true }).waitFor({ state: "hidden" });
      await page.reload(); await row.getByRole("heading").waitFor();
      assert.equal(await row.getByText("Unread", { exact: true }).count(), 0);
      assert.equal(await row.getByRole("button", { name: "Mark as read: Graduation plan submitted", exact: true }).count(), 0);
      assert.ok((await notices.findOne({ recipientId: ids[0], title: "Graduation plan submitted" }))?.isRead);
      assert.equal(await row.getByRole("link", { name: "View details: Graduation plan submitted", exact: true }).getAttribute("href"), "/advising/graduation-plans/" + event.entityId);
      await context.close();
      const studentContext = await browser.newContext({ baseURL: origin });
      assert.equal((await studentContext.request.post("/api/auth/login", { data: { email: "coordinator.fixture.student@student.guc.edu.eg", password }, headers: { origin } })).status(), 200);
      const studentPage = await studentContext.newPage();
      for (const width of [1280, 900, 390]) {
        await studentPage.setViewportSize({ width, height: 900 }); await studentPage.goto("/notifications");
        await studentPage.getByRole("heading", { name: "Extra hours approved", exact: true }).waitFor();
        await studentPage.getByRole("heading", { name: "Extra hours rejected", exact: true }).waitFor();
        assert.equal(await studentPage.getByRole("link", { name: "View details: Extra hours approved", exact: true }).getAttribute("href"), "/student/extra-hours");
        assert.equal(await studentPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      }
      await studentContext.close();
    } finally { await browser.close(); }
  }
});
