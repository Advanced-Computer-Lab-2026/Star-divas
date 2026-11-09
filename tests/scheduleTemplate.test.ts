import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import {
  createScheduleTemplateSchema,
  scheduleSlotSchema,
  updateScheduleTemplateSchema,
  templateIdParamSchema,
} from "@/validators/scheduleTemplate.validator";
import {
  ScheduleTemplateService,
  ScheduleTemplateAuthenticationError,
  ScheduleTemplateAuthorizationError,
  ScheduleTemplateConflictError,
  ScheduleTemplateNotFoundError,
  ScheduleTemplateValidationError,
} from "@/services/scheduleTemplate.service";
import type { ScheduleTemplateRepository } from "@/repositories/scheduleTemplate.repository";
import type { TermRepository } from "@/repositories/term.repository";
import type { CourseOfferingRepository } from "@/repositories/courseOffering.repository";
import type { IUserDocument } from "@/models/User";
import type { ITermDocument } from "@/models/Term";
import type { ICourseOfferingDocument } from "@/models/CourseOffering";
import type { IScheduleTemplateDocument } from "@/models/ScheduleTemplate";
import type { IScheduleTemplate } from "@/types/scheduleTemplate.types";

function createMockActor(role: string): IUserDocument {
  return {
    _id: new Types.ObjectId(),
    fullName: "Test User",
    email: "test@guc.edu.eg",
    role,
    accountStatus: "active",
  } as unknown as IUserDocument;
}

function createMockTerm(id: string): ITermDocument {
  return {
    _id: new Types.ObjectId(id),
    academicYear: "2026/2027",
    season: "Winter",
  } as unknown as ITermDocument;
}

test("requirements 28–31 deny Administrator template mutations before reading or writing data", async () => {
  const service = new ScheduleTemplateService({} as ScheduleTemplateRepository, {} as TermRepository, {} as CourseOfferingRepository);
  const actor = createMockActor("administrator");
  const id = new Types.ObjectId().toString();
  await assert.rejects(() => service.createScheduleTemplate({ term: id, major: "CS", semester: 7, studyGroup: 1, slots: [] }, actor), ScheduleTemplateAuthorizationError);
  await assert.rejects(() => service.updateScheduleTemplate(id, { isPublished: true }, actor), ScheduleTemplateAuthorizationError);
  await assert.rejects(() => service.deleteScheduleTemplate(id, actor), ScheduleTemplateAuthorizationError);
});

function createMockOffering(termId: string, courseCode: string, isPublished = true): ICourseOfferingDocument {
  return {
    _id: new Types.ObjectId(),
    courseId: new Types.ObjectId(),
    academicYear: "2026/2027",
    term: new Types.ObjectId(termId),
    season: "Winter",
    courseCode,
    isPublished,
    slots: [
      {
        slotId: `${courseCode}-LEC-G1`,
        type: "lecture",
        groupNumber: 1,
        day: "Sunday",
        startTime: "08:30",
        endTime: "10:00",
        room: "C6.201",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
      {
        slotId: `${courseCode}-TUT-G1`,
        type: "tutorial",
        groupNumber: 1,
        day: "Monday",
        startTime: "10:15",
        endTime: "11:45",
        room: "B4.101",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
      {
        slotId: `${courseCode}-CLASH-LEC`,
        type: "lecture",
        groupNumber: 2,
        day: "Sunday",
        startTime: "09:00",
        endTime: "10:30",
        room: "C6.202",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
    ],
  } as unknown as ICourseOfferingDocument;
}

test("Requirement 28: Validator tests", async (t) => {
  await t.test("Valid template creation input passes validation", () => {
    const validData = {
      term: new Types.ObjectId().toString(),
      faculty: "MET",
      major: "CS",
      semester: 7,
      studyGroup: 1,
      isPublished: false,
      slots: [
        {
          courseCode: "CSEN 701",
          slotId: "CSEN 701-LEC-G1",
          type: "lecture",
          day: "Sunday",
          startTime: "08:30",
          endTime: "10:00",
          room: "C6.201",
        },
      ],
    };

    const result = createScheduleTemplateSchema.safeParse(validData);
    assert.equal(result.success, true);
  });

  await t.test("Rejects empty slots array", () => {
    const invalidData = {
      term: new Types.ObjectId().toString(),
      major: "CS",
      semester: 7,
      studyGroup: 1,
      slots: [],
    };

    const result = createScheduleTemplateSchema.safeParse(invalidData);
    assert.equal(result.success, false);
    if (!result.success) {
      assert.match(result.error.issues[0].message, /At least one slot is required/i);
    }
  });

  await t.test("Rejects out of range semester (0 and 11)", () => {
    const resLow = createScheduleTemplateSchema.safeParse({
      term: new Types.ObjectId().toString(),
      major: "CS",
      semester: 0,
      studyGroup: 1,
      slots: [{ courseCode: "C", slotId: "1", type: "lecture", day: "Sunday", startTime: "08:00", endTime: "09:00", room: "R" }],
    });
    assert.equal(resLow.success, false);

    const resHigh = createScheduleTemplateSchema.safeParse({
      term: new Types.ObjectId().toString(),
      major: "CS",
      semester: 11,
      studyGroup: 1,
      slots: [{ courseCode: "C", slotId: "1", type: "lecture", day: "Sunday", startTime: "08:00", endTime: "09:00", room: "R" }],
    });
    assert.equal(resHigh.success, false);
  });

  await t.test("Rejects invalid time format", () => {
    const invalidSlot = {
      courseCode: "CSEN 701",
      slotId: "CSEN 701-LEC-G1",
      type: "lecture",
      day: "Sunday",
      startTime: "8:30", // Missing leading zero
      endTime: "10:00",
      room: "C6.201",
    };

    const result = scheduleSlotSchema.safeParse(invalidSlot);
    assert.equal(result.success, false);
  });
});

test("Requirement 28: Service business rules", async (t) => {
  const termId = new Types.ObjectId().toString();
  const mockTerm = createMockTerm(termId);
  const mockOfferingPublished = createMockOffering(termId, "CSEN 701", true);
  const mockOfferingUnpublished = createMockOffering(termId, "CSEN 702", false);

  const setupService = (options: {
    existingTemplate?: boolean;
    mockOfferings?: ICourseOfferingDocument[];
    missingCatalogueCourse?: boolean;
  }) => {
    const templateRepo = {
      exists: async () => !!options.existingTemplate,
      create: async (data: Partial<IScheduleTemplate>) => ({
        _id: new Types.ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        toObject: () => ({ ...data }),
        ...data,
      } as unknown as IScheduleTemplateDocument),
      findByGroup: async () => null,
      findById: async () => null,
      findByTerm: async () => [],
    } as unknown as ScheduleTemplateRepository;

    const termRepo = {
      findById: async (id: string) => (id === termId ? mockTerm : null),
    } as unknown as TermRepository;

    const offeringRepo = {
      findByTermAndCourse: async (tId: string, code: string) => {
        const list = options.mockOfferings ?? [mockOfferingPublished, mockOfferingUnpublished];
        return list.find((o) => o.courseCode === code) ?? null;
      },
      findCourseById: async (id: string) => {
        if (options.missingCatalogueCourse) return null;
        const offering = (options.mockOfferings ?? [mockOfferingPublished, mockOfferingUnpublished])
          .find((candidate) => candidate.courseId.toString() === id);
        return offering ? { code: offering.courseCode } : null;
      },
    } as unknown as CourseOfferingRepository;

    return new ScheduleTemplateService(templateRepo, termRepo, offeringRepo);
  };

  await t.test("Coordinator successfully creates a valid schedule template", async () => {
    const service = setupService({ existingTemplate: false });
    const actor = createMockActor("coordinator");

    const result = await service.createScheduleTemplate(
      {
        term: termId,
        major: "CS",
        semester: 7,
        studyGroup: 1,
        slots: [
          {
            courseCode: "CSEN 701",
            slotId: "CSEN 701-LEC-G1",
            type: "lecture",
            day: "Sunday",
            startTime: "08:30",
            endTime: "10:00",
            room: "C6.201",
          },
          {
            courseCode: "CSEN 701",
            slotId: "CSEN 701-TUT-G1",
            type: "tutorial",
            day: "Monday",
            startTime: "10:15",
            endTime: "11:45",
            room: "B4.101",
          },
        ],
      },
      actor
    );

    assert.equal(result.academicYear, "2026/2027");
    assert.equal(result.season, "Winter");
    assert.equal(result.major, "CS");
    assert.equal(result.semester, 7);
    assert.equal(result.studyGroup, 1);
    assert.equal(result.slots.length, 2);
  });

  await t.test("Denies unauthenticated request with ScheduleTemplateAuthenticationError", async () => {
    const service = setupService({});
    await assert.rejects(
      () =>
        service.createScheduleTemplate(
          {
            term: termId,
            major: "CS",
            semester: 7,
            studyGroup: 1,
            slots: [{ courseCode: "CSEN 701", slotId: "CSEN 701-LEC-G1", type: "lecture", day: "Sunday", startTime: "08:30", endTime: "10:00", room: "C6.201" }],
          },
          null
        ),
      ScheduleTemplateAuthenticationError
    );
  });

  await t.test("Denies non-coordinator roles with ScheduleTemplateAuthorizationError", async () => {
    const service = setupService({});
    const student = createMockActor("normalStudent");

    await assert.rejects(
      () =>
        service.createScheduleTemplate(
          {
            term: termId,
            major: "CS",
            semester: 7,
            studyGroup: 1,
            slots: [{ courseCode: "CSEN 701", slotId: "CSEN 701-LEC-G1", type: "lecture", day: "Sunday", startTime: "08:30", endTime: "10:00", room: "C6.201" }],
          },
          student
        ),
      ScheduleTemplateAuthorizationError
    );
  });

  await t.test("Rejects duplicate template with ScheduleTemplateConflictError", async () => {
    const service = setupService({ existingTemplate: true });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () =>
        service.createScheduleTemplate(
          {
            term: termId,
            major: "CS",
            semester: 7,
            studyGroup: 1,
            slots: [{ courseCode: "CSEN 701", slotId: "CSEN 701-LEC-G1", type: "lecture", day: "Sunday", startTime: "08:30", endTime: "10:00", room: "C6.201" }],
          },
          coordinator
        ),
      ScheduleTemplateConflictError
    );
  });

  await t.test("Rejects slot when startTime is not before endTime", async () => {
    const service = setupService({ existingTemplate: false });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () =>
        service.createScheduleTemplate(
          {
            term: termId,
            major: "CS",
            semester: 7,
            studyGroup: 1,
            slots: [
              {
                courseCode: "CSEN 701",
                slotId: "CSEN 701-LEC-G1",
                type: "lecture",
                day: "Sunday",
                startTime: "10:00",
                endTime: "08:30", // inverted
                room: "C6.201",
              },
            ],
          },
          coordinator
        ),
      /must be earlier than endTime/i
    );
  });

  await t.test("Rejects internal timetable clash on the same day", async () => {
    const service = setupService({ existingTemplate: false });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () =>
        service.createScheduleTemplate(
          {
            term: termId,
            major: "CS",
            semester: 7,
            studyGroup: 1,
            slots: [
              {
                courseCode: "CSEN 701",
                slotId: "CSEN 701-LEC-G1",
                type: "lecture",
                day: "Sunday",
                startTime: "08:30",
                endTime: "10:00",
                room: "C6.201",
              },
              {
                courseCode: "CSEN 701",
                slotId: "CSEN 701-CLASH-LEC",
                type: "lecture",
                day: "Sunday",
                startTime: "09:00", // Clashes with 08:30-10:00
                endTime: "10:30",
                room: "C6.202",
              },
            ],
          },
          coordinator
        ),
      ScheduleTemplateValidationError
    );
  });

  await t.test("Rejects slots from unpublished course offerings", async () => {
    const service = setupService({ existingTemplate: false });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () =>
        service.createScheduleTemplate(
          {
            term: termId,
            major: "CS",
            semester: 7,
            studyGroup: 1,
            slots: [
              {
                courseCode: "CSEN 702", // Unpublished offering
                slotId: "CSEN 702-LEC-G1",
                type: "lecture",
                day: "Sunday",
                startTime: "08:30",
                endTime: "10:00",
                room: "C6.201",
              },
            ],
          },
          coordinator
        ),
      /not published/i
    );
  });

  await t.test("Rejects a published offering with a missing catalogue course", async () => {
    const service = setupService({ missingCatalogueCourse: true });
    await assert.rejects(
      service.createScheduleTemplate(
        {
          term: termId,
          faculty: "MET",
          major: "CS",
          semester: 7,
          studyGroup: 1,
          isPublished: false,
          slots: [{
            courseCode: "CSEN 701",
            slotId: "CSEN 701-LEC-G1",
            type: "lecture",
            day: "Sunday",
            startTime: "08:30",
            endTime: "10:00",
            room: "C6.201",
          }],
        },
        createMockActor("coordinator")
      ),
      ScheduleTemplateValidationError
    );
  });
});

test("Requirement 29: Validator tests", async (t) => {
  await t.test("Valid partial updates pass validation", () => {
    assert.equal(updateScheduleTemplateSchema.safeParse({ isPublished: true }).success, true);
    assert.equal(updateScheduleTemplateSchema.safeParse({ studyGroup: 2 }).success, true);
    assert.equal(updateScheduleTemplateSchema.safeParse({ semester: 8, major: "DMET" }).success, true);
    assert.equal(
      updateScheduleTemplateSchema.safeParse({
        slots: [
          {
            courseCode: "CSEN 701",
            slotId: "CSEN 701-LEC-G1",
            type: "lecture",
            day: "Sunday",
            startTime: "08:30",
            endTime: "10:00",
            room: "C6.201",
          },
        ],
      }).success,
      true
    );
  });

  await t.test("Rejects empty update payload (at least one field required)", () => {
    const result = updateScheduleTemplateSchema.safeParse({});
    assert.equal(result.success, false);
    if (!result.success) {
      assert.match(result.error.issues[0].message, /At least one field must be provided/i);
    }
  });

  await t.test("Rejects empty slots array in update", () => {
    const result = updateScheduleTemplateSchema.safeParse({ slots: [] });
    assert.equal(result.success, false);
    if (!result.success) {
      assert.match(result.error.issues[0].message, /At least one slot is required/i);
    }
  });

  await t.test("Rejects out-of-range semester in update", () => {
    assert.equal(updateScheduleTemplateSchema.safeParse({ semester: 0 }).success, false);
    assert.equal(updateScheduleTemplateSchema.safeParse({ semester: 11 }).success, false);
  });

  await t.test("Validates template ID route parameter", () => {
    const validId = new Types.ObjectId().toString();
    assert.equal(templateIdParamSchema.safeParse({ id: validId }).success, true);
    assert.equal(templateIdParamSchema.safeParse({ id: "invalid-id" }).success, false);
  });
});

test("Requirement 29: Service business rules (Update schedule template)", async (t) => {
  const termId = new Types.ObjectId().toString();
  const templateId = new Types.ObjectId().toString();
  const mockTerm = createMockTerm(termId);
  const mockOfferingPublished = createMockOffering(termId, "CSEN 701", true);
  const mockOfferingUnpublished = createMockOffering(termId, "CSEN 702", false);

  const existingTemplateDoc = {
    _id: new Types.ObjectId(templateId),
    term: new Types.ObjectId(termId),
    academicYear: "2026/2027",
    season: "Winter",
    faculty: "MET",
    major: "CS",
    semester: 7,
    studyGroup: 1,
    isPublished: false,
    slots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN 701-LEC-G1",
        type: "lecture",
        day: "Sunday",
        startTime: "08:30",
        endTime: "10:00",
        room: "C6.201",
      },
    ],
    toObject: function () {
      return { ...this };
    },
  } as unknown as IScheduleTemplateDocument;

  const setupServiceForUpdate = (options: {
    exists?: boolean;
    conflictOther?: boolean;
  }) => {
    const templateRepo = {
      findById: async () => (options.exists !== false ? existingTemplateDoc : null),
      existsOther: async () => !!options.conflictOther,
      update: async (id: string, data: Partial<IScheduleTemplate>) => ({
        ...existingTemplateDoc,
        ...data,
        toObject: function () {
          return { ...this, ...data };
        },
      } as unknown as IScheduleTemplateDocument),
    } as unknown as ScheduleTemplateRepository;

    const termRepo = {
      findById: async (id: string) => (id === termId ? mockTerm : null),
    } as unknown as TermRepository;

    const offeringRepo = {
      findByTermAndCourse: async (tId: string, code: string) => {
        const list = [mockOfferingPublished, mockOfferingUnpublished];
        return list.find((o) => o.courseCode === code) ?? null;
      },
      findCourseById: async (id: string) => {
        const offering = [mockOfferingPublished, mockOfferingUnpublished]
          .find((candidate) => candidate.courseId.toString() === id);
        return offering ? { code: offering.courseCode } : null;
      },
    } as unknown as CourseOfferingRepository;

    return new ScheduleTemplateService(templateRepo, termRepo, offeringRepo);
  };

  await t.test("Coordinator successfully updates a schedule template", async () => {
    const service = setupServiceForUpdate({ exists: true });
    const actor = createMockActor("coordinator");

    const updated = await service.updateScheduleTemplate(
      templateId,
      {
        major: "CS",
        studyGroup: 2,
        isPublished: true,
      },
      actor
    );

    assert.equal(updated.studyGroup, 2);
    assert.equal(updated.isPublished, true);
  });

  await t.test("Denies unauthenticated request with ScheduleTemplateAuthenticationError", async () => {
    const service = setupServiceForUpdate({ exists: true });
    await assert.rejects(
      () => service.updateScheduleTemplate(templateId, { studyGroup: 2 }, null),
      ScheduleTemplateAuthenticationError
    );
  });

  await t.test("Denies non-coordinator roles with ScheduleTemplateAuthorizationError", async () => {
    const service = setupServiceForUpdate({ exists: true });
    const student = createMockActor("normalStudent");

    await assert.rejects(
      () => service.updateScheduleTemplate(templateId, { studyGroup: 2 }, student),
      ScheduleTemplateAuthorizationError
    );
  });

  await t.test("Rejects update when template ID does not exist", async () => {
    const service = setupServiceForUpdate({ exists: false });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () => service.updateScheduleTemplate(templateId, { studyGroup: 2 }, coordinator),
      ScheduleTemplateNotFoundError
    );
  });

  await t.test("Rejects update with ScheduleTemplateConflictError when target group already exists in term", async () => {
    const service = setupServiceForUpdate({ exists: true, conflictOther: true });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () => service.updateScheduleTemplate(templateId, { studyGroup: 3 }, coordinator),
      ScheduleTemplateConflictError
    );
  });

  await t.test("Rejects update when slot startTime >= endTime", async () => {
    const service = setupServiceForUpdate({ exists: true });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () =>
        service.updateScheduleTemplate(
          templateId,
          {
            slots: [
              {
                courseCode: "CSEN 701",
                slotId: "CSEN 701-LEC-G1",
                type: "lecture",
                day: "Sunday",
                startTime: "10:00",
                endTime: "08:30", // Inverted
                room: "C6.201",
              },
            ],
          },
          coordinator
        ),
      /must be earlier than endTime/i
    );
  });

  await t.test("Rejects update with timetable clash on the same day", async () => {
    const service = setupServiceForUpdate({ exists: true });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () =>
        service.updateScheduleTemplate(
          templateId,
          {
            slots: [
              {
                courseCode: "CSEN 701",
                slotId: "CSEN 701-LEC-G1",
                type: "lecture",
                day: "Sunday",
                startTime: "08:30",
                endTime: "10:00",
                room: "C6.201",
              },
              {
                courseCode: "CSEN 701",
                slotId: "CSEN 701-CLASH-LEC",
                type: "lecture",
                day: "Sunday",
                startTime: "09:00", // Clashes
                endTime: "10:30",
                room: "C6.202",
              },
            ],
          },
          coordinator
        ),
      ScheduleTemplateValidationError
    );
  });

  await t.test("Rejects update when slots belong to unpublished offering", async () => {
    const service = setupServiceForUpdate({ exists: true });
    const coordinator = createMockActor("coordinator");

    await assert.rejects(
      () =>
        service.updateScheduleTemplate(
          templateId,
          {
            slots: [
              {
                courseCode: "CSEN 702", // Unpublished offering
                slotId: "CSEN 702-LEC-G1",
                type: "lecture",
                day: "Sunday",
                startTime: "08:30",
                endTime: "10:00",
                room: "C6.201",
              },
            ],
          },
          coordinator
        ),
      /not published/i
    );
  });
});

test("Schedule template deletion: Service business rules", async (t) => {
  const termId = new Types.ObjectId().toString();
  const templateId = new Types.ObjectId().toString();

  const templateDoc = {
    _id: new Types.ObjectId(templateId),
    term: new Types.ObjectId(termId),
    academicYear: "2026/2027",
    season: "Winter",
    faculty: "MET",
    major: "CS",
    semester: 7,
    studyGroup: 1,
    isPublished: true,
    slots: [],
  } as unknown as IScheduleTemplateDocument;

  const setupServiceForDelete = (options: { exists?: boolean; inUseCount?: number }) => {
    const calls = { deleted: [] as string[], countArgs: [] as unknown[][] };
    const templateRepo = {
      findById: async () => (options.exists !== false ? templateDoc : null),
      countSchedulesForCohort: async (...args: unknown[]) => {
        calls.countArgs.push(args);
        return options.inUseCount ?? 0;
      },
      delete: async (id: string) => {
        calls.deleted.push(id);
        return templateDoc;
      },
    } as unknown as ScheduleTemplateRepository;

    const service = new ScheduleTemplateService(
      templateRepo,
      {} as unknown as TermRepository,
      {} as unknown as CourseOfferingRepository
    );
    return { service, calls };
  };

  await t.test("Coordinator deletes an unused template", async () => {
    const { service, calls } = setupServiceForDelete({});
    const result = await service.deleteScheduleTemplate(templateId, createMockActor("coordinator"));

    assert.deepEqual(result, { id: templateId });
    assert.deepEqual(calls.deleted, [templateId]);
    assert.deepEqual(calls.countArgs, [[termId, "CS", 7, 1]]);
  });

  await t.test("Administrator cannot delete an unused template", async () => {
    const { service, calls } = setupServiceForDelete({});
    await assert.rejects(() => service.deleteScheduleTemplate(templateId, createMockActor("administrator")), ScheduleTemplateAuthorizationError);
    assert.equal(calls.deleted.length, 0);
  });

  await t.test("Denies unauthenticated request", async () => {
    const { service, calls } = setupServiceForDelete({});
    await assert.rejects(
      () => service.deleteScheduleTemplate(templateId, null),
      ScheduleTemplateAuthenticationError
    );
    assert.equal(calls.deleted.length, 0);
  });

  await t.test("Denies advisors and students", async () => {
    for (const role of ["advisor", "normalStudent"]) {
      const { service, calls } = setupServiceForDelete({});
      await assert.rejects(
        () => service.deleteScheduleTemplate(templateId, createMockActor(role)),
        ScheduleTemplateAuthorizationError
      );
      assert.equal(calls.deleted.length, 0);
    }
  });

  await t.test("Rejects deletion of a missing template", async () => {
    const { service, calls } = setupServiceForDelete({ exists: false });
    await assert.rejects(
      () => service.deleteScheduleTemplate(templateId, createMockActor("coordinator")),
      ScheduleTemplateNotFoundError
    );
    assert.equal(calls.deleted.length, 0);
  });

  await t.test("Blocks deletion while student schedules use the template", async () => {
    const { service, calls } = setupServiceForDelete({ inUseCount: 3 });
    await assert.rejects(
      () => service.deleteScheduleTemplate(templateId, createMockActor("coordinator")),
      (error: unknown) =>
        error instanceof ScheduleTemplateConflictError &&
        /in use by 3 student schedules\. Reassign those students first\./.test(error.message)
    );
    assert.equal(calls.deleted.length, 0);
  });
});

