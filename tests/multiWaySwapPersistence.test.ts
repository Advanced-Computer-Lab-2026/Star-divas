import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { requestFixture } from "./support/scheduleRequestStore";

const enabled = process.env.MULTI_WAY_SWAP_TEST_CONFIRM === "isolated-database";

test("three-way swaps: real MongoDB notifications, rollback, concurrent confirmations and exactly-once rotation", { skip: !enabled }, async t => {
  assert.ok(process.env.MONGODB_URI, "Load the root .env.local before running persistence tests.");
  const target = new URL(process.env.MONGODB_URI);
  const sourcePath = target.pathname;
  const databaseName = `acl_multi_swap_test_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  assert.match(databaseName, /^acl_multi_swap_test_[a-f\d]{16}$/);
  assert.notEqual(sourcePath, `/${databaseName}`);
  target.pathname = `/${databaseName}`;
  process.env.MONGODB_URI = target.toString();
  const { default: mongoose, Types } = await import("mongoose");
  const { connectToDatabase } = await import("../src/lib/db");
  const { User } = await import("../src/models/User");
  const { Term } = await import("../src/models/Term");
  const { Course } = await import("../src/models/Course");
  const { Schedule } = await import("../src/models/Schedule");
  const { CourseOffering } = await import("../src/models/CourseOffering");
  const { ScheduleTemplate } = await import("../src/models/ScheduleTemplate");
  const { MultiWaySwapProposal } = await import("../src/models/MultiWaySwapProposal");
  const { Notification } = await import("../src/models/Notification");
  const { ScheduleSwapRequest } = await import("../src/models/ScheduleSwapRequest");
  const { MultiWaySwapRepository } = await import("../src/repositories/multiWaySwap.repository");
  const { MultiWaySwapService } = await import("../src/services/multiWaySwap.service");
  const { ScheduleSwapService } = await import("../src/services/scheduleSwap.service");
  const connection = await connectToDatabase();
  const database = connection.connection.db!;
  assert.equal(database.databaseName, databaseName);
  let ownsDatabase = false;
  t.after(async () => {
    assert.equal(database.databaseName, databaseName);
    assert.match(database.databaseName, /^acl_multi_swap_test_[a-f\d]{16}$/);
    if (ownsDatabase) await database.dropDatabase();
    await mongoose.disconnect();
  });
  for (const collection of await database.listCollections().toArray()) {
    assert.equal(await database.collection(collection.name).countDocuments(), 0);
  }
  ownsDatabase = true;
  const hello = await database.admin().command({ hello: 1 });
  assert.ok(hello.setName || hello.msg === "isdbgrid", "A replica set or sharded cluster is required.");
  const fixture = requestFixture();
  const objectId = (id: string) => new Types.ObjectId(id);
  const termId = objectId(fixture.term.id);
  await Promise.all([User.init(), Term.init(), Course.init(), Schedule.init(), CourseOffering.init(), ScheduleTemplate.init()]);
  // Raw fixture inserts are confined to this freshly owned disposable database.
  await User.collection.insertMany(fixture.store.people.map(({ id, ...person }) => ({ ...person, _id: objectId(id) })));
  const { id: fixtureTermId, ...term } = fixture.term;
  await Term.collection.insertOne({ ...term, _id: objectId(fixtureTermId),
    swapDeadline: new Date(term.swapDeadline), advisingDeadline: new Date(term.advisingDeadline) });
  await Course.collection.insertOne({ _id: objectId(fixture.store.offered[0].courseId), code: "CSEN 901", title: "Cycle test", creditHours: 3 });
  await CourseOffering.collection.insertMany(fixture.store.offered.map(({ id, ...row }) => ({ ...row, _id: objectId(id), term: termId, courseId: objectId(row.courseId) })));
  await Schedule.collection.insertMany(fixture.store.schedules.map(({ id, ...row }) => ({ ...row, _id: objectId(id), term: termId })));
  await ScheduleTemplate.collection.insertMany(fixture.store.groups.map(({ id, ...row }) => ({ ...row, _id: objectId(id), term: termId })));
  const repository = new MultiWaySwapRepository();
  const service = new MultiWaySwapService(repository, () => fixture.now);
  const swaps = new ScheduleSwapService(repository, () => fixture.now,
    (store, id) => service.reconcile(store as import("../src/types/multiWaySwap.types").MultiWaySwapStore, id));
  for (let index = 0; index < 3; index++) {
    await swaps.submit(fixture.actor(index), { term: fixture.term.id, desiredGroups: [(index + 1) % 3 + 1] });
  }
  const proposal = (await repository.ownProposals(fixture.store.people[0].studentId!, undefined, 1))[0];
  assert.equal(await MultiWaySwapProposal.countDocuments(), 1);
  assert.equal(await Notification.countDocuments({ eventKey: `multi-way-swap:${proposal.id}:pending` }), 3);
  await service.match(fixture.actor(0), fixture.term.id);
  assert.equal(await MultiWaySwapProposal.countDocuments(), 1);
  await Promise.all([service.respond(fixture.actor(0), proposal.id, "confirm"), service.respond(fixture.actor(1), proposal.id, "confirm")]);
  assert.equal((await repository.proposal(proposal.id))!.confirmations.length, 2);
  const before = await Schedule.collection.find({}).sort({ studentId: 1 }).toArray();
  const requestsBefore = await ScheduleSwapRequest.collection.find({}).sort({ _id: 1 }).toArray();
  const noticesBefore = await Notification.countDocuments();
  class FailingRepository extends MultiWaySwapRepository {
    override async multiTransaction<T>(work: (store: import("../src/types/multiWaySwap.types").MultiWaySwapStore) => Promise<T>): Promise<T> {
      return super.multiTransaction(async store => {
        const save = store.saveSchedule.bind(store); let calls = 0;
        store.saveSchedule = async (...args) => { if (++calls === 3) throw new Error("Injected third schedule failure"); await save(...args); };
        return work(store);
      });
    }
  }
  await assert.rejects(new MultiWaySwapService(new FailingRepository(), () => fixture.now)
    .respond(fixture.actor(2), proposal.id, "confirm"), /Injected/);
  assert.deepEqual(await Schedule.collection.find({}).sort({ studentId: 1 }).toArray(), before);
  assert.deepEqual(await ScheduleSwapRequest.collection.find({}).sort({ _id: 1 }).toArray(), requestsBefore);
  assert.equal(await Notification.countDocuments(), noticesBefore);
  assert.equal((await repository.proposal(proposal.id))!.confirmations.length, 2);
  const results = await Promise.all([service.respond(fixture.actor(2), proposal.id, "confirm"), service.respond(fixture.actor(2), proposal.id, "confirm")]);
  assert.ok(results.every(result => result.status === "completed"));
  const after = await Schedule.collection.find({}).sort({ studentId: 1 }).toArray();
  assert.deepEqual(after.map(row => row.studyGroup), [2, 3, 1]);
  assert.deepEqual(after.map(row => row.version), [2, 2, 2]);
  assert.deepEqual(after.map(row => row.assignedSlots[0].slotId), ["L2", "L3", "L1"]);
  assert.equal(await Notification.countDocuments({ eventKey: `multi-way-swap:${proposal.id}:completed` }), 3);
  assert.equal(await ScheduleSwapRequest.countDocuments({ status: "completed" }), 3);
  const offering = await CourseOffering.collection.findOne({});
  assert.deepEqual(offering!.slots, fixture.store.offered[0].slots);
  const people = await User.collection.find({}).sort({ studentId: 1 }).toArray();
  assert.deepEqual(people.map(person => person.studyGroup), [2, 3, 1]);
});
