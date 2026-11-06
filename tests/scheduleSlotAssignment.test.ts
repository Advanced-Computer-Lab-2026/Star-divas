import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import { assignCourseSlotsSchema, changeAssignedSlotSchema, removeAssignedSlotSchema } from "@/validators/scheduleSlot.validator";
import {
  ScheduleSlotAssignmentService,
  SlotAssignmentAuthenticationError,
  SlotAssignmentAuthorizationError,
  SlotAssignmentNotFoundError,
  SlotAssignmentStudentRoleError,
  SlotAssignmentDeadlineError,
  SlotAssignmentValidationError,
  SlotAssignmentConflictError,
  SlotAssignmentClashError,
  SlotAssignmentCapacityError,
} from "@/services/scheduleSlotAssignment.service";
import {
  ScheduleSlotAssignmentRepository,
  SlotReservationConflictError,
} from "@/repositories/scheduleSlotAssignment.repository";
import type { IUserDocument } from "@/models/User";
import type { ITermDocument } from "@/models/Term";
import type { ICourseOfferingDocument } from "@/models/CourseOffering";
import type { ICourseDocument } from "@/models/Course";
import type { ScheduleDocument } from "@/models/Schedule";

function createMockActor(role: string, overrides: Partial<IUserDocument> = {}): IUserDocument {
  return {
    _id: new Types.ObjectId(),
    fullName: "Staff Member",
    email: `${role}@guc.edu.eg`,
    role,
    accountStatus: "active",
    inAdvisingSystem: true,
    ...overrides,
  } as unknown as IUserDocument;
}

function createMockStudent(
  role: "normalStudent" | "advisingStudent" = "advisingStudent",
  accountStatus: "active" | "inactive" = "active"
): IUserDocument {
  return {
    _id: new Types.ObjectId(),
    studentId: "64-10001",
    fullName: "Salma Hassan",
    email: "salma.hassan@student.guc.edu.eg",
    role,
    accountStatus,
    major: "CS",
    currentSemester: 7,
    workflowStatus: "draft",
  } as unknown as IUserDocument;
}

function createMockTerm(overrides: Partial<ITermDocument> = {}): ITermDocument {
  const tomorrow = new Date(Date.now() + 86400000 * 5);
  return {
    _id: new Types.ObjectId("6ae4beb7e943ef3b1b133976"),
    academicYear: "2026/2027",
    season: "Winter",
    termStart: new Date("2026-10-01"),
    termEnd: new Date("2027-01-31"),
    teachingStart: new Date("2026-10-01"),
    teachingEnd: new Date("2027-01-15"),
    advisingDeadline: tomorrow,
    swapDeadline: tomorrow,
    ...overrides,
  } as unknown as ITermDocument;
}

function createMockOffering(
  isPublished = true,
  overrides: Record<string, unknown> = {}
): ICourseOfferingDocument {
  return {
    _id: new Types.ObjectId(),
    term: new Types.ObjectId("6ae4beb7e943ef3b1b133976"),
    courseCode: "CSEN 701",
    academicYear: "2026/2027",
    season: "Winter",
    isPublished,
    slots: [
      {
        slotId: "CSEN701-L-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
        maxCapacity: 30,
        assignedCount: 5,
        remainingCapacity: 25,
      },
      {
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        groupNumber: 1,
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
        maxCapacity: 30,
        assignedCount: 5,
        remainingCapacity: 25,
      },
      {
        slotId: "CSEN701-B-G1",
        type: "lab",
        groupNumber: 1,
        day: "Saturday",
        startTime: "12:00",
        endTime: "13:30",
        room: "C6.101",
        maxCapacity: 30,
        assignedCount: 5,
        remainingCapacity: 25,
      },
      {
        slotId: "CSEN701-L-G2",
        type: "lecture",
        groupNumber: 2,
        day: "Sunday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
        maxCapacity: 30,
        assignedCount: 30,
        remainingCapacity: 0,
      },
    ],
    ...overrides,
  } as unknown as ICourseOfferingDocument;
}

function createMockCourse(): ICourseDocument {
  return {
    _id: new Types.ObjectId(),
    code: "CSEN 701",
    title: "Computer System Architecture",
    creditHours: 6,
    lectureHours: 2,
    tutorialHours: 2,
    labHours: 2,
    totalHours: 6,
    faculty: "MET",
  } as unknown as ICourseDocument;
}

// -----------------------------------------------------------------------------
// Validation Schema Tests
// -----------------------------------------------------------------------------
test("assignCourseSlotsSchema: accepts valid payload", () => {
  const result = assignCourseSlotsSchema.safeParse({
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    slotIds: ["CSEN701-L-G1", "CSEN701-T-G1", "CSEN701-B-G1"],
  });
  assert.equal(result.success, true);
});

test("assignCourseSlotsSchema: rejects invalid student ID", () => {
  const result = assignCourseSlotsSchema.safeParse({
    studentId: "invalid-id",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    slotIds: ["CSEN701-L-G1"],
  });
  assert.equal(result.success, false);
});

test("assignCourseSlotsSchema: rejects invalid term ID format", () => {
  const result = assignCourseSlotsSchema.safeParse({
    studentId: "64-10001",
    termId: "short-id",
    courseCode: "CSEN 701",
    slotIds: ["CSEN701-L-G1"],
  });
  assert.equal(result.success, false);
});

test("assignCourseSlotsSchema: rejects empty slotIds array", () => {
  const result = assignCourseSlotsSchema.safeParse({
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    slotIds: [],
  });
  assert.equal(result.success, false);
});

test("assignCourseSlotsSchema: rejects duplicate slotIds", () => {
  const result = assignCourseSlotsSchema.safeParse({
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    slotIds: ["CSEN701-L-G1", "CSEN701-L-G1"],
  });
  assert.equal(result.success, false);
});

// -----------------------------------------------------------------------------
// Service Authorization Tests
// -----------------------------------------------------------------------------
test("requirements 31 and 76–82 reject Administrator access to every advising schedule mutation", async () => {
  const service = new ScheduleSlotAssignmentService({} as ScheduleSlotAssignmentRepository);
  const admin = createMockActor("administrator");
  const input = { studentId: "64-10001", termId: "6ae4beb7e943ef3b1b133976" };
  const mutations = [
    () => service.assignCourseSlots({ ...input, courseCode: "CSEN 701", slotIds: ["L1"] }, admin),
    () => service.changeAssignedSlot(admin, { ...input, courseCode: "CSEN 701", oldSlotId: "L1", newSlotId: "L2" }),
    () => service.removeAssignedSlot(admin, { ...input, courseCode: "CSEN 701", slotId: "L1" }),
    () => service.markReadyForReview(admin, input),
    () => service.processSchedule(admin, input),
    () => service.reopenSchedule(admin, { ...input, reason: "Read-only regression check" }),
  ];
  for (const mutate of mutations) await assert.rejects(mutate, SlotAssignmentAuthorizationError);
});

test("Requirement 76: throws on missing actor (401)", async () => {
  const service = new ScheduleSlotAssignmentService({} as ScheduleSlotAssignmentRepository);
  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      null
    ),
    SlotAssignmentAuthenticationError
  );
});

test("Requirement 76: throws on inactive actor (401)", async () => {
  const service = new ScheduleSlotAssignmentService({} as ScheduleSlotAssignmentRepository);
  const inactiveStaff = createMockActor("coordinator", { accountStatus: "inactive" });
  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      inactiveStaff
    ),
    SlotAssignmentAuthenticationError
  );
});

test("Requirement 76: throws on student roles (403)", async () => {
  const service = new ScheduleSlotAssignmentService({} as ScheduleSlotAssignmentRepository);
  const student = createMockActor("advisingStudent");
  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      student
    ),
    SlotAssignmentAuthorizationError
  );
});

test("Requirement 76: throws on removed advisor (403)", async () => {
  const service = new ScheduleSlotAssignmentService({} as ScheduleSlotAssignmentRepository);
  const removedAdvisor = createMockActor("advisor", { inAdvisingSystem: false });
  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      removedAdvisor
    ),
    SlotAssignmentAuthorizationError
  );
});

// -----------------------------------------------------------------------------
// Service Business Rule Tests
// -----------------------------------------------------------------------------
test("Requirement 76: throws if student is not found (404)", async () => {
  const mockRepo = {
    findStudent: async () => null,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      staff
    ),
    SlotAssignmentNotFoundError
  );
});

test("Requirement 76: throws if student is a normal student (400)", async () => {
  const mockRepo = {
    findStudent: async () => createMockStudent("normalStudent"),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      staff
    ),
    SlotAssignmentStudentRoleError
  );
});

test("Requirement 76: throws if student account is inactive (400)", async () => {
  const mockRepo = {
    findStudent: async () => createMockStudent("advisingStudent", "inactive"),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      staff
    ),
    SlotAssignmentStudentRoleError
  );
});

test("Requirement 76: throws if advising deadline has passed (400)", async () => {
  const pastDate = new Date("2026-09-01T00:00:00Z");
  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm({ advisingDeadline: pastDate }),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      staff
    ),
    SlotAssignmentDeadlineError
  );
});

test("Requirement 76: throws if course offering is unpublished (409)", async () => {
  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => createMockOffering(false),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      staff
    ),
    SlotAssignmentConflictError
  );
});

test("Requirement 76: throws if slot does not belong to offering (400)", async () => {
  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => createMockOffering(true),
    findCourse: async () => createMockCourse(),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["UNKNOWN-SLOT-ID"],
      },
      staff
    ),
    SlotAssignmentValidationError
  );
});

test("Requirement 76: throws if multiple slots of same component type are selected (400)", async () => {
  const offering = createMockOffering(true);
  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  // Select both Group 1 lecture and Group 2 lecture
  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1", "CSEN701-L-G2"],
      },
      staff
    ),
    SlotAssignmentValidationError
  );
});

test("Requirement 76: throws if course offering has missing required component type (400)", async () => {
  // Offering has lecture, tutorial, lab; but user only selects lecture
  const offering = createMockOffering(true);
  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      },
      staff
    ),
    SlotAssignmentValidationError
  );
});

test("Requirement 76: throws if selected slots clash internally on same day and time (409)", async () => {
  // Offering where lecture and tutorial are set to overlapping times on Saturday
  const clashingOffering = {
    ...createMockOffering(true),
    slots: [
      {
        slotId: "CSEN701-L-G1",
        type: "lecture",
        groupNumber: 1,
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
      {
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        groupNumber: 1,
        day: "Saturday",
        startTime: "09:00", // overlaps with 08:15-09:45
        endTime: "10:30",
        room: "C6.201",
        maxCapacity: 30,
        assignedCount: 0,
        remainingCapacity: 30,
      },
    ],
  } as unknown as ICourseOfferingDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => clashingOffering,
    findCourse: async () => createMockCourse(),
    findSchedule: async () => null,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1", "CSEN701-T-G1"],
      },
      staff
    ),
    SlotAssignmentClashError
  );
});

test("Requirement 76: throws if slot clashes with student's existing schedule (409)", async () => {
  const offering = createMockOffering(true);
  const existingSchedule = {
    status: "draft",
    assignedSlots: [
      {
        courseCode: "MATH 301",
        slotId: "MATH301-L1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45", // Clashes with CSEN701-L-G1 (Saturday 08:15-09:45)
        room: "H2",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1", "CSEN701-T-G1", "CSEN701-B-G1"],
      },
      staff
    ),
    SlotAssignmentClashError
  );
});

test("Requirement 76: throws if course is already assigned in student's schedule (409)", async () => {
  const offering = createMockOffering(true);
  const existingSchedule = {
    status: "draft",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Sunday",
        startTime: "14:00",
        endTime: "15:30",
        room: "H1",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1", "CSEN701-T-G1", "CSEN701-B-G1"],
      },
      staff
    ),
    SlotAssignmentConflictError
  );
});

test("Requirement 76: throws if existing schedule is processed (409)", async () => {
  const offering = createMockOffering(true);
  const existingSchedule = {
    status: "processed",
    assignedSlots: [],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1", "CSEN701-T-G1", "CSEN701-B-G1"],
      },
      staff
    ),
    SlotAssignmentConflictError
  );
});

test("Requirement 76: throws if existing schedule is readyForStudentReview (409)", async () => {
  const offering = createMockOffering(true);
  const existingSchedule = {
    status: "readyForStudentReview",
    assignedSlots: [],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1", "CSEN701-T-G1", "CSEN701-B-G1"],
      },
      staff
    ),
    SlotAssignmentConflictError
  );
});

test("Requirement 76: throws if selected slot has 0 remaining capacity (409)", async () => {
  const offering = createMockOffering(true);
  // Group 2 lecture has remainingCapacity = 0
  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
    findSchedule: async () => null,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G2", "CSEN701-T-G1", "CSEN701-B-G1"],
      },
      staff
    ),
    SlotAssignmentCapacityError
  );
});

test("Requirement 76: handles atomic seat reservation conflict from repository commit (409)", async () => {
  const offering = createMockOffering(true);
  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
    findSchedule: async () => null,
    commitAssignSlots: async () => {
      throw new SlotReservationConflictError("Slot 'CSEN701-L-G1' no longer has an available seat.");
    },
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.assignCourseSlots(
      {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1", "CSEN701-T-G1", "CSEN701-B-G1"],
      },
      staff
    ),
    SlotAssignmentCapacityError
  );
});

test("Requirement 76: successfully assigns slots and returns result", async () => {
  const offering = createMockOffering(true);
  const mockScheduleDoc = {
    _id: new Types.ObjectId(),
    studentId: "64-10001",
    term: new Types.ObjectId("6ae4beb7e943ef3b1b133976"),
    academicYear: "2026/2027",
    season: "Winter",
    status: "draft",
    version: 1,
    totalCreditHours: 6,
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
      },
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
      },
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-B-G1",
        type: "lab",
        day: "Saturday",
        startTime: "12:00",
        endTime: "13:30",
        room: "C6.101",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findCourse: async () => createMockCourse(),
    findSchedule: async () => null,
    commitAssignSlots: async () => mockScheduleDoc,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor"); // active advisor

  const result = await service.assignCourseSlots(
    {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      courseCode: "CSEN 701",
      slotIds: ["CSEN701-L-G1", "CSEN701-T-G1", "CSEN701-B-G1"],
    },
    staff
  );

  assert.equal(result.studentId, "64-10001");
  assert.equal(result.courseCode, "CSEN 701");
  assert.equal(result.assignedSlots.length, 3);
  assert.equal(result.totalCreditHours, 6);
  assert.equal(result.scheduleStatus, "draft");
});

// =============================================================================
// REQUIREMENT 77: CHANGE ASSIGNED SLOT TESTS
// =============================================================================

test("changeAssignedSlotSchema: accepts valid payload", () => {
  const result = changeAssignedSlotSchema.safeParse({
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    oldSlotId: "CSEN701-T-G1",
    newSlotId: "CSEN701-T-G2",
  });
  assert.equal(result.success, true);
});

test("changeAssignedSlotSchema: rejects when newSlotId equals oldSlotId", () => {
  const result = changeAssignedSlotSchema.safeParse({
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    oldSlotId: "CSEN701-T-G1",
    newSlotId: "CSEN701-T-G1",
  });
  assert.equal(result.success, false);
});

test("changeAssignedSlot: rejects unassigned old slot", async () => {
  const offering = createMockOffering(true, {
    slots: [
      {
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
        maxCapacity: 25,
        remainingCapacity: 10,
      },
      {
        slotId: "CSEN701-T-G2",
        type: "tutorial",
        day: "Tuesday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.202",
        maxCapacity: 25,
        remainingCapacity: 5,
      },
    ],
  });

  const existingSchedule = {
    studentId: "64-10001",
    assignedSlots: [], // empty schedule
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  await assert.rejects(
    async () => {
      await service.changeAssignedSlot(staff, {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        oldSlotId: "CSEN701-T-G1",
        newSlotId: "CSEN701-T-G2",
      });
    },
    (err: Error) => {
      assert(err instanceof SlotAssignmentValidationError);
      assert(err.message.includes("is not currently assigned"));
      return true;
    }
  );
});

test("changeAssignedSlot: rejects changing between incompatible component types (e.g. tutorial to lecture)", async () => {
  const offering = createMockOffering(true, {
    slots: [
      {
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
        maxCapacity: 25,
        remainingCapacity: 10,
      },
      {
        slotId: "CSEN701-L-G2",
        type: "lecture",
        day: "Tuesday",
        startTime: "10:00",
        endTime: "11:30",
        room: "H1",
        maxCapacity: 100,
        remainingCapacity: 20,
      },
    ],
  });

  const existingSchedule = {
    studentId: "64-10001",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    async () => {
      await service.changeAssignedSlot(staff, {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        oldSlotId: "CSEN701-T-G1",
        newSlotId: "CSEN701-L-G2",
      });
    },
    (err: Error) => {
      assert(err instanceof SlotAssignmentValidationError);
      assert(err.message.includes("Cannot change a tutorial slot to a lecture slot"));
      return true;
    }
  );
});

test("changeAssignedSlot: rejects new slot with zero capacity", async () => {
  const offering = createMockOffering(true, {
    slots: [
      {
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
        maxCapacity: 25,
        remainingCapacity: 10,
      },
      {
        slotId: "CSEN701-T-G2",
        type: "tutorial",
        day: "Tuesday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.202",
        maxCapacity: 25,
        remainingCapacity: 0, // full!
      },
    ],
  });

  const existingSchedule = {
    studentId: "64-10001",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  await assert.rejects(
    async () => {
      await service.changeAssignedSlot(staff, {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        oldSlotId: "CSEN701-T-G1",
        newSlotId: "CSEN701-T-G2",
      });
    },
    (err: Error) => {
      assert(err instanceof SlotAssignmentCapacityError);
      assert(err.message.includes("no remaining capacity"));
      return true;
    }
  );
});

test("changeAssignedSlot: rejects new slot that clashes with another course", async () => {
  const offering = createMockOffering(true, {
    slots: [
      {
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
        maxCapacity: 25,
        remainingCapacity: 10,
      },
      {
        slotId: "CSEN701-T-G2",
        type: "tutorial",
        day: "Monday",
        startTime: "08:30",
        endTime: "10:00",
        room: "C6.202",
        maxCapacity: 25,
        remainingCapacity: 5,
      },
    ],
  });

  const existingSchedule = {
    studentId: "64-10001",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
      },
      {
        courseCode: "CSEN 702",
        slotId: "CSEN702-L-G1",
        type: "lecture",
        day: "Monday",
        startTime: "08:30",
        endTime: "10:00", // overlaps CSEN701-T-G2!
        room: "H2",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  await assert.rejects(
    async () => {
      await service.changeAssignedSlot(staff, {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        oldSlotId: "CSEN701-T-G1",
        newSlotId: "CSEN701-T-G2",
      });
    },
    (err: Error) => {
      assert(err instanceof SlotAssignmentClashError);
      assert(err.message.includes("clashes with existing schedule slot"));
      return true;
    }
  );
});

test("changeAssignedSlot: successfully updates slot atomically", async () => {
  const offering = createMockOffering(true, {
    slots: [
      {
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
        maxCapacity: 25,
        remainingCapacity: 10,
      },
      {
        slotId: "CSEN701-T-G2",
        type: "tutorial",
        day: "Tuesday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.202",
        maxCapacity: 25,
        remainingCapacity: 5,
      },
    ],
  });

  const existingSchedule = {
    studentId: "64-10001",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
      },
    ],
  } as unknown as ScheduleDocument;

  const updatedScheduleDoc = {
    _id: new Types.ObjectId(),
    studentId: "64-10001",
    term: new Types.ObjectId("6ae4beb7e943ef3b1b133976"),
    status: "draft",
    totalCreditHours: 6,
    version: 2,
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G2",
        type: "tutorial",
        day: "Tuesday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.202",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findCourseOffering: async () => offering,
    findSchedule: async () => existingSchedule,
    commitChangeSlot: async () => updatedScheduleDoc,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  const result = await service.changeAssignedSlot(staff, {
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    oldSlotId: "CSEN701-T-G1",
    newSlotId: "CSEN701-T-G2",
  });

  assert.equal(result.studentId, "64-10001");
  assert.equal(result.oldSlotId, "CSEN701-T-G1");
  assert.equal(result.newSlot.slotId, "CSEN701-T-G2");
  assert.equal(result.assignedSlots[0].slotId, "CSEN701-T-G2");
  assert.equal(result.scheduleStatus, "draft");
});


// =============================================================================
// REQUIREMENT 78: REMOVE ASSIGNED SLOT TESTS
// =============================================================================

test("removeAssignedSlotSchema: accepts valid payload", () => {
  const result = removeAssignedSlotSchema.safeParse({
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    slotId: "CSEN701-T-G1",
  });
  assert.equal(result.success, true);
});

test("removeAssignedSlotSchema: rejects empty slotId", () => {
  const result = removeAssignedSlotSchema.safeParse({
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    slotId: "   ",
  });
  assert.equal(result.success, false);
});

test("removeAssignedSlot: rejects when slot is not currently assigned", async () => {
  const existingSchedule = {
    studentId: "64-10001",
    assignedSlots: [], // empty schedule
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => existingSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  await assert.rejects(
    async () => {
      await service.removeAssignedSlot(staff, {
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
      });
    },
    (err: Error) => {
      assert(err instanceof SlotAssignmentValidationError);
      assert(err.message.includes("is not currently assigned"));
      return true;
    }
  );
});

test("removeAssignedSlot: successfully removes slot and updates schedule", async () => {
  const existingSchedule = {
    studentId: "64-10001",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Saturday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
      },
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
      },
    ],
  } as unknown as ScheduleDocument;

  const updatedScheduleDoc = {
    _id: new Types.ObjectId(),
    studentId: "64-10001",
    term: new Types.ObjectId("6ae4beb7e943ef3b1b133976"),
    status: "draft",
    totalCreditHours: 6,
    version: 2,
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => existingSchedule,
    commitRemoveSlot: async () => updatedScheduleDoc,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  const result = await service.removeAssignedSlot(staff, {
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    slotId: "CSEN701-T-G1",
  });

  assert.equal(result.studentId, "64-10001");
  assert.equal(result.removedSlotId, "CSEN701-T-G1");
  assert.equal(result.assignedSlots.length, 1);
  assert.equal(result.assignedSlots[0].slotId, "CSEN701-L-G1");
});


// ==========================================
// Requirement 80 Unit Tests: Mark Ready for Student Review
// ==========================================

test("Requirement 80: successfully marks a completed and valid draft schedule as readyForStudentReview", async () => {
  const existingSchedule = {
    _id: "6ae4beb7e943ef3b1b133999",
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "draft",
    version: 1,
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
      },
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Sunday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
      },
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-B-G1",
        type: "lab",
        day: "Tuesday",
        startTime: "11:45",
        endTime: "13:15",
        room: "C6.101",
      },
    ],
  } as unknown as ScheduleDocument;

  const offering = createMockOffering(true);

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => existingSchedule,
    findCourseOffering: async () => offering,
    findCoursesByCodes: async () => [{ code: "CSEN 701", creditHours: 4 }],
    commitMarkReadyForReview: async (input: { studentId: string; termId: string; totalCreditHours: number }) => ({
      scheduleId: "6ae4beb7e943ef3b1b133999",
      studentId: input.studentId,
      termId: input.termId,
      status: "readyForStudentReview" as const,
      version: 2,
      totalCreditHours: input.totalCreditHours,
    }),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  const result = await service.markReadyForReview(staff, {
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
  });

  assert.equal(result.studentId, "64-10001");
  assert.equal(result.status, "readyForStudentReview");
  assert.equal(result.version, 2);
  assert.equal(result.totalCreditHours, 4);
});

test("Requirement 80: throws if actor is unauthorized (student role)", async () => {
  const service = new ScheduleSlotAssignmentService({} as ScheduleSlotAssignmentRepository);
  const studentActor = createMockActor("normalStudent");

  await assert.rejects(
    service.markReadyForReview(studentActor, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentAuthorizationError
  );
});

test("Requirement 80: throws if target student is not an advising student", async () => {
  const normalStudent = { ...createMockStudent(), role: "normalStudent" };
  const mockRepo = {
    findStudent: async () => normalStudent,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.markReadyForReview(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentStudentRoleError
  );
});

test("Requirement 80: throws if advising deadline has passed", async () => {
  const passedTerm = {
    ...createMockTerm(),
    advisingDeadline: new Date(Date.now() - 100000000), // In the past
  };

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => passedTerm,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.markReadyForReview(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentDeadlineError
  );
});

test("Requirement 80: throws if schedule has empty assigned slots", async () => {
  const emptySchedule = {
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "draft",
    assignedSlots: [],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => emptySchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.markReadyForReview(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentValidationError
  );
});

test("Requirement 80: throws if a course is missing a required component type from published offering", async () => {
  // Offering has lecture, tutorial, lab; but schedule only has lecture and tutorial
  const partialSchedule = {
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "draft",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
      },
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Sunday",
        startTime: "10:00",
        endTime: "11:30",
      },
    ],
  } as unknown as ScheduleDocument;

  const offering = createMockOffering(true);

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => partialSchedule,
    findCourseOffering: async () => offering,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.markReadyForReview(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentValidationError
  );
});

test("Requirement 80: throws if timetable clash exists between assigned slots", async () => {
  // Assigned slots on same day and overlapping time
  const clashingSchedule = {
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "draft",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
      },
      {
        courseCode: "CSEN 702",
        slotId: "CSEN702-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "09:00", // Overlaps with 08:15-09:45
        endTime: "10:30",
      },
    ],
  } as unknown as ScheduleDocument;

  const offering1 = {
    isPublished: true,
    slots: [{ slotId: "CSEN701-L-G1", type: "lecture" }],
  };
  const offering2 = {
    isPublished: true,
    slots: [{ slotId: "CSEN702-L-G1", type: "lecture" }],
  };

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => clashingSchedule,
    findCourseOffering: async (_t: string, code: string) => code === "CSEN 701" ? offering1 : offering2,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.markReadyForReview(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentClashError
  );
});


// ==========================================
// Requirement 81 Unit Tests: Process Schedule
// ==========================================

test("Requirement 81: successfully processes and finalizes a valid advising schedule", async () => {
  const readySchedule = {
    _id: "6ae4beb7e943ef3b1b133999",
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "readyForStudentReview",
    version: 2,
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
      },
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
        type: "tutorial",
        day: "Sunday",
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.201",
      },
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-B-G1",
        type: "lab",
        day: "Tuesday",
        startTime: "11:45",
        endTime: "13:15",
        room: "C6.101",
      },
    ],
  } as unknown as ScheduleDocument;

  const offering = createMockOffering(true);

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => readySchedule,
    findCourseOffering: async () => offering,
    findCoursesByCodes: async () => [{ code: "CSEN 701", creditHours: 4 }],
    findBlockingRequests: async () => ({
      pendingSlotChangesCount: 0,
      unresolvedExtraHoursCount: 0,
    }),
    commitProcessSchedule: async (input: { studentId: string; termId: string; totalCreditHours: number }) => ({
      scheduleId: "6ae4beb7e943ef3b1b133999",
      studentId: input.studentId,
      termId: input.termId,
      status: "processed" as const,
      version: 3,
      totalCreditHours: input.totalCreditHours,
    }),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  const result = await service.processSchedule(staff, {
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
  });

  assert.equal(result.studentId, "64-10001");
  assert.equal(result.status, "processed");
  assert.equal(result.version, 3);
  assert.equal(result.totalCreditHours, 4);
});

test("Requirement 81: blocks processing while slot-change requests are pending", async () => {
  const readySchedule = {
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "readyForStudentReview",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => readySchedule,
    findBlockingRequests: async () => ({
      pendingSlotChangesCount: 1, // Pending slot change!
      unresolvedExtraHoursCount: 0,
    }),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  await assert.rejects(
    service.processSchedule(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentValidationError
  );
});

test("Requirement 81: blocks processing while extra-hours approval or payment choice is unresolved", async () => {
  const readySchedule = {
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "readyForStudentReview",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => readySchedule,
    findBlockingRequests: async () => ({
      pendingSlotChangesCount: 0,
      unresolvedExtraHoursCount: 1, // Unresolved extra-hours!
    }),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.processSchedule(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentValidationError
  );
});

test("Requirement 81: throws if schedule is already processed", async () => {
  const processedSchedule = {
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "processed",
    assignedSlots: [{ slotId: "CSEN701-L-G1" }],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => processedSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.processSchedule(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentValidationError
  );
});

test("Requirement 81: throws if actor is student role", async () => {
  const service = new ScheduleSlotAssignmentService({} as ScheduleSlotAssignmentRepository);
  const student = createMockActor("advisingStudent");

  await assert.rejects(
    service.processSchedule(student, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
    SlotAssignmentAuthorizationError
  );
});


// ==========================================
// Requirement 82 Unit Tests: Reopen Schedule
// ==========================================

test("Requirement 82: successfully reopens a processed advising schedule with a valid reason", async () => {
  const processedSchedule = {
    _id: "6ae4beb7e943ef3b1b133999",
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "processed",
    version: 3,
    totalCreditHours: 4,
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture",
        day: "Saturday",
        startTime: "08:15",
        endTime: "09:45",
      },
    ],
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => processedSchedule,
    commitReopenSchedule: async (input: { studentId: string; termId: string; reason: string }) => ({
      scheduleId: "6ae4beb7e943ef3b1b133999",
      studentId: input.studentId,
      termId: input.termId,
      status: "reopened" as const,
      version: 4,
      reopenReason: input.reason,
      totalCreditHours: 4,
    }),
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  const result = await service.reopenSchedule(staff, {
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    reason: "Student submitted prerequisite waiver approved by dean",
  });

  assert.equal(result.studentId, "64-10001");
  assert.equal(result.status, "reopened");
  assert.equal(result.version, 4);
  assert.equal(result.reopenReason, "Student submitted prerequisite waiver approved by dean");
});

test("Requirement 82: throws if reason is missing or empty", async () => {
  const processedSchedule = {
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "processed",
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => processedSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.reopenSchedule(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      reason: "   ",
    }),
    SlotAssignmentValidationError
  );
});

test("Requirement 82: throws if schedule is not in processed status", async () => {
  const draftSchedule = {
    studentId: "64-10001",
    term: "6ae4beb7e943ef3b1b133976",
    status: "readyForStudentReview",
  } as unknown as ScheduleDocument;

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => createMockTerm(),
    findSchedule: async () => draftSchedule,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("coordinator");

  await assert.rejects(
    service.reopenSchedule(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      reason: "Needs modification",
    }),
    SlotAssignmentValidationError
  );
});

test("Requirement 82: throws if actor is student role", async () => {
  const service = new ScheduleSlotAssignmentService({} as ScheduleSlotAssignmentRepository);
  const student = createMockActor("normalStudent");

  await assert.rejects(
    service.reopenSchedule(student, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      reason: "Student attempting to reopen",
    }),
    SlotAssignmentAuthorizationError
  );
});

test("Requirement 82: throws if advising deadline has passed", async () => {
  const passedTerm = {
    ...createMockTerm(),
    advisingDeadline: new Date(Date.now() - 100000000),
  };

  const mockRepo = {
    findStudent: async () => createMockStudent(),
    findTerm: async () => passedTerm,
  } as unknown as ScheduleSlotAssignmentRepository;

  const service = new ScheduleSlotAssignmentService(mockRepo);
  const staff = createMockActor("advisor");

  await assert.rejects(
    service.reopenSchedule(staff, {
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      reason: "Late reopen attempt",
    }),
    SlotAssignmentDeadlineError
  );
});
