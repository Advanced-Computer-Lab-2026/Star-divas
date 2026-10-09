import assert from "node:assert/strict";
import test from "node:test";

const uri = process.env.PROFILE_TEST_MONGODB_URI;
test("advising actions deliver notifications atomically on a local replica set", { skip: !uri }, async t => {
  const target = new URL(uri!);
  assert.equal(target.protocol, "mongodb:");
  assert.ok(["127.0.0.1", "localhost"].includes(target.hostname));
  assert.match(target.pathname, /^\/acl_profile_integration_[a-z0-9_-]+$/);
  assert.equal(target.username, "");
  process.env.MONGODB_URI = uri!;
  const { default: mongoose } = await import("mongoose");
  const { connectToDatabase } = await import("@/lib/db");
  const { User } = await import("@/models/User");
  const { AdvisorEmail } = await import("@/models/AdvisorEmail");
  const { Notification } = await import("@/models/Notification");
  const { advisorRepository } = await import("@/repositories/advisor.repository");
  const { notificationRepository } = await import("@/repositories/notification.repository");
  const { NotificationService } = await import("@/services/notification.service");
  const connection = await connectToDatabase();
  t.after(() => mongoose.disconnect());
  assert.ok((await connection.connection.db!.admin().command({ hello: 1 })).setName, "Use a disposable replica set for transaction tests");
  const ids = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId());
  const [coordinatorId, firstId, secondId, studentId] = ids;
  const studentNumber = "98-90201";
  assert.equal(await User.countDocuments({ studentId: studentNumber }), 0);
  assert.equal(await connection.connection.collection("schedule_activity").countDocuments({ studentId: studentNumber }), 0);
  await Promise.all([User.init(), AdvisorEmail.init(), notificationRepository.preparePublication()]);
  const actor = { _id: String(coordinatorId), fullName: "Fixture Coordinator", email: "fixture.coordinator@guc.edu.eg", role: "coordinator" as const };
  const read = new NotificationService(notificationRepository);
  const viewer = (index: number) => ({ userId: String(ids[index]), role: index === 3 ? "advisingStudent" as const : "advisor" as const, accountStatus: "active" as const });
  const feed = (index: number) => read.listOwn(viewer(index), { limit: 50, status: "all" });
  try {
    await User.insertMany(ids.map((id, index) => ({
      _id: id, fullName: "Transaction Fixture " + index,
      email: `notification.fixture.${id}@${index === 3 ? "student." : ""}guc.edu.eg`,
      passwordHash: "not-a-login-password", accountStatus: "active",
      role: index === 0 ? "coordinator" : index === 3 ? "advisingStudent" : "advisor",
      inAdvisingSystem: index === 2, ...(index === 3 ? { studentId: studentNumber } : {}),
    })));
    const first = await User.findById(firstId).lean().orFail();
    await t.test("membership creates the existing outbox event and a visible owned feed entry", async () => {
      await advisorRepository.setMembership(first.email, true, actor);
      assert.equal((await User.findById(firstId).lean())?.inAdvisingSystem, true);
      assert.equal(await AdvisorEmail.countDocuments({ advisorId: firstId }), 1);
      const page = await feed(1);
      assert.equal(page.items.length, 1);
      assert.match(page.items[0].title, /Added/);
      assert.equal((await feed(2)).items.length, 0);
      await advisorRepository.setMembership(first.email, false, actor);
      assert.match((await feed(1)).items[0].title, /Removed/);
      await advisorRepository.setMembership(first.email, true, actor);
      assert.equal((await feed(1)).items.length, 3);
    });
    await t.test("assignment and reassignment reach the student and affected advisors exactly once", async () => {
      await advisorRepository.assignAdvisor(studentNumber, String(firstId), actor);
      assert.equal((await feed(3)).items.length, 1);
      assert.equal((await feed(1)).items.length, 4);
      await advisorRepository.assignAdvisor(studentNumber, String(secondId), actor);
      assert.equal((await feed(3)).items.length, 2);
      assert.equal((await feed(1)).items.length, 5);
      assert.match((await feed(1)).items[0].title, /reassigned/i);
      assert.equal((await feed(2)).items.length, 1);
      await assert.rejects(advisorRepository.assignAdvisor(studentNumber, String(secondId), actor));
      assert.equal((await feed(2)).items.length, 1);
      assert.equal(await connection.connection.collection("schedule_activity").countDocuments({ studentId: studentNumber, action: "assignAdvisor" }), 2);
    });
    await t.test("a publication failure rolls back membership and assignment with their history", async () => {
      const publish = notificationRepository.publishOnce;
      const beforeUser = await User.findById(studentId).lean();
      const beforeMembership = await AdvisorEmail.countDocuments({ advisorId: firstId });
      const beforeFeed = await Notification.countDocuments({ recipientId: { $in: ids } });
      notificationRepository.publishOnce = async () => { throw new Error("Simulated notification storage failure"); };
      try {
        await assert.rejects(advisorRepository.setMembership(first.email, false, actor), /Simulated/);
        assert.equal((await User.findById(firstId).lean())?.inAdvisingSystem, true);
        assert.equal(await AdvisorEmail.countDocuments({ advisorId: firstId }), beforeMembership);
        let writes = 0;
        notificationRepository.publishOnce = async (...args) => {
          if (++writes === 2) throw new Error("Simulated notification storage failure");
          return publish.apply(notificationRepository, args);
        };
        await assert.rejects(advisorRepository.assignAdvisor(studentNumber, String(firstId), actor), /Simulated/);
        assert.equal(writes, 2, "Exercise rollback after the first notification was inserted");
        assert.deepEqual(await User.findById(studentId).lean(), beforeUser);
        assert.equal(await Notification.countDocuments({ recipientId: { $in: ids } }), beforeFeed);
        assert.equal(await connection.connection.collection("schedule_activity").countDocuments({ studentId: studentNumber, action: "assignAdvisor" }), 2);
      } finally { notificationRepository.publishOnce = publish; }
    });
  } finally {
    await Notification.deleteMany({ recipientId: { $in: ids } });
    await AdvisorEmail.deleteMany({ advisorId: { $in: ids } });
    await connection.connection.collection("schedule_activity").deleteMany({ studentId: studentNumber });
    await User.deleteMany({ _id: { $in: ids } });
  }
});
