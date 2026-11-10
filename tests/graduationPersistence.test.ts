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
    await service.createPlan(actor(0), { ...input, terms: [] });
    await GraduationPlanModel.updateOne({ _id: plan.id }, { $set: { submittedAt: new Date("2026-11-09T22:30:00Z") } });
    const query = { page: 1, advisorId: String(ids[0]), status: "submitted" as const, fromDate: "2026-11-10", toDate: "2026-11-10", search: "Graduation QA Advisor 1" };
    assert.equal((await service.listPlans(actor(2), query)).total, 1);
    assert.equal((await service.listPlans(actor(2), { ...query, search: people[0].email.toUpperCase() })).total, 1);
    assert.equal((await service.listPlans(actor(2), { ...query, search: people[3].studentId })).total, 1);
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
    await GraduationPlanModel.deleteMany({}); await ExitExamRequestModel.deleteMany({});
  });
  await t.test("server pagination traverses every result without exposing private drafts", async () => {
    const plan = await service.createPlan(actor(0), input);
    const raw = await GraduationPlanModel.findById(plan.id).lean();
    const { _id: _discard, ...fields } = raw!;
    void _discard;
    await GraduationPlanModel.insertMany(Array.from({ length: 22 }, () => ({ ...fields, status: "submitted", submittedAt: new Date("2026-11-10T12:00:00Z") })));
    assert.equal((await service.listPlans(actor(2), { page: 1 })).entries.length, 20);
    const second = await service.listPlans(actor(2), { page: 2 });
    assert.equal(second.entries.length, 2); assert.equal(second.total, 22); assert.equal(second.totalPages, 2);
    await GraduationPlanModel.deleteMany({});
  });
  if (process.env.GRADUATION_BROWSER === "1") {
    const { verifyGraduationBrowser } = await import("./support/graduationBrowser");
    await t.test("real login, UI workflow, role permissions, accessibility and responsive theme", () => verifyGraduationBrowser({ people, password, studentId: input.studentId }));
  }
});
