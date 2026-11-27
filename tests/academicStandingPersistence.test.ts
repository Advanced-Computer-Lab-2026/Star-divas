/**
 * Opt-in requirement 118 persistence check against a disposable local replica set:
 *   ACADEMIC_STANDING_TEST_URI="mongodb://127.0.0.1:27091/standing118?replicaSet=rs118" \
 *     node --import ./tests/support/serverOnly.mjs --import tsx --test tests/academicStandingPersistence.test.ts
 * It refuses any non-local host so it can never write to shared data.
 */
import assert from "node:assert/strict";
import test from "node:test";

const uri = process.env.ACADEMIC_STANDING_TEST_URI;
const local = !!uri && /^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(uri);

test("probation warning persists once, with notice, email status and current standing", { skip: !local && "set ACADEMIC_STANDING_TEST_URI to a local replica set" }, async () => {
  process.env.MONGODB_URI = uri;
  const mongoose = (await import("mongoose")).default;
  const { connectToDatabase } = await import("@/lib/db");
  const { User } = await import("@/models/User");
  const { Term } = await import("@/models/Term");
  const { Notification } = await import("@/models/Notification");
  const { AcademicStandingRecord } = await import("@/models/AcademicStandingRecord");
  const { academicStandingRepository } = await import("@/repositories/academicStanding.repository");
  const { AcademicStandingService } = await import("@/services/academicStanding.service");

  await connectToDatabase();
  await mongoose.connection.dropDatabase();
  try {
    const day = (value: string) => new Date(`${value}T00:00:00Z`);
    const term = (academicYear: string, season: "Winter" | "Spring" | "Summer", year: number) => Term.create({
      academicYear, season, termStart: day(`${year}-01-01`), termEnd: day(`${year}-03-01`), teachingStart: day(`${year}-01-02`),
      teachingEnd: day(`${year}-02-28`), advisingDeadline: day(`${year}-01-01`), swapDeadline: day(`${year}-01-01`),
    });
    const winter = await term("2025/2026", "Winter", 2030);
    const spring = await term("2025/2026", "Spring", 2031);
    const summer = await term("2025/2026", "Summer", 2032);
    const advisor = await User.create({ fullName: "Ali Advisor", email: "ali.t@guc.edu.eg", passwordHash: "x", role: "advisor", accountStatus: "active", inAdvisingSystem: true });
    const student = await User.create({ fullName: "Test Student", email: "t.student@student.guc.edu.eg", passwordHash: "x", role: "advisingStudent", accountStatus: "active", studentId: "64-99118", academicStanding: "good", assignedAdvisorId: advisor._id });
    const coordinator = await User.create({ fullName: "Coord T", email: "coord.t@guc.edu.eg", passwordHash: "x", role: "coordinator", accountStatus: "active" });
    const actor = { userId: String(coordinator._id), fullName: coordinator.fullName, role: "coordinator" as const, accountStatus: "active" as const };
    const sent: { to: string; text: string }[] = [];
    const service = new AcademicStandingService(academicStandingRepository, {
      configured: () => true, send: async (input) => { sent.push(input); return "local-message"; },
    });

    await assert.rejects(service.record(actor, "64-99118", { termId: String(summer._id), standing: "probation" }), /Summer terms are not semesters/);
    await service.record(actor, "64-99118", { termId: String(winter._id), standing: "probation" });
    assert.equal(sent.length, 0);
    assert.equal((await User.findById(student._id).lean())!.academicStanding, "probation");

    const view = await service.record(actor, "64-99118", { termId: String(spring._id), standing: "probation" });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, student.email);
    assert.match(sent[0].text, /ali\.t@guc\.edu\.eg/);
    assert.equal(view.records[0].termLabel, "Spring 2025/2026");
    assert.equal(view.records[0].warning?.emailStatus, "sent");
    assert.equal(view.records[0].warning?.previousTermLabel, "Winter 2025/2026");
    const notices = await Notification.find({ recipientId: student._id }).lean();
    assert.equal(notices.length, 1);
    assert.equal(notices[0].category, "academic");
    assert.match(notices[0].message, /termination/);

    // Repeated and concurrent re-saves never duplicate the warning.
    await Promise.all([1, 2, 3].map(() => service.record(actor, "64-99118", { termId: String(spring._id), standing: "probation" })));
    assert.equal(sent.length, 1);
    assert.equal(await Notification.countDocuments({ recipientId: student._id }), 1);
    assert.equal(await AcademicStandingRecord.countDocuments({ studentId: "64-99118" }), 2);

    // Correcting the older semester keeps the latest standing and the warning history.
    await service.record(actor, "64-99118", { termId: String(winter._id), standing: "good" });
    assert.equal((await User.findById(student._id).lean())!.academicStanding, "probation");
    assert.equal((await AcademicStandingRecord.findOne({ term: spring._id }).lean())!.probationWarning?.emailStatus, "sent");
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
