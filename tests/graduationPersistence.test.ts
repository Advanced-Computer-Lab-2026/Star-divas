import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import type { GraduationActor, GraduationInput } from "@/types/graduation.types";

const enabled = process.env.GRADUATION_TEST_CONFIRM === "isolated-database";

/** Uses only a freshly generated, empty database; never writes to the URI's original database. */
test("graduation: MongoDB persistence, races, filtered visibility and optional production browser", { skip: !enabled }, async t => {
  assert.ok(process.env.MONGODB_URI, "Load .env.local or provide MONGODB_URI.");
  const target = new URL(process.env.MONGODB_URI!);
  assert.ok(["mongodb:", "mongodb+srv:"].includes(target.protocol));
  const sourceDatabase = target.pathname;
  const databaseName = `acl_grad_test_${randomUUID().replaceAll("-", "").slice(0, 24)}`;
  assert.match(databaseName, /^acl_grad_test_[a-f\d]{24}$/);
  assert.notEqual(`/${databaseName}`, sourceDatabase);
  target.pathname = `/${databaseName}`;
  process.env.MONGODB_URI = target.toString();
  const { default: mongoose } = await import("mongoose");
  const { hash } = await import("bcryptjs");
  const { connectToDatabase } = await import("@/lib/db");
  const { User } = await import("@/models/User");
  const { Term } = await import("@/models/Term");
  const { Course } = await import("@/models/Course");
  const { CourseOffering } = await import("@/models/CourseOffering");
  const { GraduationPlanModel } = await import("@/models/GraduationPlan");
  const { ExitExamRequestModel } = await import("@/models/ExitExamRequest");
  const { MongoGraduationRepository } = await import("@/repositories/graduation.repository");
  const { GraduationService } = await import("@/services/graduation.service");
  const connection = await connectToDatabase();
  const database = connection.connection.db!;
  const notifications = database.collection("notifications");
  assert.equal(database.databaseName, databaseName);
  let ownsDatabase = false;
  t.after(async () => {
    assert.equal(database.databaseName, databaseName);
    assert.match(database.databaseName, /^acl_grad_test_[a-f\d]{24}$/);
    if (ownsDatabase) await database.dropDatabase();
    await mongoose.disconnect();
  });
  // Model registration may already have auto-created empty collections on connect.
  for (const collection of await database.listCollections().toArray()) {
    assert.equal(await database.collection(collection.name).countDocuments(), 0, "The generated test database must contain no existing data.");
  }
  ownsDatabase = true;
  const hello = await database.admin().command({ hello: 1 });
  assert.ok(hello.setName || hello.msg === "isdbgrid", "Transactions require a replica set.");
  await Promise.all([User.init(), Term.init(), Course.init(), CourseOffering.init(), GraduationPlanModel.init(), ExitExamRequestModel.init()]);
  const ids = Array.from({ length: 7 }, () => new mongoose.Types.ObjectId());
  const roles = ["advisor", "advisor", "coordinator", "advisingStudent", "advisingStudent", "normalStudent", "administrator"] as const;
  const password = `Graduation-test-${randomUUID()}`;
  const passwordHash = await hash(password, 4);
  const people = roles.map((role, index) => ({ _id: ids[index], role, accountStatus: "active" as const,
    fullName: index < 2 ? `Graduation QA Advisor ${index + 1}` : `Graduation QA ${role} ${index}`,
    email: index >= 3 && index <= 5 ? `graduation.student.${index}@student.guc.edu.eg` : `graduation.staff.${index}@guc.edu.eg`,
    passwordHash, inAdvisingSystem: index < 2,
    ...(index >= 3 && index <= 5 ? { studentId: `98-9020${index}`, faculty: "MET" as const, major: "CS" as const, currentSemester: 7, gpa: 2.1, academicStanding: "good" as const,
      assignedAdvisorId: ids[0], academicRecord: { completedHours: 150, completed: [{ code: "CSEN 101", grade: "A", academicYear: "2025/2026", season: "Winter" as const }], current: [], remaining: ["CSEN 701", "CSEN 702", "CSEN 703"], failed: ["CSEN 703"], unattended: [] } } : {}),
  }));
  await User.insertMany(people);
  const termIds = Array.from({ length: 3 }, () => new mongoose.Types.ObjectId());
  await Term.insertMany([
    { _id: termIds[0], season: "Winter", termStart: "2026-10-01", termEnd: "2027-01-31", teachingStart: "2026-10-01", teachingEnd: "2027-01-20", advisingDeadline: "2026-12-31" },
    { _id: termIds[1], season: "Spring", termStart: "2027-02-01", termEnd: "2027-05-31", teachingStart: "2027-02-01", teachingEnd: "2027-05-20", advisingDeadline: "2027-02-01" },
    { _id: termIds[2], season: "Summer", termStart: "2027-06-01", termEnd: "2027-09-30", teachingStart: "2027-06-01", teachingEnd: "2027-09-20", advisingDeadline: "2027-06-01" },
  ].map(term => ({ ...term, academicYear: "2026/2027", swapDeadline: term.advisingDeadline })));
  const courseIds = Array.from({ length: 3 }, () => new mongoose.Types.ObjectId());
  const codes = ["CSEN 701", "CSEN 702", "CSEN 703"];
  await Course.insertMany(codes.map((code, index) => ({ _id: courseIds[index], code, title: `Graduation Test Course ${index + 1}`, lectureHours: 2, tutorialHours: 2, labHours: 2, totalHours: 6,
    creditHours: 6, courseType: "core", faculty: "MET", placements: [{ major: "CS", semester: 7 }], offeringSeasons: [index === 0 ? "Winter" : index === 1 ? "Spring" : "SummerRound1"],
    prerequisites: index === 1 ? [codes[0]] : [] })));
  await CourseOffering.insertMany(codes.map((courseCode, index) => ({ term: termIds[index], academicYear: "2026/2027", season: ["Winter", "Spring", "Summer"][index],
    courseId: courseIds[index], courseCode, isPublished: true, slots: [], eligibleCohorts: [{ major: "CS", semester: 7 }] })));
  const actor = (index: number): GraduationActor => ({ userId: String(ids[index]), role: roles[index], accountStatus: "active", inAdvisingSystem: index < 2, studentId: people[index].studentId });
  const service = new GraduationService(new MongoGraduationRepository(), () => new Date("2026-11-10T12:00:00Z"));
  const input: GraduationInput = { studentId: people[3].studentId!, terms: codes.map((code, index) => ({ term: String(termIds[index]), courses: [code] })), exitExamRequestId: null };

  await t.test("eligible exit students are filtered before pagination and update after request decisions", async () => {
    const first = await service.exitCandidates(actor(0), { page: 1 });
    assert.equal(first.total, 2);
    assert.equal((await service.exitCandidates(actor(0), { page: 1, search: people[3].studentId!.slice(-3) })).total, 1);
    assert.equal((await service.exitCandidates(actor(0), { page: 1, search: people[3].fullName.toUpperCase() })).total, 1);
    assert.equal((await service.exitCandidates(actor(0), { page: 1, search: people[3].email.toUpperCase() })).total, 1);
    assert.equal((await service.exitCandidates(actor(0), { page: 1, search: ".*" })).total, 0);
    for (const index of [2, 3, 5, 6]) await assert.rejects(service.exitCandidates(actor(index), { page: 1 }));
    await User.updateOne({ _id: ids[4] }, { $set: { "academicRecord.failed": ["CSEN 702", "CSEN 703"] } });
    assert.equal((await service.exitCandidates(actor(0), { page: 1 })).total, 1);
    await User.updateOne({ _id: ids[4] }, { $set: { "academicRecord.failed": ["CSEN 703", "CSEN 703"] } });
    assert.equal((await service.exitCandidates(actor(0), { page: 1 })).total, 2);
    await User.updateOne({ _id: ids[4] }, { $set: { accountStatus: "inactive" } });
    assert.equal((await service.exitCandidates(actor(0), { page: 1 })).total, 1);
    await User.updateOne({ _id: ids[4] }, { $set: { accountStatus: "active", "academicRecord.failed": ["UNKNOWN"] } });
    assert.equal((await service.exitCandidates(actor(0), { page: 1 })).total, 1);
    await User.updateOne({ _id: ids[4] }, { $set: { "academicRecord.failed": ["CSEN 703"] } });
    const request = await service.createExit(actor(0), { studentId: input.studentId, courseCode: "CSEN 703", reason: "No valid repeat placement before graduation" });
    assert.equal((await service.exitCandidates(actor(0), { page: 1 })).total, 1);
    await service.decideExit(actor(2), request.id, { version: request.version, decision: "rejected", note: "Use a valid term" });
    assert.equal((await service.exitCandidates(actor(0), { page: 1 })).total, 2);
    const next = await service.createExit(actor(0), { studentId: input.studentId, courseCode: "CSEN 703", reason: "No valid repeat placement before graduation" });
    await service.decideExit(actor(2), next.id, { version: next.version, decision: "approved", note: "Approval for this window" });
    assert.equal((await service.exitCandidates(actor(0), { page: 1 })).total, 1);
    await ExitExamRequestModel.deleteMany({});
  });
  await t.test("graduation notifications preserve draft privacy, route events and roll back failed publication", async () => {
    const notifications = database.collection("notifications");
    await notifications.deleteMany({});
    let plan = await service.createPlan(actor(0), input);
    assert.equal(await notifications.countDocuments({ recipientId: ids[0] }), 1);
    assert.equal(await notifications.countDocuments({ recipientId: { $ne: ids[0] } }), 0);
    plan = await service.updatePlan(actor(0), plan.id, { ...input, version: plan.version });
    assert.equal(await notifications.countDocuments({ title: "Graduation draft saved" }), 1);
    plan = await service.submitPlan(actor(0), plan.id, plan.version);
    assert.equal(await notifications.countDocuments({ title: "Graduation plan submitted", recipientId: ids[2] }), 1);
    assert.equal(await notifications.countDocuments({ recipientId: ids[3] }), 0);
    plan = await service.decidePlan(actor(2), plan.id, { version: plan.version, decision: "rejected", note: "Correct this private draft" });
    assert.equal(await notifications.countDocuments({ title: "Graduation plan returned for correction", recipientId: ids[0] }), 1);
    assert.equal(await notifications.countDocuments({ recipientId: ids[3], title: "Graduation plan rejected" }), 1);
    plan = await service.submitPlan(actor(0), plan.id, plan.version);
    await service.decidePlan(actor(2), plan.id, { version: plan.version, decision: "accepted", note: "Graduation roadmap approved" });
    assert.equal(await notifications.countDocuments({ title: "Graduation plan accepted", recipientId: ids[3] }), 1);
    let request = await service.createExit(actor(0), { studentId: input.studentId, courseCode: "CSEN 703", reason: "No valid repeat placement" });
    assert.equal(await notifications.countDocuments({ title: "Exit-exam request submitted" }), 3);
    request = await service.decideExit(actor(2), request.id, { version: request.version, decision: "rejected", note: "Repeat the course" });
    assert.equal(await notifications.countDocuments({ title: "Exit-exam request rejected" }), 2);
    request = await service.createExit(actor(0), { studentId: input.studentId, courseCode: "CSEN 703", reason: "No valid repeat placement" });
    await service.decideExit(actor(2), request.id, { version: request.version, decision: "approved", note: "Exam approved" });
    assert.equal(await notifications.countDocuments({ title: "Exit-exam request approved" }), 2);
    assert.equal(await notifications.countDocuments({ recipientId: ids[1] }), 0);
    await GraduationPlanModel.deleteMany({}); await ExitExamRequestModel.deleteMany({});
    const { notificationRepository } = await import("@/repositories/notification.repository");
    const original = notificationRepository.publishOnce;
    notificationRepository.publishOnce = async () => { throw new Error("Publication unavailable"); };
    try { await assert.rejects(service.createPlan(actor(0), input), /Publication unavailable/); }
    finally { notificationRepository.publishOnce = original; }
    assert.equal(await GraduationPlanModel.countDocuments(), 0);
    const draft = await service.createPlan(actor(0), input);
    await service.deletePlan(actor(0), draft.id, draft.version);
    assert.equal(await notifications.countDocuments({ title: "Graduation draft deleted", recipientId: ids[0] }), 1);
    await notifications.deleteMany({});
  });
  await t.test("one-plan unique index prevents simultaneous creation by two Advisors", async () => {
    const results = await Promise.allSettled([service.createPlan(actor(0), input), service.createPlan(actor(1), input)]);
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    assert.equal(await GraduationPlanModel.countDocuments({ studentId: input.studentId }), 1);
    const index = (await GraduationPlanModel.collection.indexes()).find(index => index.name === "graduation_plan_student_unique");
    assert.equal(index?.unique, true);
    await GraduationPlanModel.deleteMany({});
  });

  await t.test("real private drafts are hidden by list queries and direct reads", async () => {
    const draft = await service.createPlan(actor(0), { ...input, terms: [] });
    assert.equal((await service.listPlans(actor(0), { page: 1 })).total, 1);
    for (const index of [1, 2, 3, 4]) {
      assert.equal((await service.listPlans(actor(index), { page: 1 })).total, 0);
      await assert.rejects(service.getPlan(actor(index), draft.id));
    }
    await service.deletePlan(actor(0), draft.id, 1);
    assert.equal(await GraduationPlanModel.countDocuments(), 0);
  });
  await t.test("concurrent save/submit and competing Coordinator decisions never overwrite a newer state", async () => {
    const draft = await service.createPlan(actor(0), input);
    const race = await Promise.allSettled([service.updatePlan(actor(0), draft.id, { ...input, version: 1 }), service.submitPlan(actor(0), draft.id, 1)]);
    assert.equal(race.filter(result => result.status === "fulfilled").length, 1);
    let plan = (await service.getPlan(actor(0), draft.id)).plan;
    assert.equal(plan.version, 2);
    if (plan.status === "privateDraft") plan = await service.submitPlan(actor(0), plan.id, plan.version);
    const decisions = await Promise.allSettled([service.decidePlan(actor(2), plan.id, { version: plan.version, decision: "accepted", note: "Fits within one year" }), service.decidePlan(actor(2), plan.id, { version: plan.version, decision: "rejected", note: "Correct this roadmap" })]);
    assert.equal(decisions.filter(result => result.status === "fulfilled").length, 1);
    const final = (await service.getPlan(actor(0), plan.id)).plan;
    assert.equal(final.reviews.length, 1);
    await GraduationPlanModel.deleteMany({ _id: draft.id });
  });
  await t.test("combined status/Advisor/search/Cairo date filters exclude drafts and search literal text", async () => {
    let plan = await service.createPlan(actor(0), input); plan = await service.submitPlan(actor(0), plan.id, 1);
    await service.createPlan(actor(0), { ...input, studentId: people[4].studentId!, terms: [] });
    await GraduationPlanModel.updateOne({ _id: plan.id }, { $set: { submittedAt: new Date("2026-11-09T22:30:00Z") } });
    const query = { page: 1, advisorId: String(ids[0]), status: "submitted" as const, fromDate: "2026-11-10", toDate: "2026-11-10", search: "Graduation QA Advisor 1" };
    assert.equal((await service.listPlans(actor(2), query)).total, 1);
    assert.equal((await service.listPlans(actor(2), { ...query, search: people[0].email.toUpperCase() })).total, 1);
    assert.equal((await service.listPlans(actor(2), { ...query, search: people[3].studentId })).total, 1);
    assert.equal((await service.listPlans(actor(2), { ...query, search: people[3].studentId!.slice(0, 4) })).total, 1);
    assert.equal((await service.listPlans(actor(0), { page: 1, search: people[3].studentId!.slice(-3) })).total, 1);
    assert.equal((await service.listPlans(actor(0), { page: 1, search: people[3].fullName.toUpperCase() })).total, 1);
    assert.equal((await service.listPlans(actor(0), { page: 1, search: people[3].email.toUpperCase() })).total, 1);
    assert.equal((await service.listPlans(actor(0), { page: 1, search: people[0].fullName })).total, 0);
    assert.equal((await service.listPlans(actor(0), { page: 1, search: people[0].email })).total, 0);
    assert.equal((await service.listPlans(actor(1), { page: 1, search: people[3].email })).total, 0);
    assert.equal((await service.listPlans(actor(2), { ...query, search: ".*" })).total, 0);
    assert.equal((await service.listPlans(actor(2), { ...query, toDate: "2026-11-09", fromDate: "2026-11-09" })).total, 0);
    await GraduationPlanModel.deleteMany({});
  });
  await t.test("rejection returns to a private draft, resubmission retains notes and acceptance unlocks only the owning student", async () => {
    let plan = await service.createPlan(actor(0), input); plan = await service.submitPlan(actor(0), plan.id, 1);
    plan = await service.decidePlan(actor(2), plan.id, { version: plan.version, decision: "rejected", note: "Check the term order" });
    assert.equal((await service.listPlans(actor(2), { page: 1 })).total, 0);
    plan = await service.updatePlan(actor(0), plan.id, { ...input, version: plan.version });
    plan = await service.submitPlan(actor(0), plan.id, plan.version);
    plan = await service.decidePlan(actor(2), plan.id, { version: plan.version, decision: "accepted", note: "Graduation within one year confirmed" });
    assert.equal(plan.reviews.length, 2);
    assert.equal(await notifications.countDocuments({ recipientId: ids[2], "relatedEntity.entityId": new mongoose.Types.ObjectId(plan.id), title: "Graduation plan submitted" }), 2);
    assert.equal(await notifications.countDocuments({ recipientId: ids[3], "relatedEntity.entityId": new mongoose.Types.ObjectId(plan.id), title: "Graduation plan rejected" }), 1);
    assert.equal(await notifications.countDocuments({ recipientId: ids[3], "relatedEntity.entityId": new mongoose.Types.ObjectId(plan.id), title: "Graduation plan accepted" }), 1);
    assert.equal(await notifications.countDocuments({ recipientId: ids[4], "relatedEntity.entityId": new mongoose.Types.ObjectId(plan.id) }), 0);
    assert.equal((await service.listPlans(actor(3), { page: 1 })).total, 1);
    assert.equal((await service.listPlans(actor(4), { page: 1 })).total, 0);
    await GraduationPlanModel.deleteMany({});
  });
  await t.test("pending exit-exam duplicates race safely; approval can replace only the covered course", async () => {
    const request = { studentId: input.studentId, courseCode: codes[2], reason: "No valid summer placement remains; assess the documented restriction before approval" };
    const duplicates = await Promise.allSettled([service.createExit(actor(0), request), service.createExit(actor(1), request)]);
    assert.equal(duplicates.filter(result => result.status === "fulfilled").length, 1);
    const exit = (await service.listExits(actor(2), { page: 1 })).entries[0];
    await service.decideExit(actor(2), exit.id, { version: exit.version, decision: "approved", note: "Exit exam approved" });
    const draft = await service.createPlan(actor(0), { ...input, terms: input.terms.slice(0, 2), exitExamRequestId: exit.id });
    assert.equal((await service.submitPlan(actor(0), draft.id, 1)).status, "submitted");
    assert.equal((await service.listExits(actor(3), { page: 1 })).entries[0].coordinatorNote, "Exit exam approved");
    assert.equal(await notifications.countDocuments({ recipientId: ids[2], "relatedEntity.entityId": new mongoose.Types.ObjectId(exit.id), title: "Exit-exam request submitted" }), 1);
    assert.equal(await notifications.countDocuments({ recipientId: ids[3], "relatedEntity.entityId": new mongoose.Types.ObjectId(exit.id), title: "Exit-exam request approved" }), 1);
    await GraduationPlanModel.deleteMany({}); await ExitExamRequestModel.deleteMany({});
  });
  await t.test("notification failure rolls back graduation submission", async () => {
    const { notificationRepository } = await import("@/repositories/notification.repository");
    const plan = await service.createPlan(actor(0), input);
    const publish = notificationRepository.publishOnce.bind(notificationRepository);
    notificationRepository.publishOnce = async () => { throw new Error("Injected graduation notification failure"); };
    try { await assert.rejects(service.submitPlan(actor(0), plan.id, plan.version), /Injected graduation/); }
    finally { notificationRepository.publishOnce = publish; }
    assert.equal((await GraduationPlanModel.findById(plan.id).lean())?.status, "privateDraft");
    assert.equal(await notifications.countDocuments({ "relatedEntity.entityId": new mongoose.Types.ObjectId(plan.id), title: "Graduation plan submitted" }), 0);
    assert.equal(await notifications.countDocuments({ "relatedEntity.entityId": new mongoose.Types.ObjectId(plan.id), title: "Graduation draft created" }), 1);
    await GraduationPlanModel.deleteMany({});
  });
  await t.test("server pagination traverses every result without exposing private drafts", async () => {
    const plan = await service.createPlan(actor(0), input);
    const raw = await GraduationPlanModel.findById(plan.id).lean();
    const { _id: _discard, ...fields } = raw!;
    void _discard;
    const studentIds = Array.from({ length: 22 }, (_, index) => `98-${91000 + index}`);
    const { _id: _studentId, ...studentFields } = people[3];
    void _studentId;
    await User.insertMany(studentIds.map((studentId, index) => ({ ...studentFields, studentId, email: `graduation.pagination.${index}@student.guc.edu.eg` })));
    await GraduationPlanModel.insertMany(studentIds.map(studentId => ({ ...fields, studentId, status: "submitted", submittedAt: new Date("2026-11-10T12:00:00Z") })));
    assert.equal((await service.listPlans(actor(2), { page: 1 })).entries.length, 20);
    const second = await service.listPlans(actor(2), { page: 2 });
    assert.equal(second.entries.length, 2); assert.equal(second.total, 22); assert.equal(second.totalPages, 2);
    const eligibleFirst = await service.exitCandidates(actor(0), { page: 1, search: "98-91" });
    const eligibleSecond = await service.exitCandidates(actor(0), { page: 2, search: "98-91" });
    assert.equal(eligibleFirst.total, 22); assert.equal(eligibleFirst.entries.length, 20); assert.equal(eligibleSecond.entries.length, 2);
    assert.equal(new Set([...eligibleFirst.entries, ...eligibleSecond.entries].map(student => student.studentId)).size, 22);
    await GraduationPlanModel.deleteMany({});
  });
  const creditStudentId = "98-90207";
  await t.test("over-limit draft creation and updates are rejected without losing the existing allocation", async () => {
    const heavyId = new mongoose.Types.ObjectId();
    await Course.create({ _id: heavyId, code: "CSEN 704", title: "Credit limit boundary fixture", lectureHours: 12, tutorialHours: 12, labHours: 0, totalHours: 24,
      creditHours: 24, courseType: "core", faculty: "MET", placements: [{ major: "CS", semester: 7 }], offeringSeasons: ["Winter", "Spring"], prerequisites: [] });
    await CourseOffering.insertMany([0, 1].map(index => ({ term: termIds[index], academicYear: "2026/2027", season: index === 0 ? "Winter" : "Spring", courseId: heavyId,
      courseCode: "CSEN 704", isPublished: true, slots: [], eligibleCohorts: [{ major: "CS", semester: 7 }] })));
    await User.create({ ...people[3], _id: new mongoose.Types.ObjectId(), studentId: creditStudentId, email: "graduation.credit-limit@student.guc.edu.eg", fullName: "Credit Limit Test Student",
      academicRecord: { ...people[3].academicRecord!, remaining: ["CSEN 701", "CSEN 704"], failed: [] } });
    const overLimit = { studentId: creditStudentId, terms: [{ term: String(termIds[0]), courses: ["CSEN 701", "CSEN 704"] }], exitExamRequestId: null };
    await assert.rejects(service.createPlan(actor(0), overLimit));
    assert.equal(await GraduationPlanModel.countDocuments({ studentId: creditStudentId }), 0);
    const draft = await service.createPlan(actor(0), { ...overLimit, terms: [{ term: String(termIds[0]), courses: ["CSEN 704"] }] });
    await assert.rejects(service.updatePlan(actor(0), draft.id, { ...overLimit, version: draft.version }));
    const unchanged = (await service.getPlan(actor(0), draft.id)).plan;
    assert.equal(unchanged.version, draft.version); assert.equal(unchanged.terms[0].termHours, 24);
    await service.deletePlan(actor(0), draft.id, draft.version);
  });
  if (process.env.GRADUATION_BROWSER === "1") {
    const { verifyGraduationBrowser } = await import("./support/graduationBrowser");
    await t.test("real login, UI workflow, role permissions, accessibility and responsive theme", () => verifyGraduationBrowser({ people, password, studentId: input.studentId, otherStudentId: people[4].studentId!, creditStudentId }));
  }
});
