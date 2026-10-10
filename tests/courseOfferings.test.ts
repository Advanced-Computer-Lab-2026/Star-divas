import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import {
  updateCourseOfferingSchema,
  updateSlotSchema,
} from "@/validators/courseOffering.validator";
import {
  CourseOfferingService,
  OfferingNotFoundError,
  SlotValidationError,
  OfferingUnpublishBlockedError,
  OfferingDeletionBlockedError,
  OfferingAuthenticationError,
  OfferingAuthorizationError,
  OfferingReferenceError,
} from "@/services/courseOffering.service";
import type { CourseOfferingRepository } from "@/repositories/courseOffering.repository";
import type { ICourseOfferingDocument } from "@/models/CourseOffering";
import type { ICourseOffering, ISlot } from "@/types/courseOffering.types";
import type { IUserDocument } from "@/models/User";

const administrator = {
  role: "administrator",
  accountStatus: "active",
} as IUserDocument;

test("requirements 22-27 require an active administrator before repository access", async () => {
  let reads = 0;
  const service = new CourseOfferingService({
    findByTerm: async () => { reads += 1; return []; },
  } as unknown as CourseOfferingRepository);
  await assert.rejects(service.getOfferingsByTerm("a".repeat(24), undefined, null), OfferingAuthenticationError);
  await assert.rejects(service.getOfferingsByTerm("a".repeat(24), undefined, {
    role: "coordinator", accountStatus: "active",
  } as IUserDocument), OfferingAuthorizationError);
  assert.equal(reads, 0);
});

test("coordinators can list published offerings for the schedule template builder", async () => {
  const coordinator = { role: "coordinator", accountStatus: "active" } as IUserDocument;
  const filters: Array<{ isPublished?: boolean } | undefined> = [];
  const service = new CourseOfferingService({
    findByTerm: async (_term: string, filter?: { isPublished?: boolean }) => {
      filters.push(filter);
      return [createMockOffering()];
    },
  } as unknown as CourseOfferingRepository);

  const offerings = await service.getOfferingsByTerm("a".repeat(24), true, coordinator);
  assert.equal(offerings.length, 1);
  assert.deepEqual(filters, [{ isPublished: true }]);
});

test("coordinators cannot read drafts or write course offerings", async () => {
  const coordinator = { role: "coordinator", accountStatus: "active" } as IUserDocument;
  const draft = createMockOffering({ isPublished: false });
  let repositoryCalls = 0;
  const service = new CourseOfferingService({
    findByTerm: async () => { repositoryCalls += 1; return []; },
    findById: async () => draft,
    create: async () => { repositoryCalls += 1; return draft; },
    update: async () => { repositoryCalls += 1; return draft; },
    delete: async () => { repositoryCalls += 1; return true; },
  } as unknown as CourseOfferingRepository);

  await assert.rejects(service.getOfferingsByTerm("a".repeat(24), false, coordinator), OfferingAuthorizationError);
  await assert.rejects(service.getOfferingsByTerm("a".repeat(24), undefined, coordinator), OfferingAuthorizationError);
  await assert.rejects(service.getOfferingDetails(draft._id.toString(), coordinator), OfferingNotFoundError);
  assert.throws(() => service.authorizeOfferingManagement(coordinator), OfferingAuthorizationError);
  await assert.rejects(service.createCourseOffering({
    academicYear: "2026/2027",
    term: "a".repeat(24),
    season: "Winter",
    courseId: "b".repeat(24),
    courseCode: "CSEN 704",
    isPublished: true,
    instructors: [],
    eligibleCohorts: [{ major: "CS", semester: 7 }],
    slots: [],
  }, coordinator), OfferingAuthorizationError);
  await assert.rejects(
    service.updateCourseOffering(draft._id.toString(), { isPublished: true }, coordinator),
    OfferingAuthorizationError,
  );
  await assert.rejects(service.deleteCourseOffering(draft._id.toString(), coordinator), OfferingAuthorizationError);
  await assert.rejects(service.deleteSlot(draft._id.toString(), "CSEN 704-LEC-G1", coordinator), OfferingAuthorizationError);
  assert.equal(repositoryCalls, 0);
});

test("coordinators can read a published offering's details", async () => {
  const coordinator = { role: "coordinator", accountStatus: "active" } as IUserDocument;
  const published = createMockOffering({ isPublished: true });
  const service = new CourseOfferingService({
    findById: async () => published,
  } as unknown as CourseOfferingRepository);
  const detail = await service.getOfferingDetails(published._id.toString(), coordinator);
  assert.equal(detail.courseCode, "CSEN 704");
});

test("requirement 22 rejects dangling term and course references before insert", async () => {
  let writes = 0;
  const service = new CourseOfferingService({
    findTermById: async () => null,
    findCourseById: async () => null,
    create: async () => { writes += 1; return createMockOffering(); },
  } as unknown as CourseOfferingRepository);
  await assert.rejects(service.createCourseOffering({
    academicYear: "2026/2027",
    term: "a".repeat(24),
    season: "Winter",
    courseId: "b".repeat(24),
    courseCode: "CSEN 704",
    isPublished: false,
    instructors: [],
    eligibleCohorts: [{ major: "CS", semester: 7 }],
    slots: [{
      type: "lecture", groupNumber: 1, day: "Sunday", startTime: "08:00", endTime: "10:00",
      room: "H1", maxCapacity: 30, assignedCount: 0,
    }],
  }, administrator), OfferingReferenceError);
  assert.equal(writes, 0);
});

function createMockOffering(overrides: Partial<ICourseOffering> = {}): ICourseOfferingDocument {
  const id = new Types.ObjectId();
  const termId = new Types.ObjectId();
  const courseId = new Types.ObjectId();

  const mockDoc = {
    _id: id,
    academicYear: "2026/2027",
    term: termId,
    season: "Winter" as const,
    courseId,
    courseCode: "CSEN 704",
    isPublished: true,
    instructors: ["Dr. Mervat"],
    eligibleCohorts: [{ major: "CS" as const, semester: 7 }],
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture" as const,
        groupNumber: 1,
        day: "Saturday" as const,
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
    ] as ISlot[],
    createdAt: new Date(),
    updatedAt: new Date(),
    toObject() {
      return { ...this };
    },
    ...overrides,
  };

  return mockDoc as unknown as ICourseOfferingDocument;
}

function createMockRepo(initialOffering: ICourseOfferingDocument | null) {
  let currentDoc = initialOffering;

  const repo = {
    findById: async (id: string) => {
      if (currentDoc && currentDoc._id.toString() === id) {
        return currentDoc;
      }
      return null;
    },
    findByTermAndCourse: async (termId: string, courseCode: string) => {
      if (
        currentDoc &&
        currentDoc.term.toString() === termId &&
        currentDoc.courseCode === courseCode
      ) {
        return currentDoc;
      }
      return null;
    },
    exists: async (termId: string, courseCode: string) => {
      return Boolean(
        currentDoc &&
          currentDoc.term.toString() === termId &&
          currentDoc.courseCode === courseCode
      );
    },
    update: async (id: string, data: Partial<ICourseOffering>) => {
      if (!currentDoc || currentDoc._id.toString() !== id) return null;
      currentDoc = {
        ...currentDoc,
        ...data,
        toObject() {
          return { ...this };
        },
      } as unknown as ICourseOfferingDocument;
      return currentDoc;
    },
    delete: async (id: string) => {
      if (!currentDoc || currentDoc._id.toString() !== id) return false;
      currentDoc = null;
      return true;
    },
  };

  return repo as unknown as CourseOfferingRepository;
}

test("Requirement 25 & 27: Zod validators accept valid partial updates and reject invalid inputs", () => {
  // Valid partial update
  const validResult = updateCourseOfferingSchema.safeParse({
    academicYear: "2026/2027",
    season: "Winter",
    instructors: ["Dr. Slim"],
    isPublished: false,
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 35,
      },
    ],
  });
  assert.equal(validResult.success, true);

  // Invalid time format
  const invalidTimeResult = updateSlotSchema.safeParse({
    type: "lecture",
    groupNumber: 1,
    day: "Saturday",
    startTime: "25:00",
    endTime: "09:45",
    room: "H12",
    maxCapacity: 30,
  });
  assert.equal(invalidTimeResult.success, false);

  // Invalid maxCapacity
  const invalidCapacityResult = updateSlotSchema.safeParse({
    type: "lecture",
    groupNumber: 1,
    day: "Saturday",
    startTime: "08:15",
    endTime: "09:45",
    room: "H12",
    maxCapacity: 0,
  });
  assert.equal(invalidCapacityResult.success, false);

  // Invalid academicYear
  const invalidYearResult = updateCourseOfferingSchema.safeParse({
    academicYear: "2026-2027",
  });
  assert.equal(invalidYearResult.success, false);
});
test("Requirement 27: unpublishing is blocked when active student schedules depend on it (assignedCount > 0)", async () => {
  const offering = createMockOffering({
    isPublished: true,
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 4,
        remainingCapacity: 26,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.updateCourseOffering(offering._id.toString(), {
        isPublished: false,
      }, administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof OfferingUnpublishBlockedError);
      assert.match(
        (err as OfferingUnpublishBlockedError).message,
        /Cannot unpublish course offering: active student schedules depend on it/
      );
      return true;
    }
  );
});

test("Requirement 27: unpublishing succeeds when assignedCount is 0", async () => {
  const offering = createMockOffering({
    isPublished: true,
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  const updated = await service.updateCourseOffering(offering._id.toString(), {
    isPublished: false,
  }, administrator);

  assert.equal(updated.isPublished, false);
});

test("Requirement 25: slot update cannot reduce capacity below assigned-student count", async () => {
  const offering = createMockOffering({
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 15,
        remainingCapacity: 15,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.updateCourseOffering(offering._id.toString(), {
        slots: [
          {
            slotId: "CSEN 704-LEC-G1",
            type: "lecture",
            groupNumber: 1,
            day: "Saturday",
            startTime: "08:15",
            endTime: "09:45",
            room: "H12",
            maxCapacity: 10, // Less than 15 assigned students!
          },
        ],
      }, administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof SlotValidationError);
      assert.match((err as SlotValidationError).message, /cannot reduce capacity \(10\) below assigned students count \(15\)/);
      return true;
    }
  );
});

test("Requirement 25: slot update detects timetable collision within the offering", async () => {
  const offering = createMockOffering();
  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  // Group conflict: same group scheduled twice at overlapping times
  await assert.rejects(
    async () => {
      await service.updateCourseOffering(offering._id.toString(), {
        slots: [
          {
            type: "lecture",
            groupNumber: 1,
            day: "Saturday",
            startTime: "08:15",
            endTime: "09:45",
            room: "H12",
            maxCapacity: 30,
          },
          {
            type: "tutorial",
            groupNumber: 1,
            day: "Saturday",
            startTime: "09:00", // overlaps with 08:15-09:45
            endTime: "10:30",
            room: "C3.201",
            maxCapacity: 30,
          },
        ],
      }, administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof SlotValidationError);
      assert.match((err as SlotValidationError).message, /conflict/i);
      return true;
    }
  );

  // Room conflict: same room booked twice at overlapping times
  await assert.rejects(
    async () => {
      await service.updateCourseOffering(offering._id.toString(), {
        slots: [
          {
            type: "lecture",
            groupNumber: 1,
            day: "Sunday",
            startTime: "10:00",
            endTime: "11:30",
            room: "H12",
            maxCapacity: 30,
          },
          {
            type: "lecture",
            groupNumber: 2,
            day: "Sunday",
            startTime: "10:30", // overlaps with H12
            endTime: "12:00",
            room: "H12",
            maxCapacity: 30,
          },
        ],
      }, administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof SlotValidationError);
      assert.match((err as SlotValidationError).message, /Room H12 is already in use/i);
      return true;
    }
  );
});

test("Requirement 25: slot update rejects startTime >= endTime", async () => {
  const offering = createMockOffering();
  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.updateCourseOffering(offering._id.toString(), {
        slots: [
          {
            type: "lecture",
            groupNumber: 1,
            day: "Saturday",
            startTime: "11:30",
            endTime: "10:00", // earlier than startTime
            room: "H12",
            maxCapacity: 30,
          },
        ],
      }, administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof SlotValidationError);
      assert.match((err as SlotValidationError).message, /must be earlier than endTime/);
      return true;
    }
  );
});

test("Requirement 25: updating non-existent course offering throws OfferingNotFoundError", async () => {
  const repo = createMockRepo(null);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.updateCourseOffering("6701a2b3c4d5e6f7a8b9c0aa", {
        instructors: ["Dr. Someone"],
      }, administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof OfferingNotFoundError);
      return true;
    }
  );
});

test("Requirement 25: successful update modifies offering and recalculates slot remaining capacity", async () => {
  const offering = createMockOffering({
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 10,
        remainingCapacity: 20,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  const updated = await service.updateCourseOffering(offering._id.toString(), {
    instructors: ["Dr. Slim", "Dr. Mervat"],
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H14",
        maxCapacity: 40, // Increased capacity from 30 to 40, retaining 10 assigned
      },
    ],
  }, administrator);

  assert.deepEqual(updated.instructors, ["Dr. Slim", "Dr. Mervat"]);
  assert.equal(updated.slots[0].room, "H14");
  assert.equal(updated.slots[0].maxCapacity, 40);
  assert.equal(updated.slots[0].assignedCount, 10);
  assert.equal(updated.slots[0].remainingCapacity, 30);
});

test("Requirement 26: deleting course offering is blocked when active student assignments depend on it (assignedCount > 0)", async () => {
  const offering = createMockOffering({
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 5,
        remainingCapacity: 25,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.deleteCourseOffering(offering._id.toString(), administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof OfferingDeletionBlockedError);
      assert.match((err as Error).message, /5 student assignment\(s\) depend on it/);
      return true;
    }
  );
});

test("Requirement 26: deleting course offering succeeds when assignedCount is 0", async () => {
  const offering = createMockOffering({
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  await service.deleteCourseOffering(offering._id.toString(), administrator);
  const found = await repo.findById(offering._id.toString());
  assert.equal(found, null);
});

test("Requirement 26: deleting non-existent course offering throws OfferingNotFoundError", async () => {
  const repo = createMockRepo(null);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.deleteCourseOffering(new Types.ObjectId().toString(), administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof OfferingNotFoundError);
      return true;
    }
  );
});

test("Requirement 26: deleting slot is blocked when assignedCount > 0", async () => {
  const offering = createMockOffering({
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 15,
        remainingCapacity: 15,
      },
      {
        slotId: "CSEN 704-TUT-G1",
        type: "tutorial",
        groupNumber: 1,
        day: "Sunday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C5.101",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.deleteSlot(offering._id.toString(), "CSEN 704-LEC-G1", administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof OfferingDeletionBlockedError);
      assert.match((err as Error).message, /15 student\(s\) are assigned to it/);
      return true;
    }
  );
});

test("Requirement 26: deleting slot succeeds when assignedCount is 0", async () => {
  const offering = createMockOffering({
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
      {
        slotId: "CSEN 704-TUT-G1",
        type: "tutorial",
        groupNumber: 1,
        day: "Sunday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C5.101",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  const updated = await service.deleteSlot(offering._id.toString(), "CSEN 704-TUT-G1", administrator);
  assert.equal(updated.slots.length, 1);
  assert.equal(updated.slots[0].slotId, "CSEN 704-LEC-G1");
});

test("Requirement 26: deleting the only slot in a course offering throws SlotValidationError", async () => {
  const offering = createMockOffering({
    slots: [
      {
        slotId: "CSEN 704-LEC-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H12",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
    ],
  });

  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.deleteSlot(offering._id.toString(), "CSEN 704-LEC-G1", administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof SlotValidationError);
      assert.match((err as Error).message, /must have at least one slot/);
      return true;
    }
  );
});

test("Requirement 26: deleting a non-existent slot throws SlotValidationError", async () => {
  const offering = createMockOffering();
  const repo = createMockRepo(offering);
  const service = new CourseOfferingService(repo);

  await assert.rejects(
    async () => {
      await service.deleteSlot(offering._id.toString(), "NON-EXISTENT-SLOT", administrator);
    },
    (err: unknown) => {
      assert.ok(err instanceof SlotValidationError);
      assert.match((err as Error).message, /not found in course offering/);
      return true;
    }
  );
});
