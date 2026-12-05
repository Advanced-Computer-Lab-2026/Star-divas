import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { OfficeHoursAccessError, OfficeHoursConflict, OfficeHoursInputError, OfficeHoursNotFound } from "@/services/officeHours.errors";
import { OfficeHoursService } from "@/services/officeHours.service";
import type { OfficeHoursWriter } from "@/types/officeHours.types";

// OFFICE_HOURS_TEST_URI=mongodb://127.0.0.1:27017/?replicaSet=rs0 \
//   node --import ./tests/support/serverOnly.mjs --import tsx --test tests/officeHoursPersistence.test.ts
function localTestDatabase(): string | null {
  const uri = process.env.OFFICE_HOURS_TEST_URI;
  if (!uri) return null;
  const parsed = new URL(uri);
  assert.equal(parsed.protocol, "mongodb:");
  assert.ok(parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost", "Use a disposable local replica set only.");
  assert.equal(parsed.username, "");
  assert.equal(parsed.password, "");
  // Never reuse or drop the database originally named by the caller.
  parsed.pathname = `/office_hours_test_${randomUUID().replaceAll("-", "")}`;
  assert.equal(parsed.searchParams.has("authSource"), false);
  parsed.searchParams.set("directConnection", "true");
  return parsed.href;
}

const uri = localTestDatabase();
const at = (day: string) => new Date(`${day}T00:00:00.000Z`);

function signal() {
  let release!: () => void;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  return { ready, release };
}

test("office hours persist with atomic slot ownership, versioning and notification rollback", {
  skip: !uri && "set OFFICE_HOURS_TEST_URI to a local replica set",
}, async (t) => {
  assert.ok(uri);
  process.env.MONGODB_URI = uri;
  const { connectToDatabase } = await import("@/lib/db");
  const { AdvisorAvailability } = await import("@/models/AdvisorAvailability");
  const { AdvisingAppointment } = await import("@/models/AdvisingAppointment");
  const { Notification } = await import("@/models/Notification");
  const { Term } = await import("@/models/Term");
  const { User } = await import("@/models/User");
  const { UserProfile } = await import("@/models/UserProfile");
  const { OfficeHoursRepository } = await import("@/repositories/officeHours.repository");
  const { notificationRepository } = await import("@/repositories/notification.repository");
  const mongoose = await connectToDatabase();

  try {
    let now = at("2026-11-25");
    const service = new OfficeHoursService(new OfficeHoursRepository(), () => now);
    const [winter, spring] = await Term.create(([
      { academicYear: "2026/2027", season: "Winter", termStart: at("2026-11-01"), termEnd: at("2027-01-21") },
      { academicYear: "2026/2027", season: "Spring", termStart: at("2027-02-01"), termEnd: at("2027-05-21") },
    ] as const).map((term) => ({
      ...term, teachingStart: term.termStart, teachingEnd: term.termEnd,
      advisingDeadline: term.termStart, swapDeadline: term.termEnd,
    })));
    const advisor = async (label: string) => {
      const user = await User.create({
        fullName: `Advisor ${label}`, email: `${label}@guc.edu.eg`,
        passwordHash: "fixture", role: "advisor", accountStatus: "active", inAdvisingSystem: true,
      });
      return { id: String(user._id), role: "advisor" as const };
    };
    const student = async (suffix: string, assignedAdvisorId: string) => {
      const user = await User.create({
        fullName: `Student ${suffix}`, email: `test${suffix}@student.guc.edu.eg`, studentId: `64-${suffix}`,
        passwordHash: "fixture", role: "advisingStudent", accountStatus: "active", assignedAdvisorId,
      });
      return { id: String(user._id), role: "advisingStudent" as const };
    };
    const advisorA = await advisor("officehours-a");
    const advisorB = await advisor("officehours-b");
    const studentA = await student("99181", advisorA.id);
    const studentB = await student("99182", advisorA.id);
    await UserProfile.create({ userId: advisorA.id, roomNumber: "C7.203" });
    const winterId = String(winter._id);
    const springId = String(spring._id);
    const publish = (teacher: typeof advisorA, date: string, time: string, termId = winterId, repeatUntil?: string) =>
      service.publish(teacher, { date, time, termId, repeatUntil });
    const openAt = async (actor: typeof advisorA | typeof studentA, day: string, time: string) => {
      const utcHour = Number(time.slice(0, 2)) - 2;
      const starts = `${day}T${String(utcHour).padStart(2, "0")}:${time.slice(3)}`;
      const slot = (await service.availability(actor)).slots.find((row) => row.startAt.startsWith(starts));
      assert.ok(slot, `Missing visible slot for ${day} ${time}`);
      return slot;
    };

    await t.test("weekly publishing is bounded and duplicate conflicts abort the whole series", async () => {
      assert.deepEqual(await publish(advisorA, "2026-12-03", "09:30", winterId, "2026-12-24"), { count: 4 });
      await assert.rejects(publish(advisorA, "2026-11-26", "09:30", winterId, "2026-12-03"), OfficeHoursConflict);
      assert.equal(await AdvisorAvailability.countDocuments({ advisorId: advisorA.id }), 4);
      await assert.rejects(publish(advisorA, "2026-12-03", "10:00", winterId, "2027-01-22"), OfficeHoursInputError);
      await assert.rejects(publish(advisorA, "2026-11-24", "10:00"), OfficeHoursInputError);
      await publish(advisorA, "2027-02-04", "10:00", springId);
      const winterOnly = await service.availability(studentA, winterId);
      assert.deepEqual(winterOnly.advisor, { name: "Advisor officehours-a", room: "C7.203" });
      assert.equal(winterOnly.slots.length, 4);
      assert.equal((await service.availability(studentA)).slots.length, 5);
      assert.deepEqual(winterOnly.slots[0], {
        id: winterOnly.slots[0].id, termId: winterId, startAt: "2026-12-03T07:30:00.000Z",
        endAt: "2026-12-03T08:00:00.000Z", status: "open",
      });
      await assert.rejects(service.withdraw(advisorB, winterOnly.slots[0].id), OfficeHoursNotFound);
      await service.withdraw(advisorA, winterOnly.slots[0].id);
      assert.equal((await service.availability(studentA, winterId)).slots.length, 3);
      await publish(advisorA, "2026-12-03", "09:30");
      assert.equal((await openAt(studentA, "2026-12-03", "09:30")).id, winterOnly.slots[0].id);
    });

    await t.test("two students competing for the same slot get one claim and one notice", async () => {
      const available = await openAt(studentA, "2026-12-03", "09:30");
      const attempts = await Promise.allSettled([service.book(studentA, available.id), service.book(studentB, available.id)]);
      assert.equal(attempts.filter(({ status }) => status === "fulfilled").length, 1);
      const rejected = attempts.find((attempt) => attempt.status === "rejected");
      assert.ok(rejected && rejected.reason instanceof OfficeHoursConflict);
      const rows = await AdvisingAppointment.find({ slotId: available.id }).lean();
      assert.equal(rows.length, 1);
      assert.equal(rows[0].version, 1);
      assert.equal(String((await AdvisorAvailability.findById(available.id).lean())?.appointmentId), String(rows[0]._id));
      assert.equal(await Notification.countDocuments({ eventKey: `office-hours:${rows[0]._id}:booked:1` }), 1);
      assert.equal((await service.availability(studentA)).slots.some((row) => row.id === available.id), false);
      assert.equal((await openAt(advisorA, "2026-12-03", "09:30")).status, "booked");
      await assert.rejects(service.withdraw(advisorA, available.id), OfficeHoursConflict);
      assert.equal((await service.appointments(advisorA)).appointments[0].canCancel, false);
      const owner = String(rows[0].studentId) === studentA.id ? studentA : studentB;
      const other = owner === studentA ? studentB : studentA;
      assert.deepEqual((await service.appointments(other)).appointments, []);
      await assert.rejects(service.update(other, { appointmentId: String(rows[0]._id), version: 1, action: "cancel" }), OfficeHoursNotFound);
    });

    await t.test("current assignment gates new bookings; old history and same-term replacements stay usable", async () => {
      const old = await openAt(studentA, "2026-12-10", "09:30");
      const { appointmentId } = await service.book(studentA, old.id);
      await publish(advisorB, "2026-12-10", "09:30");
      await publish(advisorB, "2026-12-10", "10:00");
      await publish(advisorB, "2027-02-05", "10:00", springId);
      await User.updateOne({ _id: studentA.id }, { $set: { assignedAdvisorId: advisorB.id } });
      const overlap = await openAt(studentA, "2026-12-10", "09:30");
      const replacement = await openAt(studentA, "2026-12-10", "10:00");
      const crossTerm = await openAt(studentA, "2027-02-05", "10:00");
      const oldAdvisorSlot = await openAt(advisorA, "2026-12-17", "09:30");
      await assert.rejects(service.book(studentA, oldAdvisorSlot.id), OfficeHoursNotFound);
      await assert.rejects(service.book(studentA, overlap.id), /already have an appointment at that time/);
      assert.equal((await AdvisorAvailability.findById(overlap.id).lean())?.status, "open");
      const move = (slotId: string, version = 1) =>
        service.update(studentA, { appointmentId, version, action: "reschedule", slotId });
      await assert.rejects(move(crossTerm.id), OfficeHoursConflict);
      assert.equal((await AdvisorAvailability.findById(old.id).lean())?.status, "booked");
      assert.ok((await service.appointments(studentA)).appointments.find((row) => row.id === appointmentId)?.canCancel);
      assert.deepEqual(await move(replacement.id), { appointmentId, version: 2 });
      await assert.rejects(move(overlap.id), OfficeHoursConflict);
      assert.equal((await AdvisorAvailability.findById(old.id).lean())?.status, "open");
      assert.equal((await AdvisingAppointment.findById(appointmentId).lean())?.slotId.toString(), replacement.id);
      assert.equal(await Notification.countDocuments({ eventKey: `office-hours:${appointmentId}:moved:2`, recipientId: advisorA.id }), 1);
      assert.equal(await Notification.countDocuments({ eventKey: `office-hours:${appointmentId}:rescheduled:2`, recipientId: advisorB.id }), 1);

      // Reassign again, and remove the old advisor. No live old assignment is
      // needed to cancel; the notice has no link to the removed workspace.
      await User.updateOne({ _id: studentA.id }, { $set: { assignedAdvisorId: null } });
      await User.updateOne({ _id: advisorB.id }, { $set: { inAdvisingSystem: false } });
      await assert.rejects(service.appointments(advisorB), OfficeHoursAccessError);
      const retained = (await service.appointments(studentA)).appointments.find((row) => row.id === appointmentId);
      assert.ok(retained?.canCancel && !retained.canReschedule);
      await service.update(studentA, { appointmentId, version: 2, action: "cancel" });
      assert.equal((await AdvisingAppointment.findById(appointmentId).lean())?.status, "cancelled");
      assert.equal((await AdvisorAvailability.findById(replacement.id).lean())?.status, "open");
      const notice = await Notification.findOne({ eventKey: `office-hours:${appointmentId}:cancelled:3` }).lean();
      assert.equal(notice?.actionUrl, null);
      await User.updateOne({ _id: studentA.id }, { $set: { assignedAdvisorId: advisorA.id } });
    });

    await t.test("concurrent stale transitions and a failed notification cannot leave partial writes", async () => {
      const original = await openAt(studentA, "2026-12-17", "09:30");
      const replacement = await openAt(studentA, "2026-12-24", "09:30");
      const { appointmentId } = await service.book(studentA, original.id);
      const forcedFailure = new OfficeHoursService(new OfficeHoursRepository({
        preparePublication: () => notificationRepository.preparePublication(),
        async publishOnce(...args) {
          await notificationRepository.publishOnce(...args);
          throw new Error("forced publication rollback");
        },
      }), () => now);
      const update = { appointmentId, version: 1, action: "reschedule" as const, slotId: replacement.id };
      await assert.rejects(forcedFailure.update(studentA, update), /forced publication rollback/);
      assert.equal((await AdvisingAppointment.findById(appointmentId).lean())?.version, 1);
      assert.equal((await AdvisorAvailability.findById(original.id).lean())?.status, "booked");
      assert.equal((await AdvisorAvailability.findById(replacement.id).lean())?.status, "open");
      assert.equal(await Notification.countDocuments({ eventKey: `office-hours:${appointmentId}:rescheduled:2` }), 0);

      const results = await Promise.allSettled([
        service.update(studentA, update), service.update(studentA, { appointmentId, version: 1, action: "cancel" }),
      ]);
      assert.equal(results.filter(({ status }) => status === "fulfilled").length, 1);
      assert.equal((await AdvisingAppointment.findById(appointmentId).lean())?.version, 2);
      assert.equal((await AdvisorAvailability.findById(original.id).lean())?.status, "open");
      assert.equal(await Notification.countDocuments({ eventKey: { $in: [
        `office-hours:${appointmentId}:rescheduled:2`, `office-hours:${appointmentId}:cancelled:2`,
      ] } }), 1);
      now = at("2026-12-25");
      assert.equal((await service.appointments(studentA)).appointments.find((row) => row.id === appointmentId)?.canCancel, false);
    });

    await t.test("an in-flight booking cannot commit against a concurrently changed assignment", async () => {
      await publish(advisorA, "2027-01-07", "09:30");
      const { id: slotId } = await openAt(studentB, "2027-01-07", "09:30");
      await User.updateOne({ _id: advisorB.id }, { $set: { inAdvisingSystem: true } });
      const repo = new OfficeHoursRepository();
      const reachedLock = signal();
      const resume = signal();
      const raceService = new OfficeHoursService({
        read: (run) => repo.read(run),
        transact: <T>(run: (writer: OfficeHoursWriter) => Promise<T>) => repo.transact((store) => run({
          ...store,
          async lockAccount(account) {
            if (account.id === studentB.id) {
              reachedLock.release();
              await resume.ready;
            }
            return store.lockAccount(account);
          },
        })),
      }, () => now);
      const pending = assert.rejects(raceService.book(studentB, slotId), OfficeHoursNotFound);
      await Promise.race([reachedLock.ready, pending]);
      try {
        await User.updateOne({ _id: studentB.id }, { $set: { assignedAdvisorId: advisorB.id } });
      } finally {
        resume.release();
      }
      await pending;
      assert.equal((await AdvisorAvailability.findById(slotId).lean())?.status, "open");
      assert.equal(await AdvisingAppointment.countDocuments({ slotId }), 0);
    });
  } finally {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
});
