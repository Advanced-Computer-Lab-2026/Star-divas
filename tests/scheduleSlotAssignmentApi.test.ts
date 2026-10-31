import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import { POST as assignSlotsRoute } from "@/app/api/schedules/advising/assign-slots/route";
import {
  scheduleSlotAssignmentService,
  SlotAssignmentAuthorizationError,
  SlotAssignmentNotFoundError,
  SlotAssignmentClashError,
  SlotAssignmentCapacityError,
} from "@/services/scheduleSlotAssignment.service";

test("API POST /api/schedules/advising/assign-slots: returns 401 when unauthenticated", async () => {
  const req = new Request("http://localhost:3000/api/schedules/advising/assign-slots", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      courseCode: "CSEN 701",
      slotIds: ["CSEN701-L-G1"],
    }),
  });
  const res = await assignSlotsRoute(req);
  assert.equal(res.status, 401);
  const json = await res.json();
  assert.equal(json.error, "Authentication required");
});

test("API POST /api/schedules/advising/assign-slots: returns 400 on malformed JSON for authorized staff", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/assign-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "not-json",
    });
    const res = await assignSlotsRoute(req);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.error, "Invalid JSON payload in request body");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/assign-slots: returns 400 on validation failure", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/assign-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
      }),
    });
    const res = await assignSlotsRoute(req);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.error, "Validation failed");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/assign-slots: maps authorization error to 403", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {
    throw new SlotAssignmentAuthorizationError();
  };

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/assign-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      }),
    });
    const res = await assignSlotsRoute(req);
    assert.equal(res.status, 403);
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/assign-slots: maps not found error to 404", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const original = scheduleSlotAssignmentService.assignCourseSlots;
  scheduleSlotAssignmentService.assignCourseSlots = async () => {
    throw new SlotAssignmentNotFoundError("Student not found");
  };

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/assign-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      }),
    });
    const res = await assignSlotsRoute(req);
    assert.equal(res.status, 404);
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.assignCourseSlots = original;
  }
});

test("API POST /api/schedules/advising/assign-slots: maps timetable clash to 409", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const original = scheduleSlotAssignmentService.assignCourseSlots;
  scheduleSlotAssignmentService.assignCourseSlots = async () => {
    throw new SlotAssignmentClashError("Timetable clash detected");
  };

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/assign-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      }),
    });
    const res = await assignSlotsRoute(req);
    assert.equal(res.status, 409);
    const json = await res.json();
    assert.equal(json.error, "Timetable clash detected");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.assignCourseSlots = original;
  }
});

test("API POST /api/schedules/advising/assign-slots: maps capacity error to 409", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const original = scheduleSlotAssignmentService.assignCourseSlots;
  scheduleSlotAssignmentService.assignCourseSlots = async () => {
    throw new SlotAssignmentCapacityError("Slot has no remaining capacity");
  };

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/assign-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      }),
    });
    const res = await assignSlotsRoute(req);
    assert.equal(res.status, 409);
    const json = await res.json();
    assert.equal(json.error, "Slot has no remaining capacity");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.assignCourseSlots = original;
  }
});

test("API POST /api/schedules/advising/assign-slots: returns 200 with result on success", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const original = scheduleSlotAssignmentService.assignCourseSlots;
  const mockResult = {
    scheduleId: new Types.ObjectId().toString(),
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-L-G1",
        type: "lecture" as const,
        day: "Saturday" as const,
        startTime: "08:15",
        endTime: "09:45",
        room: "H1",
      },
    ],
    totalCreditHours: 6,
    scheduleStatus: "draft" as const,
    version: 1,
  };

  scheduleSlotAssignmentService.assignCourseSlots = async () => mockResult;

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/assign-slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotIds: ["CSEN701-L-G1"],
      }),
    });
    const res = await assignSlotsRoute(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.data.courseCode, "CSEN 701");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.assignCourseSlots = original;
  }
});
