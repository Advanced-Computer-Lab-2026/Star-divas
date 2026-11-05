import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import {
  CourseOfferingService,
  OfferingNotFoundError,
  SlotValidationError,
  OfferingAuthenticationError,
  OfferingAuthorizationError,
} from "@/services/courseOffering.service";
import type { CourseOfferingRepository } from "@/repositories/courseOffering.repository";
import type { ICourseOfferingDocument } from "@/models/CourseOffering";
import type { ISlot } from "@/types/courseOffering.types";
import type { IUserDocument } from "@/models/User";

function makeSlot(overrides: Partial<ISlot> = {}): ISlot {
  return {
    slotId: overrides.slotId || "CSEN 701-LEC-G1",
    type: overrides.type || "lecture",
    groupNumber: overrides.groupNumber || 1,
    day: overrides.day || "Saturday",
    startTime: overrides.startTime || "08:30",
    endTime: overrides.endTime || "10:00",
    room: overrides.room || "C7.201",
    maxCapacity: overrides.maxCapacity ?? 30,
    assignedCount: overrides.assignedCount ?? 0,
    remainingCapacity: overrides.remainingCapacity ?? (overrides.maxCapacity ?? 30) - (overrides.assignedCount ?? 0),
  };
}

function makeOffering(overrides: Partial<{
  _id: Types.ObjectId;
  term: Types.ObjectId;
  courseCode: string;
  isPublished: boolean;
  slots: ISlot[];
}> = {}): ICourseOfferingDocument {
  const _id = overrides._id || new Types.ObjectId();
  const term = overrides.term || new Types.ObjectId();
  const courseCode = overrides.courseCode || "CSEN 701";
  const isPublished = overrides.isPublished ?? true;
  const slots = overrides.slots || [
    makeSlot({ slotId: "CSEN 701-LEC-G1", type: "lecture", groupNumber: 1, maxCapacity: 30, assignedCount: 10 }),
    makeSlot({ slotId: "CSEN 701-TUT-G1", type: "tutorial", groupNumber: 1, maxCapacity: 15, assignedCount: 15 }),
    makeSlot({ slotId: "CSEN 701-LAB-G1", type: "lab", groupNumber: 1, maxCapacity: 15, assignedCount: 5 }),
  ];

  return {
    _id,
    academicYear: "2026/2027",
    term,
    season: "Winter",
    courseId: new Types.ObjectId(),
    courseCode,
    isPublished,
    instructors: ["Dr. Slim Abdennadher"],
    eligibleCohorts: [{ major: "CS", semester: 7 }],
    slots,
  } as unknown as ICourseOfferingDocument;
}

const adminUser = { role: "administrator", accountStatus: "active" } as IUserDocument;
const coordUser = { role: "coordinator", accountStatus: "active" } as IUserDocument;
const advisorUser = { role: "advisor", accountStatus: "active" } as IUserDocument;
const normalStudent = { role: "normalStudent", accountStatus: "active" } as IUserDocument;
const advisingStudent = { role: "advisingStudent", accountStatus: "active" } as IUserDocument;
const inactiveStaff = { role: "coordinator", accountStatus: "inactive" } as IUserDocument;

test("Requirement 75: rejects unauthenticated or inactive actors", async () => {
  const service = new CourseOfferingService({} as unknown as CourseOfferingRepository);
  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({ offeringId: new Types.ObjectId().toString() }, null),
    OfferingAuthenticationError
  );
  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({ offeringId: new Types.ObjectId().toString() }, inactiveStaff),
    OfferingAuthenticationError
  );
});

test("Requirement 75: rejects student roles with OfferingAuthorizationError", async () => {
  const service = new CourseOfferingService({} as unknown as CourseOfferingRepository);
  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({ offeringId: new Types.ObjectId().toString() }, normalStudent),
    OfferingAuthorizationError
  );
  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({ offeringId: new Types.ObjectId().toString() }, advisingStudent),
    OfferingAuthorizationError
  );
});

test("Requirement 75: requires either offeringId or both termId and courseCode", async () => {
  const service = new CourseOfferingService({} as unknown as CourseOfferingRepository);
  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({}, adminUser),
    SlotValidationError
  );
  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({ termId: new Types.ObjectId().toString() }, adminUser),
    SlotValidationError
  );
});

test("Requirement 75: throws OfferingNotFoundError when offering does not exist", async () => {
  const service = new CourseOfferingService({
    findById: async () => null,
    findByTermAndCourse: async () => null,
  } as unknown as CourseOfferingRepository);

  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({ offeringId: new Types.ObjectId().toString() }, adminUser),
    OfferingNotFoundError
  );
  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({
      termId: new Types.ObjectId().toString(),
      courseCode: "CSEN 999",
    }, adminUser),
    OfferingNotFoundError
  );
});

test("Requirement 75: coordinators and advisors cannot view unpublished offering slots", async () => {
  const draft = makeOffering({ isPublished: false });
  const service = new CourseOfferingService({
    findById: async () => draft,
  } as unknown as CourseOfferingRepository);

  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({ offeringId: draft._id.toString() }, coordUser),
    OfferingNotFoundError
  );
  await assert.rejects(
    service.getCourseSlotsWithRemainingCapacity({ offeringId: draft._id.toString() }, advisorUser),
    OfferingNotFoundError
  );
});

test("Requirement 75: administrators CAN view unpublished offering slots", async () => {
  const draft = makeOffering({ isPublished: false });
  const service = new CourseOfferingService({
    findById: async () => draft,
    findCourseByCode: async () => ({ code: "CSEN 701", title: "Artificial Intelligence", creditHours: 4, faculty: "MET" }),
  } as unknown as CourseOfferingRepository);

  const res = await service.getCourseSlotsWithRemainingCapacity({ offeringId: draft._id.toString() }, adminUser);
  assert.equal(res.offeringId, draft._id.toString());
  assert.equal(res.isPublished, false);
  assert.equal(res.courseCode, "CSEN 701");
  assert.equal(res.courseTitle, "Artificial Intelligence");
  assert.equal(res.creditHours, 4);
});

test("Requirement 75: coordinators and advisors CAN view published offering slots", async () => {
  const published = makeOffering({ isPublished: true });
  const service = new CourseOfferingService({
    findById: async () => published,
    findCourseByCode: async () => ({ code: "CSEN 701", title: "Artificial Intelligence", creditHours: 4, faculty: "MET" }),
  } as unknown as CourseOfferingRepository);

  const coordRes = await service.getCourseSlotsWithRemainingCapacity({ offeringId: published._id.toString() }, coordUser);
  assert.equal(coordRes.offeringId, published._id.toString());
  assert.equal(coordRes.slots.length, 3);

  const advisorRes = await service.getCourseSlotsWithRemainingCapacity({ offeringId: published._id.toString() }, advisorUser);
  assert.equal(advisorRes.offeringId, published._id.toString());
  assert.equal(advisorRes.slots.length, 3);
});

test("Requirement 75: calculates accurate remaining capacity, utilization, and summary metrics", async () => {
  const slots: ISlot[] = [
    makeSlot({ slotId: "L1", type: "lecture", groupNumber: 1, maxCapacity: 30, assignedCount: 10 }), // 20 free (util 33%)
    makeSlot({ slotId: "T1", type: "tutorial", groupNumber: 1, maxCapacity: 20, assignedCount: 20 }), // 0 free (full, util 100%)
    makeSlot({ slotId: "B1", type: "lab", groupNumber: 1, maxCapacity: 20, assignedCount: 0 }),       // 20 free (util 0%)
    makeSlot({ slotId: "B2", type: "lab", groupNumber: 2, maxCapacity: 20, assignedCount: 25 }),      // over-capacity edge: 0 free, util 100%
  ];
  const offering = makeOffering({ slots, isPublished: true });

  const service = new CourseOfferingService({
    findById: async () => offering,
    findCourseByCode: async () => null,
  } as unknown as CourseOfferingRepository);

  const res = await service.getCourseSlotsWithRemainingCapacity({ offeringId: offering._id.toString() }, coordUser);

  // Summary assertions
  assert.equal(res.summary.totalSlots, 4);
  assert.equal(res.summary.totalMaxCapacity, 90);
  assert.equal(res.summary.totalAssignedCount, 55);
  assert.equal(res.summary.totalRemainingCapacity, 40); // 20 + 0 + 20 + 0 = 40
  assert.equal(res.summary.lectureSlotCount, 1);
  assert.equal(res.summary.tutorialSlotCount, 1);
  assert.equal(res.summary.labSlotCount, 2);
  assert.equal(res.summary.availableSlotsCount, 2); // L1 and B1
  assert.equal(res.summary.fullSlotsCount, 2);      // T1 and B2

  // Individual slot assertions
  const l1 = res.slots.find((s) => s.slotId === "L1")!;
  assert.equal(l1.remainingCapacity, 20);
  assert.equal(l1.hasRemainingCapacity, true);
  assert.equal(l1.isFull, false);
  assert.equal(l1.utilizationPercent, 33);

  const t1 = res.slots.find((s) => s.slotId === "T1")!;
  assert.equal(t1.remainingCapacity, 0);
  assert.equal(t1.hasRemainingCapacity, false);
  assert.equal(t1.isFull, true);
  assert.equal(t1.utilizationPercent, 100);

  const b1 = res.slots.find((s) => s.slotId === "B1")!;
  assert.equal(b1.remainingCapacity, 20);
  assert.equal(b1.hasRemainingCapacity, true);
  assert.equal(b1.isFull, false);
  assert.equal(b1.utilizationPercent, 0);

  const b2 = res.slots.find((s) => s.slotId === "B2")!;
  assert.equal(b2.remainingCapacity, 0);
  assert.equal(b2.hasRemainingCapacity, false);
  assert.equal(b2.isFull, true);
  assert.equal(b2.utilizationPercent, 100);
});

test("Requirement 75: filters slots by component type (lecture, tutorial, lab)", async () => {
  const offering = makeOffering({ isPublished: true });
  const service = new CourseOfferingService({
    findById: async () => offering,
    findCourseByCode: async () => null,
  } as unknown as CourseOfferingRepository);

  const lecRes = await service.getCourseSlotsWithRemainingCapacity(
    { offeringId: offering._id.toString(), type: "lecture" },
    coordUser
  );
  assert.equal(lecRes.slots.length, 1);
  assert.equal(lecRes.slots[0].type, "lecture");

  const tutRes = await service.getCourseSlotsWithRemainingCapacity(
    { offeringId: offering._id.toString(), type: "tutorial" },
    coordUser
  );
  assert.equal(tutRes.slots.length, 1);
  assert.equal(tutRes.slots[0].type, "tutorial");

  const labRes = await service.getCourseSlotsWithRemainingCapacity(
    { offeringId: offering._id.toString(), type: "lab" },
    coordUser
  );
  assert.equal(labRes.slots.length, 1);
  assert.equal(labRes.slots[0].type, "lab");
});

test("Requirement 75: filters slots by availableOnly=true", async () => {
  const slots: ISlot[] = [
    makeSlot({ slotId: "L1", type: "lecture", maxCapacity: 30, assignedCount: 10 }), // available (20 left)
    makeSlot({ slotId: "L2", type: "lecture", maxCapacity: 30, assignedCount: 30 }), // full (0 left)
  ];
  const offering = makeOffering({ slots, isPublished: true });
  const service = new CourseOfferingService({
    findById: async () => offering,
    findCourseByCode: async () => null,
  } as unknown as CourseOfferingRepository);

  const availableRes = await service.getCourseSlotsWithRemainingCapacity(
    { offeringId: offering._id.toString(), availableOnly: true },
    coordUser
  );
  assert.equal(availableRes.slots.length, 1);
  assert.equal(availableRes.slots[0].slotId, "L1");
});

test("Requirement 75: handles offering with zero slots gracefully", async () => {
  const offering = makeOffering({ slots: [], isPublished: true });
  const service = new CourseOfferingService({
    findById: async () => offering,
    findCourseByCode: async () => null,
  } as unknown as CourseOfferingRepository);

  const res = await service.getCourseSlotsWithRemainingCapacity(
    { offeringId: offering._id.toString() },
    coordUser
  );
  assert.equal(res.slots.length, 0);
  assert.equal(res.summary.totalSlots, 0);
  assert.equal(res.summary.totalMaxCapacity, 0);
  assert.equal(res.summary.totalAssignedCount, 0);
  assert.equal(res.summary.totalRemainingCapacity, 0);
});

test("Requirement 75: resolves offering by termId and courseCode", async () => {
  const offering = makeOffering({ isPublished: true, courseCode: "MET 101" });
  let lookedUpTerm = "";
  let lookedUpCode = "";

  const service = new CourseOfferingService({
    findByTermAndCourse: async (t: string, c: string) => {
      lookedUpTerm = t;
      lookedUpCode = c;
      return offering;
    },
    findCourseByCode: async () => null,
  } as unknown as CourseOfferingRepository);

  const res = await service.getCourseSlotsWithRemainingCapacity(
    { termId: offering.term.toString(), courseCode: "MET 101" },
    coordUser
  );
  assert.equal(lookedUpTerm, offering.term.toString());
  assert.equal(lookedUpCode, "MET 101");
  assert.equal(res.courseCode, "MET 101");
});
