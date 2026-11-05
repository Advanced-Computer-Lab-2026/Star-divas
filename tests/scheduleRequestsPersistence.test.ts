import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";

const enabled = process.env.SCHEDULE_REQUEST_TEST_CONFIRM === "isolated-database";

/** Explicit opt-in creates and removes ONLY a fresh, uniquely named test database. */
test("schedule requests: real MongoDB atomicity, final-seat races, filters and processing guard", { skip: !enabled }, async t => {
  assert.ok(process.env.MONGODB_URI, "Load .env.local or supply an explicit MongoDB URI");
  const target = new URL(process.env.MONGODB_URI!);
  assert.ok(["mongodb:", "mongodb+srv:"].includes(target.protocol));
  const originalDatabase = target.pathname;
  const databaseName = `acl_req_test_${randomUUID().replaceAll("-", "").slice(0, 24)}`;
  assert.match(databaseName, /^acl_req_test_[a-f\d]{24}$/);
  assert.notEqual(`/${databaseName}`, originalDatabase);
  target.pathname = `/${databaseName}`;
  process.env.MONGODB_URI = target.toString();

  const { default: mongoose } = await import("mongoose");
  const { hash } = await import("bcryptjs");
  const { connectToDatabase } = await import("@/lib/db");
  const { User } = await import("@/models/User");
  const { Term } = await import("@/models/Term");
  const { Course } = await import("@/models/Course");
  const { Schedule } = await import("@/models/Schedule");
  const { CourseOffering } = await import("@/models/CourseOffering");
  const { ScheduleTemplate } = await import("@/models/ScheduleTemplate");
  const { ScheduleSwapRequest } = await import("@/models/ScheduleSwapRequest");
  const { SlotChangeRequest } = await import("@/models/SlotChangeRequest");
  const { ScheduleRequestRepository } = await import("@/repositories/scheduleRequest.repository");
  const { ScheduleSlotAssignmentRepository } = await import("@/repositories/scheduleSlotAssignment.repository");
  const { ScheduleSwapService } = await import("@/services/scheduleSwap.service");
  const { SlotChangeService } = await import("@/services/slotChange.service");
  const connection = await connectToDatabase();
  const database = connection.connection.db!;
  assert.equal(database.databaseName, databaseName);
  let ownsDatabase = false;
  t.after(async () => {
    assert.equal(database.databaseName, databaseName);
    assert.match(database.databaseName, /^acl_req_test_[a-f\d]{24}$/);
    if (ownsDatabase) await database.dropDatabase();
    await mongoose.disconnect();
  });
  for (const collection of await database.listCollections().toArray()) {
    assert.equal(await database.collection(collection.name).countDocuments(), 0, "The test database must contain no existing rows");
  }
  ownsDatabase = true;
  const hello = await database.admin().command({ hello: 1 });
  assert.ok(hello.setName || hello.msg === "isdbgrid", "Transactions require a replica set or sharded cluster");
  await Promise.all([User.init(), Term.init(), Course.init(), Schedule.init(), CourseOffering.init(), ScheduleTemplate.init(), ScheduleSwapRequest.init(), SlotChangeRequest.init()]);
  const ids = Array.from({ length: 7 }, () => new mongoose.Types.ObjectId());
  const advisorId = ids[5];
  const termId = new mongoose.Types.ObjectId(), courseId = new mongoose.Types.ObjectId();
  const now = new Date("2026-11-05T12:00:00Z");
  const password = `Test-only-${randomUUID()}`;
  const passwordHash = await hash(password, 4);
  const people = ids.map((id, index) => ({ _id: id,
    fullName: index < 5 ? `Request Test Student ${index + 1}` : index === 5 ? "Request Test Advisor" : "Request Test Coordinator",
    email: index < 5 ? `requests.student.${index + 1}@student.guc.edu.eg` : index === 5 ? "requests.advisor@guc.edu.eg" : "requests.coordinator@guc.edu.eg",
    passwordHash, role: index < 3 ? "normalStudent" as const : index < 5 ? "advisingStudent" as const : index === 5 ? "advisor" as const : "coordinator" as const,
    accountStatus: "active" as const, inAdvisingSystem: index === 5,
    ...(index < 5 ? { studentId: `98-9010${index}`, studyGroup: index < 3 ? index === 0 ? 1 : 2 : undefined,
      major: "CS" as const, faculty: "MET" as const, currentSemester: 7, ...(index > 2 ? { assignedAdvisorId: advisorId } : {}) } : {}),
  }));
  await User.insertMany(people);
  await Term.create({ _id: termId, academicYear: "2026/2027", season: "Winter", termStart: "2026-09-01", termEnd: "2027-01-31",
    teachingStart: "2026-09-15", teachingEnd: "2027-01-15", swapDeadline: "2026-12-01", advisingDeadline: "2026-12-01" });
  await Course.create({ _id: courseId, code: "CSEN 901", title: "Schedule Request Test", lectureHours: 3, tutorialHours: 0, labHours: 0, totalHours: 3,
    creditHours: 3, courseType: "core", faculty: "MET", placements: [{ major: "CS", semester: 7 }], offeringSeasons: ["Winter"] });
  const slots = [1, 2, 3, 4].map((groupNumber, index) => ({ slotId: `REQUEST-L${groupNumber}`, type: "lecture" as const, groupNumber,
    day: "Saturday" as const, startTime: `${index + 8}:00`.padStart(5, "0"), endTime: `${index + 9}:00`.padStart(5, "0"), room: "H1",
    maxCapacity: index === 0 ? 3 : index === 1 ? 2 : 1, assignedCount: index === 0 ? 3 : index === 1 ? 2 : 0, remainingCapacity: index < 2 ? 0 : 1 }));
  const offering = await CourseOffering.create({ term: termId, academicYear: "2026/2027", season: "Winter", courseId, courseCode: "CSEN 901", isPublished: true, eligibleCohorts: [{ major: "CS", semester: 7 }], slots });
  const meeting = (index: number) => ({ courseCode: "CSEN 901", slotId: slots[index].slotId, type: slots[index].type, day: slots[index].day, startTime: slots[index].startTime, endTime: slots[index].endTime, room: slots[index].room });
  await Schedule.insertMany(people.slice(0, 5).map((person, index) => ({ studentId: person.studentId, term: termId, academicYear: "2026/2027", season: "Winter", studentType: person.role,
    studyGroup: index < 3 ? index === 0 ? 1 : 2 : null, status: index < 3 ? "processed" : "readyForStudentReview", version: 1,
    totalCreditHours: 3, validationStatus: { isValid: true, issues: [] }, assignedSlots: [meeting(index === 1 || index === 2 ? 1 : 0)] })));
  await ScheduleTemplate.insertMany([0, 1, 2].map(index => ({ term: termId, academicYear: "2026/2027", season: "Winter", faculty: "MET", major: "CS", semester: 7, studyGroup: index + 1, isPublished: true, slots: [meeting(index)] })));
  const actor = (index: number) => ({ userId: String(ids[index]), role: people[index].role, accountStatus: "active" as const, studentId: people[index].studentId, inAdvisingSystem: index === 5 });
  const repository = new ScheduleRequestRepository();
  const swaps = new ScheduleSwapService(repository, () => now);
  const changes = new SlotChangeService(repository, () => now);
  let losingRequest = "", losingStudent = "", normalPartnerIndex = 1;

  await t.test("one swap completer wins; both schedules/groups/versions persist; seat totals are unchanged", async () => {
    const target = await swaps.submit(actor(0), { term: String(termId), desiredGroups: [2] });
    const own = await Promise.all([1, 2].map(index => swaps.submit(actor(index), { term: String(termId), desiredGroups: [3] })));
    const before = (await CourseOffering.findById(offering._id).lean())!.slots;
    const results = await Promise.allSettled([1, 2].map(index => swaps.act(actor(index), target.id, "complete")));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    const winner = results[0].status === "fulfilled" ? 1 : 2;
    normalPartnerIndex = winner;
    const persisted = await repository.swap(target.id);
    assert.equal(persisted?.matchedWithStudentId, people[winner].studentId);
    assert.equal((await repository.schedule(people[0].studentId!, String(termId)))?.studyGroup, 2);
    assert.equal((await repository.schedule(people[winner].studentId!, String(termId)))?.studyGroup, 1);
    assert.equal((await repository.schedule(people[winner].studentId!, String(termId)))?.version, 2);
    assert.equal((await User.findById(ids[winner]).lean())?.studyGroup, 1);
    assert.equal((await repository.swap(own[winner - 1].id))?.status, "withdrawn");
    assert.deepEqual((await CourseOffering.findById(offering._id).lean())!.slots, before);
    const history = await swaps.list(actor(winner), { term: String(termId), view: "own", page: 1 });
    assert.ok(history.items.some(item => item.id === target.id));
    const { listStudents } = await import("@/services/student-directory.service");
    const directory = await listStudents({ search: people[winner].studentId! });
    assert.equal(directory.length, 1); assert.equal(directory[0].workflowStatus, "swapCompleted");
  });
  await t.test("same-meeting submissions race safely; real search/date/advisor filters and owner scoping work", async () => {
    const input = { term: String(termId), courseCode: "CSEN 901", currentSlotId: slots[0].slotId, preferenceNote: "Prefer a later lecture" };
    const duplicates = await Promise.allSettled([changes.submit(actor(3), input), changes.submit(actor(3), input)]);
    assert.equal(duplicates.filter(result => result.status === "fulfilled").length, 1);
    await changes.submit(actor(4), input);
    assert.equal((await changes.list(actor(5), { page: 1, search: "Student 4", status: "pending", advisorId: String(advisorId), courseCode: "CSEN 901", startDate: "2026-11-05", endDate: "2026-11-05" })).items.length, 1);
    assert.equal((await changes.list(actor(6), { page: 1, search: ".*" })).items.length, 0);
    assert.equal((await changes.list(actor(6), { page: 1, startDate: "2026-11-06" })).items.length, 0);
    assert.equal((await changes.list(actor(3), { page: 1 })).items.length, 1);
    const foreign = (await changes.list(actor(4), { page: 1 })).items[0];
    await assert.rejects(changes.detail(actor(3), foreign.id), /not found/);
  });
  await t.test("only one approval can take the final seat; the loser remains pending with its old seat", async () => {
    const pending = (await changes.list(actor(6), { page: 1, status: "pending" })).items;
    const results = await Promise.allSettled(pending.map(row => changes.act(actor(5), row.id, { action: "approve", approvedSlotId: slots[2].slotId, responseNote: "Approved" })));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    const loser = pending[results[0].status === "fulfilled" ? 1 : 0];
    losingRequest = loser.id; losingStudent = loser.studentId;
    const counts = (await CourseOffering.findById(offering._id).lean())!.slots;
    assert.equal(counts[0].assignedCount, 2); assert.equal(counts[2].assignedCount, 1); assert.equal(counts[2].remainingCapacity, 0);
    assert.equal((await repository.slotChange(loser.id))?.status, "pending");
    assert.equal((await repository.schedule(loser.studentId, String(termId)))?.assignedSlots[0].slotId, slots[0].slotId);
    assert.equal((await repository.schedule(loser.studentId, String(termId)))?.status, "readyForStudentReview");
  });
  await t.test("processing guard rechecks real pending records inside its transaction", async () => {
    const processing = new ScheduleSlotAssignmentRepository();
    await assert.rejects(processing.commitProcessSchedule({ studentId: losingStudent, termId: String(termId), totalCreditHours: 3 }), /pending slot-change/);
    assert.equal((await repository.schedule(losingStudent, String(termId)))?.status, "readyForStudentReview");
  });
  await t.test("a failure after moving seats rolls back actual MongoDB schedule/capacity/request writes", async () => {
    class FailingRepository extends ScheduleRequestRepository {
      override transaction<T>(work: (store: import("../src/types/scheduleRequest.types").ScheduleRequestStore) => Promise<T>) {
        return super.transaction(store => work(new Proxy(store, { get(target, key, receiver) {
          if (key === "updateSlotChange") return async () => { throw new Error("Injected persistence failure"); };
          const value = Reflect.get(target, key, receiver); return typeof value === "function" ? value.bind(target) : value;
        } })));
      }
    }
    const before = await repository.schedule(losingStudent, String(termId));
    const counts = (await CourseOffering.findById(offering._id).lean())!.slots;
    await assert.rejects(new SlotChangeService(new FailingRepository(), () => now).act(actor(6), losingRequest,
      { action: "approve", approvedSlotId: slots[3].slotId, responseNote: "" }), /Injected/);
    assert.deepEqual(await repository.schedule(losingStudent, String(termId)), before);
    assert.deepEqual((await CourseOffering.findById(offering._id).lean())!.slots, counts);
    assert.equal((await repository.slotChange(losingRequest))?.status, "pending");
  });
  await t.test("reassignment immediately revokes the former Advisor's list/detail/action access", async () => {
    await User.updateOne({ studentId: losingStudent }, { $set: { assignedAdvisorId: null } });
    assert.ok(!(await changes.list(actor(5), { page: 1 })).items.some(row => row.id === losingRequest));
    await assert.rejects(changes.detail(actor(5), losingRequest), /not found/);
    await assert.rejects(changes.act(actor(5), losingRequest, { action: "reject", responseNote: "" }), /not found/);
    await User.updateOne({ studentId: losingStudent }, { $set: { assignedAdvisorId: advisorId } });
  });

  if (process.env.SCHEDULE_REQUEST_BROWSER === "1") {
    const { verifyScheduleRequestBrowser } = await import("./support/scheduleRequestBrowser");
    await t.test("production browser role flows and responsive layouts", async () => {
      await verifyScheduleRequestBrowser({ people, password, term: String(termId), losingStudent, losingRequest, normalPartnerIndex });
    });
  }
  await t.test("submission racing final processing cannot leave a processed schedule with a pending request", async () => {
    const index = people.findIndex(person => person.studentId === losingStudent);
    for (const row of (await changes.list(actor(index), { page: 1, status: "pending" })).items) {
      await changes.act(actor(index), row.id, { action: "withdraw" });
    }
    const schedule = (await repository.schedule(losingStudent, String(termId)))!;
    const results = await Promise.allSettled([
      changes.submit(actor(index), { term: String(termId), courseCode: "CSEN 901", currentSlotId: schedule.assignedSlots[0].slotId, preferenceNote: "Processing race" }),
      new ScheduleSlotAssignmentRepository().commitProcessSchedule({ studentId: losingStudent, termId: String(termId), totalCreditHours: 3 }),
    ]);
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    const saved = (await repository.schedule(losingStudent, String(termId)))!;
    const pending = (await changes.list(actor(index), { page: 1, status: "pending" })).items;
    assert.ok(saved.status === "processed" ? pending.length === 0 : saved.status === "readyForStudentReview" && pending.length === 1);
  });
});
