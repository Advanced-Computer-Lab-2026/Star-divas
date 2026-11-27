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
  const ids = Array.from({ length: 8 }, () => new mongoose.Types.ObjectId());
  const advisorId = ids[5];
  const termId = new mongoose.Types.ObjectId(), courseId = new mongoose.Types.ObjectId();
  const now = new Date("2026-11-05T12:00:00Z");
  const password = `Test-only-${randomUUID()}`;
  const passwordHash = await hash(password, 4);
  const people = ids.map((id, index) => ({ _id: id,
    fullName: index < 5 ? `Request Test Student ${index + 1}` : index === 5 ? "Request Test Advisor" : index === 6 ? "Request Test Coordinator" : "Request Test Administrator",
    email: index < 5 ? `requests.student.${index + 1}@student.guc.edu.eg` : index === 5 ? "requests.advisor@guc.edu.eg" : index === 6 ? "requests.coordinator@guc.edu.eg" : "requests.admin@guc.edu.eg",
    passwordHash, role: index < 3 ? "normalStudent" as const : index < 5 ? "advisingStudent" as const : index === 5 ? "advisor" as const : index === 6 ? "coordinator" as const : "administrator" as const,
    accountStatus: "active" as const, inAdvisingSystem: index === 5,
    ...(index < 5 ? { studentId: `98-9010${index}`, studyGroup: index < 3 ? index === 0 ? 1 : 2 : undefined,
      major: "CS" as const, faculty: "MET" as const, currentSemester: 7, ...(index > 2 ? { assignedAdvisorId: advisorId } : {}) } : {}),
  }));
  await User.insertMany(people);
  await Term.create({ _id: termId, academicYear: "2026/2027", season: "Winter", termStart: "2026-09-01", termEnd: "2027-01-31",
    teachingStart: "2026-09-15", teachingEnd: "2027-01-15", swapDeadline: "2026-12-01", advisingDeadline: "2026-12-01" });
  await Course.create({ _id: courseId, code: "CSEN 901", title: "Schedule Request Test", lectureHours: 2, tutorialHours: 2, labHours: 2, totalHours: 6,
    creditHours: 6, courseType: "core", faculty: "MET", placements: [{ major: "CS", semester: 7 }], offeringSeasons: ["Winter"] });
  const slots: import("../src/types/slot.types").IOfferingSlot[] = [1, 2, 3, 4].map((groupNumber, index) => ({ slotId: `REQUEST-L${groupNumber}`, type: "lecture" as const, groupNumber,
    day: "Saturday" as const, startTime: `${index + 8}:00`.padStart(5, "0"), endTime: `${index + 9}:00`.padStart(5, "0"), room: "H1",
    maxCapacity: index === 0 ? 3 : index === 1 ? 2 : 1, assignedCount: index === 0 ? 3 : index === 1 ? 2 : 0, remainingCapacity: index < 2 ? 0 : 1 }));
  for (const [prefix, type, day] of [["T", "tutorial", "Sunday"], ["B", "lab", "Monday"]] as const) {
    for (let group = 1; group <= 3; group++) slots.push({ ...slots[group - 1],
      slotId: `REQUEST-${prefix}${group}`, type, day, groupNumber: group });
  }
  const offering = await CourseOffering.create({ term: termId, academicYear: "2026/2027", season: "Winter", courseId, courseCode: "CSEN 901", isPublished: true, eligibleCohorts: [{ major: "CS", semester: 7 }], slots });
  const meeting = (index: number) => ({ courseCode: "CSEN 901", slotId: slots[index].slotId, type: slots[index].type, day: slots[index].day, startTime: slots[index].startTime, endTime: slots[index].endTime, room: slots[index].room });
  await Schedule.insertMany(people.slice(0, 5).map((person, index) => ({ studentId: person.studentId, term: termId, academicYear: "2026/2027", season: "Winter", studentType: person.role,
    studyGroup: index < 3 ? index === 0 ? 1 : 2 : null, status: index < 3 ? "processed" : "readyForStudentReview", version: 1,
    totalCreditHours: 6, validationStatus: { isValid: true, issues: [] }, assignedSlots: [meeting(index === 1 || index === 2 ? 1 : 0), meeting(index === 1 || index === 2 ? 5 : 4), meeting(index === 1 || index === 2 ? 8 : 7)] })));
  await ScheduleTemplate.insertMany([0, 1, 2].map(index => ({ term: termId, academicYear: "2026/2027", season: "Winter", faculty: "MET", major: "CS", semester: 7, studyGroup: index + 1, isPublished: true, slots: [meeting(index), meeting(index + 4), meeting(index + 7)] })));
  const actor = (index: number) => ({ userId: String(ids[index]), role: people[index].role, accountStatus: "active" as const, studentId: people[index].studentId, inAdvisingSystem: index === 5 });
  const repository = new ScheduleRequestRepository();
  const swaps = new ScheduleSwapService(repository, () => now);
  const changes = new SlotChangeService(repository, () => now);
  let losingRequest = "", losingStudent = "", normalPartnerIndex = 1;

  await t.test("weekly reader uses live catalogue/offerings, hides incomplete/reopened drafts and preserves staff read access", async () => {
    const { ScheduleService } = await import("@/services/schedule.service");
    const { ScheduleRepository } = await import("@/repositories/schedule.repository");
    const reader = new ScheduleService(new ScheduleRepository());
    const query = { studentId: people[3].studentId, term: String(termId) };
    try {
      for (const status of ["draft", "reopened"] as const) {
        await Schedule.updateOne({ studentId: people[3].studentId, term: termId }, { $set: { status } });
        await assert.rejects(reader.getWeeklySchedule(actor(3), query, now), /not available/);
        assert.equal((await reader.getWeeklySchedule(actor(5), query, now)).status, status);
        assert.equal((await reader.getWeeklySchedule(actor(7), query, now)).status, status);
      }
    } finally { await Schedule.updateOne({ studentId: people[3].studentId, term: termId }, { $set: { status: "readyForStudentReview" } }); }
    const result = await reader.getWeeklySchedule(actor(3), query, now);
    assert.equal(result.registeredCourses?.[0].assignedSlots.length, 3);
    assert.equal(result.totalRegisteredCreditHours, 6);
    assert.equal(result.eligibleSwapGroups, undefined);
  });

  await t.test("legacy capitalized meeting types support request comparison, submission and atomic approval without losing metadata", async () => {
    const schedules = await Schedule.collection.find({ term: termId }).toArray();
    const templates = await ScheduleTemplate.collection.find({ term: termId }).toArray();
    const originalOffering = (await CourseOffering.collection.findOne({ _id: offering._id }))!;
    const extraHoursRequestId = new mongoose.Types.ObjectId();
    const capitalize = (type: string) => type.charAt(0).toUpperCase() + type.slice(1);
    const capitalizeMeeting = <T extends { type: string }>(slot: T): T => ({ ...slot, type: capitalize(slot.type) });
    let changeId: string | undefined, swapId: string | undefined;
    try {
      // Raw writes model the existing legacy database; current Mongoose enums correctly reject these spellings on new records.
      for (const row of schedules) {
        const assignedSlots = row.assignedSlots.map(capitalizeMeeting);
        if (row.studentId === people[3].studentId) assignedSlots[0].extraHoursRequestId = extraHoursRequestId;
        await Schedule.collection.updateOne({ _id: row._id }, { $set: {
          assignedSlots,
          selectedCourses: [{ courseCode: "CSEN 901", inclusion: "eligible", extraMetadata: "retain-legacy-selection" }],
        } });
      }
      for (const row of templates) {
        await ScheduleTemplate.collection.updateOne({ _id: row._id }, { $set: { slots: row.slots.map(capitalizeMeeting) } });
      }
      await CourseOffering.collection.updateOne({ _id: offering._id }, { $set: { slots: originalOffering.slots.map(capitalizeMeeting) } });
      assert.deepEqual((await repository.schedule(people[3].studentId!, String(termId)))?.assignedSlots.map(slot => slot.type), ["lecture", "tutorial", "lab"]);
      assert.ok((await repository.templates(String(termId))).every(template => template.slots.every(slot => ["lecture", "tutorial", "lab"].includes(slot.type))));
      assert.ok((await repository.offerings(String(termId), ["CSEN 901"])).every(row => row.slots.every(slot => ["lecture", "tutorial", "lab"].includes(slot.type))));

      const swap = await swaps.submit(actor(0), { term: String(termId), desiredGroups: [2] });
      swapId = swap.id;
      const open = (await swaps.list(actor(1), { term: String(termId), view: "open", page: 1 })).items[0];
      assert.ok("slots" in open);
      assert.deepEqual(open.slots.map(slot => slot.type), ["lecture", "tutorial", "lab"]);
      await swaps.act(actor(0), swap.id, "withdraw");

      const request = await changes.submit(actor(3), { term: String(termId), courseCode: "CSEN 901", currentSlotId: "REQUEST-L1", preferenceNote: "Legacy comparison" });
      changeId = request.id;
      assert.equal((await SlotChangeRequest.findById(request.id).lean())?.componentType, "lecture");
      await SlotChangeRequest.collection.updateOne({ _id: new mongoose.Types.ObjectId(request.id) }, { $set: { componentType: "Lecture" } });
      assert.equal((await repository.slotChange(request.id))?.componentType, "lecture");
      assert.equal((await changes.list(actor(5), { page: 1 })).items.find(row => row.id === request.id)?.componentType, "lecture");
      const detail = await changes.detail(actor(5), request.id);
      assert.ok(detail.alternatives.some(slot => slot.slotId === "REQUEST-L4" && slot.remainingCapacity === 1));
      const before = (await CourseOffering.findById(offering._id).lean())!.slots;
      await changes.act(actor(5), request.id, { action: "approve", approvedSlotId: "REQUEST-L4", responseNote: "Legacy replacement approved" });
      const after = (await CourseOffering.findById(offering._id).lean())!.slots;
      assert.equal(after[0].assignedCount, before[0].assignedCount - 1);
      assert.equal(after[0].remainingCapacity, before[0].remainingCapacity + 1);
      assert.equal(after[3].assignedCount, before[3].assignedCount + 1);
      assert.equal(after[3].remainingCapacity, before[3].remainingCapacity - 1);
      const saved = (await repository.schedule(people[3].studentId!, String(termId)))!;
      assert.equal(saved.status, "readyForStudentReview");
      assert.equal(saved.assignedSlots[0].slotId, "REQUEST-L4");
      assert.equal(saved.assignedSlots[0].extraHoursRequestId, String(extraHoursRequestId));
      assert.deepEqual(saved.selectedCourses, [{ courseCode: "CSEN 901", inclusion: "eligible", extraMetadata: "retain-legacy-selection" }]);
      assert.equal((await repository.slotChange(request.id))?.status, "approved");
    } finally {
      if (changeId) await SlotChangeRequest.deleteOne({ _id: changeId });
      if (swapId) await ScheduleSwapRequest.deleteOne({ _id: swapId });
      for (const row of schedules) await Schedule.collection.replaceOne({ _id: row._id }, row);
      for (const row of templates) await ScheduleTemplate.collection.replaceOne({ _id: row._id }, row);
      await CourseOffering.collection.replaceOne({ _id: offering._id }, originalOffering);
    }
  });

  await t.test("selected courses missing all meetings fail closed before a request or seat change is persisted", async () => {
    const original = (await Schedule.collection.findOne({ studentId: people[3].studentId, term: termId }))!;
    const originalNormal = (await Schedule.collection.findOne({ studentId: people[0].studentId, term: termId }))!;
    const originalOffering = (await CourseOffering.collection.findOne({ _id: offering._id }))!;
    const counts = (await CourseOffering.findById(offering._id).lean())!.slots;
    const incompleteSelection = ["CSEN 901", { courseCode: "CSEN 902", inclusion: "mandatory" }];
    let changeId: string | undefined, swapId: string | undefined;
    try {
      const request = await changes.submit(actor(3), { term: String(termId), courseCode: "CSEN 901", currentSlotId: "REQUEST-L1", preferenceNote: "Before selection changes" });
      changeId = request.id;
      await Schedule.collection.updateOne({ _id: original._id }, { $set: { selectedCourses: incompleteSelection } });
      await assert.rejects(changes.act(actor(5), request.id, { action: "approve", approvedSlotId: "REQUEST-L4", responseNote: "" }), /selected course.*meeting/i);
      assert.equal((await repository.slotChange(request.id))?.status, "pending");
      assert.deepEqual((await CourseOffering.findById(offering._id).lean())!.slots, counts);
      await assert.rejects(changes.submit(actor(3), { term: String(termId), courseCode: "CSEN 901", currentSlotId: "REQUEST-T1", preferenceNote: "" }), /selected course.*meeting/i);
      assert.equal(await SlotChangeRequest.countDocuments({ studentId: people[3].studentId }), 1);

      await Schedule.collection.updateOne({ _id: originalNormal._id }, { $set: { selectedCourses: incompleteSelection } });
      await assert.rejects(swaps.submit(actor(0), { term: String(termId), desiredGroups: [2] }).then(record => { swapId = record.id; return record; }), /selected course.*meeting/i);
      assert.equal(await ScheduleSwapRequest.countDocuments({ requesterStudentId: people[0].studentId }), 0);
    } finally {
      if (changeId) await SlotChangeRequest.deleteOne({ _id: changeId });
      if (swapId) await ScheduleSwapRequest.deleteOne({ _id: swapId });
      await Schedule.collection.replaceOne({ _id: original._id }, original);
      await Schedule.collection.replaceOne({ _id: originalNormal._id }, originalNormal);
      await CourseOffering.collection.replaceOne({ _id: offering._id }, originalOffering);
    }
  });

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
    assert.deepEqual((await repository.schedule(people[0].studentId!, String(termId)))?.assignedSlots.map(slot => slot.slotId), ["REQUEST-L2", "REQUEST-T2", "REQUEST-B2"]);
    assert.deepEqual((await repository.schedule(people[winner].studentId!, String(termId)))?.assignedSlots.map(slot => slot.slotId), ["REQUEST-L1", "REQUEST-T1", "REQUEST-B1"]);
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
    await assert.rejects(processing.commitProcessSchedule({ studentId: losingStudent, termId: String(termId), totalCreditHours: 6 }), /pending slot-change/);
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
  await t.test("rejection retains all meetings/seats and exposes a readable response without an approved replacement", async () => {
    const input = { term: String(termId), courseCode: "CSEN 901", currentSlotId: "REQUEST-T1", preferenceNote: "Review the tutorial" };
    const record = await changes.submit(actor(3), input);
    const before = await repository.schedule(people[3].studentId!, String(termId));
    const counts = (await CourseOffering.findById(offering._id).lean())!.slots;
    await changes.act(actor(6), record.id, { action: "reject", responseNote: "Keep the assigned tutorial for this term." });
    const detail = await changes.detail(actor(3), record.id);
    assert.equal(detail.request.status, "rejected"); assert.equal(detail.request.approvedSlotId, null);
    assert.equal(detail.request.responseNote, "Keep the assigned tutorial for this term.");
    assert.equal(detail.requestedMeeting?.day, "Sunday");
    assert.deepEqual((await repository.schedule(people[3].studentId!, String(termId)))?.assignedSlots, before?.assignedSlots);
    assert.deepEqual((await CourseOffering.findById(offering._id).lean())!.slots, counts);
  });
  await t.test("submission-date filters use inclusive Cairo calendar boundaries at midnight", async () => {
    const input = { term: String(termId), courseCode: "CSEN 901", currentSlotId: "REQUEST-B1", preferenceNote: "Date boundary check" };
    const beforeMidnight = await new SlotChangeService(repository, () => new Date("2026-11-05T21:59:59Z")).submit(actor(3), input);
    const afterMidnight = await new SlotChangeService(repository, () => new Date("2026-11-05T22:00:00Z")).submit(actor(4), input);
    const firstDay = (await changes.list(actor(6), { page: 1, startDate: "2026-11-05", endDate: "2026-11-05" })).items;
    const nextDay = (await changes.list(actor(6), { page: 1, startDate: "2026-11-06", endDate: "2026-11-06" })).items;
    assert.ok(firstDay.some(row => row.id === beforeMidnight.id)); assert.ok(!firstDay.some(row => row.id === afterMidnight.id));
    assert.ok(nextDay.some(row => row.id === afterMidnight.id)); assert.ok(!nextDay.some(row => row.id === beforeMidnight.id));
    await changes.act(actor(3), beforeMidnight.id, { action: "withdraw" });
    await changes.act(actor(4), afterMidnight.id, { action: "withdraw" });
  });

  await t.test("119: submission and withdrawal notify the current assigned Advisor, once, including after reassignment", async () => {
    const { Notification } = await import("@/models/Notification");
    const { advisorRepository } = await import("@/repositories/advisor.repository");
    const { notificationRepository } = await import("@/repositories/notification.repository");
    const { NotificationService } = await import("@/services/notification.service");
    const secondId = new mongoose.Types.ObjectId();
    await User.create({ ...people[5], _id: secondId, email: "requests.second.advisor@guc.edu.eg", fullName: "Second notification advisor" });
    const coordinatorActor = { _id: String(ids[6]), fullName: people[6].fullName, email: people[6].email, role: "coordinator" as const };
    const input = { term: String(termId), courseCode: "CSEN 901", currentSlotId: "REQUEST-B1", preferenceNote: "Advisor notification test" };
    const record = await changes.submit(actor(3), input);
    const filter = { recipientId: advisorId, eventKey: "advisor-slot-change:" + record.id + ":submitted" };
    assert.equal(await Notification.countDocuments(filter), 1);
    const original = (await Notification.findOne(filter).lean())!;
    const feed = new NotificationService(notificationRepository);
    await feed.markOwnRead({ userId: String(advisorId), role: "advisor", accountStatus: "active" }, String(original._id));
    await assert.rejects(changes.submit(actor(3), input), /pending request/);
    assert.equal(await Notification.countDocuments(filter), 1);
    assert.equal((await Notification.findOne(filter).lean())?.isRead, true);
    await advisorRepository.assignAdvisor(people[3].studentId!, String(secondId), coordinatorActor);
    assert.equal(await Notification.countDocuments({ recipientId: secondId, title: "New student assignment" }), 1);
    await assert.rejects(advisorRepository.assignAdvisor(people[3].studentId!, String(secondId), coordinatorActor), /already assigned/);
    assert.equal(await Notification.countDocuments({ recipientId: secondId, title: "New student assignment" }), 1);
    await changes.act(actor(3), record.id, { action: "withdraw" });
    await assert.rejects(changes.act(actor(3), record.id, { action: "withdraw" }), /pending request/);
    const withdrawn = { eventKey: "advisor-slot-change:" + record.id + ":withdrawn" };
    assert.equal(await Notification.countDocuments({ ...withdrawn, recipientId: secondId }), 1);
    assert.equal(await Notification.countDocuments({ ...withdrawn, recipientId: advisorId }), 0);
    const otherFeed = await feed.listOwn({ userId: String(ids[6]), role: "coordinator", accountStatus: "active" }, { limit: 50, status: "all" });
    assert.ok(!otherFeed.items.some(item => item.message.includes(record.id)));
    const oldAdvisorFeed = await feed.listOwn({ userId: String(advisorId), role: "advisor", accountStatus: "active" }, { limit: 50, status: "all" });
    assert.ok(oldAdvisorFeed.items.some(item => item.id === String(original._id) && item.isRead));
    await advisorRepository.assignAdvisor(people[3].studentId!, String(advisorId), coordinatorActor);
    await User.deleteOne({ _id: secondId });
  });
  await t.test("119: publication failure rolls back both submission and withdrawal", async () => {
    const { notificationRepository } = await import("@/repositories/notification.repository");
    const { Notification } = await import("@/models/Notification");
    const input = { term: String(termId), courseCode: "CSEN 901", currentSlotId: "REQUEST-B1", preferenceNote: "Rollback test" };
    const before = await repository.schedule(people[3].studentId!, String(termId));
    const count = await SlotChangeRequest.countDocuments();
    const publish = notificationRepository.publishOnce.bind(notificationRepository);
    notificationRepository.publishOnce = async () => { throw new Error("Injected Advisor publication failure"); };
    try { await assert.rejects(changes.submit(actor(3), input), /Injected Advisor/); }
    finally { notificationRepository.publishOnce = publish; }
    assert.equal(await SlotChangeRequest.countDocuments(), count);
    assert.deepEqual(await repository.schedule(people[3].studentId!, String(termId)), before);
    const record = await changes.submit(actor(3), input);
    notificationRepository.publishOnce = async () => { throw new Error("Injected Advisor publication failure"); };
    try { await assert.rejects(changes.act(actor(3), record.id, { action: "withdraw" }), /Injected Advisor/); }
    finally { notificationRepository.publishOnce = publish; }
    assert.equal((await repository.slotChange(record.id))?.status, "pending");
    assert.equal(await Notification.countDocuments({ eventKey: "advisor-slot-change:" + record.id + ":withdrawn" }), 0);
    await changes.act(actor(3), record.id, { action: "withdraw" });
  });
  await t.test("119: missing, inactive, removed and wrong-role Advisors do not receive slot notices", async () => {
    const { Notification } = await import("@/models/Notification");
    for (const mode of ["unassigned", "inactive", "removed", "wrong-role"] as const) {
      await User.updateOne({ _id: ids[3] }, { $set: { assignedAdvisorId: mode === "unassigned" ? null : mode === "wrong-role" ? ids[6] : advisorId } });
      await User.updateOne({ _id: advisorId }, { $set: { accountStatus: mode === "inactive" ? "inactive" : "active", inAdvisingSystem: mode !== "removed" } });
      const record = await changes.submit(actor(3), { term: String(termId), courseCode: "CSEN 901", currentSlotId: "REQUEST-B1", preferenceNote: "Recipient exclusion" });
      await changes.act(actor(3), record.id, { action: "withdraw" });
      assert.equal(await Notification.countDocuments({ eventKey: { $in: ["advisor-slot-change:" + record.id + ":submitted", "advisor-slot-change:" + record.id + ":withdrawn"] } }), 0);
    }
    await User.updateOne({ _id: ids[3] }, { $set: { assignedAdvisorId: advisorId } });
    await User.updateOne({ _id: advisorId }, { $set: { accountStatus: "active", inAdvisingSystem: true } });
  });

  if (process.env.SCHEDULE_REQUEST_BROWSER === "1") {
    if (process.env.UI_UPGRADE_QA === "1") {
      // Populate academic screens only inside this owned, disposable database.
      await Course.insertMany(["CSEN 701", "CSEN 801"].map((code, index) => ({
        code, title: index === 0 ? "Academic QA Foundations" : "Academic QA Elective",
        lectureHours: 2, tutorialHours: 2, labHours: 0, totalHours: 4, creditHours: 4,
        courseType: "core", faculty: "MET", placements: [{ major: "CS", semester: index + 5 }], offeringSeasons: ["Winter"],
      })));
      await User.updateMany({ role: "advisingStudent" }, { $set: {
        gpa: 1.7,
        academicRecord: { completedHours: 4, completed: [{ code: "CSEN 701", grade: "A", academicYear: "2025/2026", season: "Winter" }],
          current: ["CSEN 901"], remaining: ["CSEN 801"], failed: [], unattended: [] },
      } });
    }
    const { verifyScheduleRequestBrowser } = await import("./support/scheduleRequestBrowser");
    await t.test("production browser role flows and responsive layouts", async () => {
      await verifyScheduleRequestBrowser({ people, password, term: String(termId), losingStudent, losingRequest, normalPartnerIndex,
        setDeadlines: async (closed: boolean) => { await Term.updateOne({ _id: termId }, { $set: { swapDeadline: closed ? "2026-01-01" : "2026-12-01", advisingDeadline: closed ? "2026-01-01" : "2026-12-01" } }); } });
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
      new ScheduleSlotAssignmentRepository().commitProcessSchedule({ studentId: losingStudent, termId: String(termId), totalCreditHours: 6 }),
    ]);
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    const saved = (await repository.schedule(losingStudent, String(termId)))!;
    const pending = (await changes.list(actor(index), { page: 1, status: "pending" })).items;
    assert.ok(saved.status === "processed" ? pending.length === 0 : saved.status === "readyForStudentReview" && pending.length === 1);
  });
});
