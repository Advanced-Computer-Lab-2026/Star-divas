/* eslint-disable @typescript-eslint/no-require-imports */
require("./register-typescript.cjs");
// Import the unchanged shared DB helper without connecting to a real database.
process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/advisor_unit_tests";
const assert = require("node:assert/strict");
const { test } = require("node:test");
const { Types } = require("mongoose");
const validator = require("../src/validators/advisor.validator.ts");
const { AdvisorService } = require("../src/services/advisor.service.ts");
const { AdvisorRepository } = require("../src/repositories/advisor.repository.ts");
const db = require("../src/lib/db.ts");
const { User } = require("../src/models/User.ts");
const { AdvisorEmail } = require("../src/models/AdvisorEmail.ts");

const coordinator = { _id: "111111111111111111111111", role: "coordinator", fullName: "Coordinator", email: "coordinator@guc.edu.eg" };
const advisor = { ...coordinator, _id: "222222222222222222222222", role: "advisor" };
const advisor2 = "333333333333333333333333";
const term = "444444444444444444444444";
const query = validator.advisingStudentQuerySchema.parse({});

function configureEmail(t) {
  const prior = { key: process.env.RESEND_API_KEY, from: process.env.ADVISOR_EMAIL_FROM };
  process.env.RESEND_API_KEY = "test-key-never-sent";
  process.env.ADVISOR_EMAIL_FROM = "advising@example.test";
  t.after(() => {
    if (prior.key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = prior.key;
    if (prior.from === undefined) delete process.env.ADVISOR_EMAIL_FROM; else process.env.ADVISOR_EMAIL_FROM = prior.from;
  });
}

function chain(value) {
  const result = { exec: async () => value };
  for (const name of ["session", "select", "populate", "sort", "skip", "limit", "lean"]) result[name] = () => result;
  return result;
}

test("staff-email lookup normalizes input and rejects student/external email", () => {
  assert.equal(validator.advisorEmailSchema.parse({ email: "  NOHA.ADEL@GUC.EDU.EG " }).email, "noha.adel@guc.edu.eg");
  for (const email of ["student@student.guc.edu.eg", "noha@example.com", "noha@guc.edu.eg.evil.test"]) {
    assert.equal(validator.advisorEmailSchema.safeParse({ email }).success, false);
  }
});

test("filters require term scoping, bound pagination, and validate IDs", () => {
  assert.equal(validator.advisingStudentQuerySchema.safeParse({ scheduleStatus: "draft" }).success, false);
  assert.equal(validator.advisingStudentQuerySchema.safeParse({ pendingRequestType: "extraHours" }).success, false);
  assert.equal(validator.advisingStudentQuerySchema.safeParse({ pageSize: 1000 }).success, false);
  assert.equal(validator.advisorAssignmentSchema.safeParse({ studentId: "64-12345", advisorId: "bad" }).success, false);
  assert.equal(validator.advisingStudentQuerySchema.parse({ term, scheduleStatus: "draft", page: "2" }).page, 2);
});

test("advisors cannot mutate membership or assign students", async () => {
  const service = new AdvisorService({});
  await assert.rejects(() => service.membership(advisor, "noha@guc.edu.eg", true), { status: 403 });
  await assert.rejects(() => service.assign(advisor, "64-12345", advisor2), { status: 403 });
});

test("membership remains usable without email configuration and notification stays pending", async t => {
  const prior = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  t.after(() => { if (prior !== undefined) process.env.RESEND_API_KEY = prior; });
  let pending = false;
  const service = new AdvisorService({
    setMembership: async () => ({ advisor: { email: "noha@guc.edu.eg" }, emailId: advisor2 }),
    claimEmail: async () => ({ recipientEmail: "noha@guc.edu.eg", recipientName: "Noha", added: true }),
    finishEmail: async (_id, providerId, error) => { assert.equal(providerId, null); pending = !!error; },
  });
  assert.equal((await service.membership(coordinator, "noha@guc.edu.eg", true)).emailStatus, "pending");
  assert.equal(pending, true);
});

test("provider failure retains the committed membership and a pending email", async t => {
  configureEmail(t);
  t.mock.method(globalThis, "fetch", async () => new Response("unavailable", { status: 503 }));
  let membership = false;
  let finish;
  const service = new AdvisorService({
    setMembership: async () => { membership = true; return { advisor: { email: "noha@guc.edu.eg" }, emailId: advisor2 }; },
    claimEmail: async () => ({ recipientEmail: "noha@guc.edu.eg", recipientName: "Noha", added: true }),
    finishEmail: async (...args) => { finish = args; },
  });
  const result = await service.membership(coordinator, "noha@guc.edu.eg", true);
  assert.equal(membership, true);
  assert.equal(result.emailStatus, "pending");
  assert.equal(finish[1], null);
  assert.match(finish[2], /Delivery failed/);
});

test("successful membership email includes recipient, event idempotency key and records provider ID", async t => {
  configureEmail(t);
  let finish;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options.headers["Idempotency-Key"], `advisor-membership/${advisor2}`);
    assert.deepEqual(JSON.parse(options.body).to, ["noha@guc.edu.eg"]);
    assert.match(JSON.parse(options.body).text, /removed from/);
    return Response.json({ id: "provider-id" });
  });
  const service = new AdvisorService({
    claimEmail: async () => ({ recipientEmail: "noha@guc.edu.eg", recipientName: "Noha", added: false }),
    finishEmail: async (...args) => { finish = args; },
  });
  assert.equal(await service.deliverEmail(coordinator, advisor2), "sent");
  assert.deepEqual(finish, [advisor2, "provider-id", null]);
});

test("already claimed/sent email does not call provider again", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Duplicate send"));
  const service = new AdvisorService({ claimEmail: async () => null });
  assert.equal(await service.deliverEmail(coordinator, advisor2), "unchanged");
});

test("student directory does not silently restrict advisors to their own students", async () => {
  const service = new AdvisorService({ listAdvisingStudents: async input => {
    assert.equal(input.advisorId, undefined);
    return { students: [{ assignedAdvisorId: advisor2 }], total: 1 };
  } });
  assert.equal((await service.students(advisor, query)).students[0].assignedAdvisorId, advisor2);
});

test("missing advisor/student details return controlled not-found errors", async () => {
  const service = new AdvisorService({ findAdvisorByEmail: async () => null, findStudent: async () => null });
  await assert.rejects(() => service.lookup(coordinator, "unknown@guc.edu.eg"), { status: 404 });
  await assert.rejects(() => service.student(advisor, "64-12345"), { status: 404 });
});

test("combined schedule/extra-hour filters intersect student sets and escape literal search", async t => {
  let filter;
  const lookups = [];
  t.mock.method(db, "connectToDatabase", async () => ({ connection: { collection(name) { return {
    find(input) {
      lookups.push([name, input]);
      return { toArray: async () => (name === "schedules" ? [{ studentId: "64-12345" }, { studentId: "64-99999" }] : [{ studentId: "64-12345" }]) };
    },
  }; } } }));
  t.mock.method(User, "find", input => { filter = input; return chain([]); });
  t.mock.method(User, "countDocuments", () => chain(0));
  await new AdvisorRepository().listAdvisingStudents(validator.advisingStudentQuerySchema.parse({
    search: ".*", advisorId: advisor._id, major: "CS", term, scheduleStatus: "draft", pendingRequestType: "extraHours",
  }));
  assert.equal(filter.$or[0].studentId.$regex, "\\.\\*");
  assert.equal(String(filter.assignedAdvisorId), advisor._id);
  assert.equal(filter.major, "CS");
  assert.deepEqual(filter.studentId.$in, ["64-12345"]);
  assert.equal(lookups[1][0], "extra_hours_requests");
  assert.equal(lookups[1][1].coordinatorDecision, "pending");
  assert.equal(String(lookups[1][1].term), term);
});

test("reassignment closes history and preserves academic/workflow data in one transaction", async t => {
  const now = new Date();
  const student = new User({ fullName: "Student", email: "student@student.guc.edu.eg", passwordHash: "test", role: "advisingStudent",
    studentId: "64-12345", assignedAdvisorId: advisor._id, workflowStatus: "draft",
    academicRecord: { current: ["CSEN 701"], completedHours: 90 },
    advisorHistory: [{ advisorId: advisor._id, assignedAt: now, unassignedAt: null }],
  });
  const academicBefore = JSON.stringify(student.academicRecord);
  let audit;
  let closed = false;
  const transaction = { withTransaction: async fn => fn(), endSession: async () => { closed = true; } };
  t.mock.method(db, "connectToDatabase", async () => ({ startSession: async () => transaction, connection: {
    collection: () => ({ insertOne: async (record, options) => { audit = record; assert.equal(options.session, transaction); } }),
  } }));
  t.mock.method(User, "findOneAndUpdate", (filter, update, options) => {
    assert.equal(filter.inAdvisingSystem, true); assert.equal(filter.accountStatus, "active");
    assert.equal(options.session, transaction); assert.equal(update.$inc.advisorRevision, 1);
    return chain({ _id: new Types.ObjectId(advisor2), fullName: "New Advisor", email: "new@guc.edu.eg" });
  });
  t.mock.method(User, "findOne", () => chain(student));
  t.mock.method(student, "save", async options => { assert.equal(options.session, transaction); return student; });
  await new AdvisorRepository().assignAdvisor("64-12345", advisor2, coordinator);
  assert.equal(String(student.assignedAdvisorId), advisor2);
  assert.equal(student.advisorHistory.length, 2);
  assert.ok(student.advisorHistory[0].unassignedAt instanceof Date);
  assert.equal(student.advisorHistory[1].unassignedAt, null);
  assert.equal(JSON.stringify(student.academicRecord), academicBefore);
  assert.equal(student.workflowStatus, "draft");
  assert.equal(String(audit.previousAdvisorId), advisor._id);
  assert.equal(audit.action, "assignAdvisor");
  assert.equal(closed, true);
});

test("advisor removal queues email and appends audit without deleting prior history or student assignment", async t => {
  const document = new User({ fullName: "Advisor", email: "noha@guc.edu.eg", passwordHash: "test", role: "advisor", inAdvisingSystem: true });
  const transaction = { withTransaction: async fn => fn(), endSession: async () => {} };
  const records = [];
  t.mock.method(db, "connectToDatabase", async () => ({ startSession: async () => transaction, connection: {
    collection: () => ({ insertMany: async (items, options) => { records.push(...items); assert.equal(options.session, transaction); } }),
  } }));
  t.mock.method(User, "findOne", () => chain(document));
  t.mock.method(User, "find", () => chain([{ studentId: "64-12345" }]));
  t.mock.method(document, "save", async () => document);
  t.mock.method(AdvisorEmail, "create", async (items, options) => {
    assert.equal(items[0].added, false); assert.equal(options.session, transaction);
    return [{ _id: new Types.ObjectId(advisor2) }];
  });
  const result = await new AdvisorRepository().setMembership("noha@guc.edu.eg", false, coordinator);
  assert.equal(result.advisor.inAdvisingSystem, false);
  assert.equal(document.accountStatus, "active");
  assert.equal(records[0].action, "removeAdvisor");
  assert.equal(records[0].studentId, "64-12345");
});
