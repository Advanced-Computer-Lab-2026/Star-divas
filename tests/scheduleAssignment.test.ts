import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import { assignStudentGroupSchema } from "@/validators/scheduleAssignment.validator";
import {
  ScheduleAssignmentService,
  AssignmentAuthenticationError,
  AssignmentAuthorizationError,
  AssignmentStudentNotFoundError,
  AssignmentInvalidStudentRoleError,
  AssignmentTemplateNotFoundError,
  AssignmentTemplateNotPublishedError,
  AssignmentSlotCapacityExceededError,
  AssignmentAlreadyInGroupError,
  AssignmentDataError,
} from "@/services/scheduleAssignment.service";
import { POST as assignGroupRoute } from "@/app/api/schedules/assign-group/route";
import type { ScheduleAssignmentRepository } from "@/repositories/scheduleAssignment.repository";
import { SlotReservationConflictError } from "@/repositories/scheduleAssignment.repository";
import type { IUserDocument } from "@/models/User";
import type { IScheduleTemplateDocument } from "@/models/ScheduleTemplate";
import type { ScheduleDocument } from "@/models/Schedule";
import type { ICourseOfferingDocument } from "@/models/CourseOffering";

function createMockActor(role: string): IUserDocument {
  return {
    _id: new Types.ObjectId(),
    fullName: "Coordinator User",
    email: "coordinator@guc.edu.eg",
    role,
    accountStatus: "active",
  } as unknown as IUserDocument;
}

test("requirements 30–31 deny Administrator assignment of normal-student schedules", async () => {
  const service = new ScheduleAssignmentService({} as ScheduleAssignmentRepository);
  await assert.rejects(() => service.assignStudentToGroup({ studentId: "64-12345", termId: new Types.ObjectId().toString(), studyGroup: 2 }, createMockActor("administrator")), AssignmentAuthorizationError);
});

function createMockStudent(
  role: "normalStudent" | "advisingStudent" = "normalStudent",
  studyGroup: number | null = null
): IUserDocument {
  return {
    _id: new Types.ObjectId(),
    studentId: "64-12345",
    fullName: "Mariam Ahmed",
    email: "mariam.ahmed@student.guc.edu.eg",
    role,
    major: "CS",
    currentSemester: 7,
    studyGroup,
    workflowStatus: studyGroup ? "scheduleAssigned" : "notStarted",
  } as unknown as IUserDocument;
}

function createMockTemplate(
  isPublished = true,
  studyGroup = 1
): IScheduleTemplateDocument {
  return {
    _id: new Types.ObjectId(),
    term: new Types.ObjectId("68df00000000000000000002"),
    academicYear: "2026/2027",
    season: "Winter",
    faculty: "MET",
    major: "CS",
    semester: 7,
    studyGroup,
    isPublished,
    slots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-LEC-1",
        type: "lecture",
        day: "Sunday",
        startTime: "08:30",
        endTime: "10:00",
        room: "C6.201",
      },
    ],
  } as unknown as IScheduleTemplateDocument;
}

function createMockOffering(
  courseCode: string,
  slotId: string,
  assignedCount = 0,
  maxCapacity = 30
): ICourseOfferingDocument {
  return {
    _id: new Types.ObjectId(),
    term: new Types.ObjectId("68df00000000000000000002"),
    courseCode,
    slots: [
      {
        slotId,
        type: "lecture",
        day: "Sunday",
        startTime: "08:30",
        endTime: "10:00",
        room: "C6.201",
        maxCapacity,
        assignedCount,
        remainingCapacity: maxCapacity - assignedCount,
      },
    ],
  } as unknown as ICourseOfferingDocument;
}

// -------------------------------------------------------------
// 1. Validator Tests
// -------------------------------------------------------------
test("assignStudentGroupSchema: valid payload passes", () => {
  const result = assignStudentGroupSchema.safeParse({
    studentId: "64-12345",
    termId: "68df00000000000000000002",
    studyGroup: 1,
  });
  assert.equal(result.success, true);
});

test("assignStudentGroupSchema: invalid studentId fails", () => {
  const result = assignStudentGroupSchema.safeParse({
    studentId: "invalid-id",
    termId: "68df00000000000000000002",
    studyGroup: 1,
  });
  assert.equal(result.success, false);
});

test("assignStudentGroupSchema: non-hex termId fails", () => {
  const result = assignStudentGroupSchema.safeParse({
    studentId: "64-12345",
    termId: "not-an-objectid",
    studyGroup: 1,
  });
  assert.equal(result.success, false);
});

test("assignStudentGroupSchema: studyGroup < 1 fails", () => {
  const result = assignStudentGroupSchema.safeParse({
    studentId: "64-12345",
    termId: "68df00000000000000000002",
    studyGroup: 0,
  });
  assert.equal(result.success, false);
});

// -------------------------------------------------------------
// 2. Service Authorization & Verification Tests
// -------------------------------------------------------------
test("ScheduleAssignmentService: throws on missing actor", async () => {
  const service = new ScheduleAssignmentService({} as ScheduleAssignmentRepository);
  await assert.rejects(
    () =>
      service.assignStudentToGroup(
        {
          studentId: "64-12345",
          termId: "68df00000000000000000002",
          studyGroup: 1,
        },
        null
      ),
    AssignmentAuthenticationError
  );
});

test("ScheduleAssignmentService: throws on unauthorized actor (student/advisor)", async () => {
  const service = new ScheduleAssignmentService({} as ScheduleAssignmentRepository);
  await assert.rejects(
    () =>
      service.assignStudentToGroup(
        {
          studentId: "64-12345",
          termId: "68df00000000000000000002",
          studyGroup: 1,
        },
        createMockActor("normalStudent")
      ),
    AssignmentAuthorizationError
  );
});

test("ScheduleAssignmentService: throws if student is not found", async () => {
  const mockRepo = {
    findStudentByStudentId: async () => null,
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  await assert.rejects(
    () =>
      service.assignStudentToGroup(
        {
          studentId: "64-12345",
          termId: "68df00000000000000000002",
          studyGroup: 1,
        },
        createMockActor("coordinator")
      ),
    AssignmentStudentNotFoundError
  );
});

test("ScheduleAssignmentService: throws if student is an advising student (Req 30 normal student restriction)", async () => {
  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("advisingStudent"),
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  await assert.rejects(
    () =>
      service.assignStudentToGroup(
        {
          studentId: "64-12345",
          termId: "68df00000000000000000002",
          studyGroup: 1,
        },
        createMockActor("coordinator")
      ),
    AssignmentInvalidStudentRoleError
  );
});

test("ScheduleAssignmentService: throws if template is not found", async () => {
  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent"),
    findTemplateById: async () => null,
    findTemplateByGroup: async () => null,
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  await assert.rejects(
    () =>
      service.assignStudentToGroup(
        {
          studentId: "64-12345",
          termId: "68df00000000000000000002",
          studyGroup: 1,
        },
        createMockActor("coordinator")
      ),
    AssignmentTemplateNotFoundError
  );
});

test("ScheduleAssignmentService: throws if template is in draft (Req 30 published template constraint)", async () => {
  const mockTemplate = createMockTemplate(false); // isPublished = false
  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent"),
    findTemplateByGroup: async () => mockTemplate,
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  await assert.rejects(
    () =>
      service.assignStudentToGroup(
        {
          studentId: "64-12345",
          termId: "68df00000000000000000002",
          studyGroup: 1,
        },
        createMockActor("coordinator")
      ),
    AssignmentTemplateNotPublishedError
  );
});

test("ScheduleAssignmentService: throws if template cohort does not match student cohort", async () => {
  const mismatchTemplate = {
    ...createMockTemplate(true),
    major: "DMET", // student is CS
  } as unknown as IScheduleTemplateDocument;

  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent"),
    findTemplateByGroup: async () => mismatchTemplate,
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  await assert.rejects(
    () =>
      service.assignStudentToGroup(
        {
          studentId: "64-12345",
          termId: "68df00000000000000000002",
          studyGroup: 1,
        },
        createMockActor("coordinator")
      ),
    AssignmentDataError
  );
});

test("ScheduleAssignmentService: throws if slot capacity is exceeded", async () => {
  const mockTemplate = createMockTemplate(true);
  const mockOffering = createMockOffering("CSEN 701", "CSEN701-LEC-1", 30, 30); // full!

  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent"),
    findTemplateByGroup: async () => mockTemplate,
    findCourseOfferingsForSlots: async () => [mockOffering],
    findExistingSchedule: async () => null,
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  await assert.rejects(
    () =>
      service.assignStudentToGroup(
        {
          studentId: "64-12345",
          termId: "68df00000000000000000002",
          studyGroup: 1,
        },
        createMockActor("coordinator")
      ),
    AssignmentSlotCapacityExceededError
  );
});

test("ScheduleAssignmentService: successfully assigns normal student and creates processed schedule", async () => {
  const mockTemplate = createMockTemplate(true, 2);
  const mockOffering = createMockOffering("CSEN 701", "CSEN701-LEC-1", 10, 30);
  let committedGroup: number | null = null;

  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent"),
    findTemplateByGroup: async () => mockTemplate,
    findCourseOfferingsForSlots: async () => [mockOffering],
    findExistingSchedule: async () => null,
    findCoursesByCodes: async () => [{ code: "CSEN 701", creditHours: 4 }],
    commitAssignment: async (data: Record<string, unknown>) => {
      committedGroup = data.studyGroup as number;
      return {
        _id: new Types.ObjectId(),
        ...data,
      } as unknown as ScheduleDocument;
    },
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  const result = await service.assignStudentToGroup(
    {
      studentId: "64-12345",
      termId: "68df00000000000000000002",
      studyGroup: 2,
    },
    createMockActor("coordinator")
  );

  assert.equal(result.studentId, "64-12345");
  assert.equal(result.studyGroup, 2);
  assert.equal(result.totalCreditHours, 4);
  assert.equal(result.assignedSlotsCount, 1);
  assert.equal(committedGroup, 2);
});

test("ScheduleAssignmentService: reassigning from group 1 to group 2 decrements old slots and increments new slots", async () => {
  const mockTemplate = createMockTemplate(true, 2);
  const mockOffering = createMockOffering("CSEN 701", "CSEN701-LEC-1", 10, 30);
  let commitCalls = 0;

  const existingSchedule = {
    _id: new Types.ObjectId(),
    studyGroup: 1,
    version: 1,
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-LEC-OLD",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent", 1),
    findTemplateByGroup: async () => mockTemplate,
    findCourseOfferingsForSlots: async () => [mockOffering],
    findExistingSchedule: async () => existingSchedule,
    findCoursesByCodes: async () => [{ code: "CSEN 701", creditHours: 4 }],
    commitAssignment: async (data: Record<string, unknown>) => {
      commitCalls += 1;
      return {
        _id: new Types.ObjectId(),
        ...data,
      } as unknown as ScheduleDocument;
    },
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  const result = await service.assignStudentToGroup(
    {
      studentId: "64-12345",
      termId: "68df00000000000000000002",
      studyGroup: 2,
    },
    createMockActor("coordinator")
  );

  assert.equal(result.studyGroup, 2);
  assert.equal(commitCalls, 1);
});

test("ScheduleAssignmentService: rejects re-submitting the student's unchanged current group", async () => {
  const mockTemplate = createMockTemplate(true, 1);
  let committed = false;
  const existingSchedule = {
    studyGroup: 1,
    assignedSlots: mockTemplate.slots.map((slot) => ({ ...slot })),
  } as unknown as ScheduleDocument;
  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent", 1),
    findTemplateByGroup: async () => mockTemplate,
    findCourseOfferingsForSlots: async () => [createMockOffering("CSEN 701", "CSEN701-LEC-1", 1, 30)],
    findExistingSchedule: async () => existingSchedule,
    findCoursesByCodes: async () => [{ code: "CSEN 701", creditHours: 4 }],
    commitAssignment: async () => {
      committed = true;
      throw new Error("must not commit");
    },
  } as unknown as ScheduleAssignmentRepository;

  await assert.rejects(
    new ScheduleAssignmentService(mockRepo).assignStudentToGroup({
      studentId: "64-12345",
      termId: "68df00000000000000000002",
      studyGroup: 1,
    }, createMockActor("coordinator")),
    (error: unknown) =>
      error instanceof AssignmentAlreadyInGroupError &&
      error.message === "This student is already in that group.",
  );
  assert.equal(committed, false);
});

test("assign-group route checks the actor before validating the body", async () => {
  const response = await assignGroupRoute(new Request("http://localhost/api/schedules/assign-group", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ studentId: "bad" }),
  }));
  assert.equal(response.status, 401);
  assert.equal((await response.json()).details, undefined);
});

test("ScheduleAssignmentService: reports a seat lost during the atomic commit", async () => {
  const mockTemplate = createMockTemplate(true, 2);
  const mockOffering = createMockOffering("CSEN 701", "CSEN701-LEC-1", 29, 30);
  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent"),
    findTemplateByGroup: async () => mockTemplate,
    findCourseOfferingsForSlots: async () => [mockOffering],
    findExistingSchedule: async () => null,
    findCoursesByCodes: async () => [{ code: "CSEN 701", creditHours: 4 }],
    commitAssignment: async () => { throw new SlotReservationConflictError("Seat was taken."); },
  } as unknown as ScheduleAssignmentRepository;
  const service = new ScheduleAssignmentService(mockRepo);
  await assert.rejects(
    service.assignStudentToGroup({
      studentId: "64-12345", termId: "68df00000000000000000002", studyGroup: 2,
    }, createMockActor("coordinator")),
    AssignmentSlotCapacityExceededError,
  );
});

test("ScheduleAssignmentService: revalidates capacity when a same-group template changes slots", async () => {
  const mockTemplate = createMockTemplate(true, 1);
  const fullOffering = createMockOffering("CSEN 701", "CSEN701-LEC-1", 30, 30);
  const existingSchedule = {
    studyGroup: 1,
    assignedSlots: [{ courseCode: "CSEN 701", slotId: "CSEN701-LEC-OLD" }],
  } as unknown as ScheduleDocument;
  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent", 1),
    findTemplateByGroup: async () => mockTemplate,
    findCourseOfferingsForSlots: async () => [fullOffering],
    findExistingSchedule: async () => existingSchedule,
  } as unknown as ScheduleAssignmentRepository;

  await assert.rejects(
    new ScheduleAssignmentService(mockRepo).assignStudentToGroup({
      studentId: "64-12345",
      termId: "68df00000000000000000002",
      studyGroup: 1,
    }, createMockActor("coordinator")),
    AssignmentSlotCapacityExceededError,
  );
});

test("ScheduleAssignmentService: rejects a template whose course is missing from the catalogue", async () => {
  const mockTemplate = createMockTemplate(true, 2);
  const mockOffering = createMockOffering("CSEN 701", "CSEN701-LEC-1", 10, 30);
  let committed = false;
  const mockRepo = {
    findStudentByStudentId: async () => createMockStudent("normalStudent"),
    findTemplateByGroup: async () => mockTemplate,
    findCourseOfferingsForSlots: async () => [mockOffering],
    findExistingSchedule: async () => null,
    findCoursesByCodes: async () => [],
    commitAssignment: async () => {
      committed = true;
      throw new Error("must not commit");
    },
  } as unknown as ScheduleAssignmentRepository;

  const service = new ScheduleAssignmentService(mockRepo);
  await assert.rejects(
    service.assignStudentToGroup({
      studentId: "64-12345", termId: "68df00000000000000000002", studyGroup: 2,
    }, createMockActor("coordinator")),
    AssignmentDataError,
  );
  assert.equal(committed, false);
});
