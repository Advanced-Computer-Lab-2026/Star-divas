import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import { POST as assignSlotsRoute } from "@/app/api/schedules/advising/assign-slots/route";
import { POST as changeSlotRoute } from "@/app/api/schedules/advising/change-slot/route";
import { POST as removeSlotRoute } from "@/app/api/schedules/advising/remove-slot/route";
import { POST as readyForReviewRoute } from "@/app/api/schedules/advising/ready-for-review/route";
import { POST as processRoute } from "@/app/api/schedules/advising/process/route";
import { POST as reopenRoute } from "@/app/api/schedules/advising/reopen/route";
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


// =============================================================================
// REQUIREMENT 77: CHANGE ASSIGNED SLOT API TESTS
// =============================================================================

test("API POST /api/schedules/advising/change-slot: returns 401 when unauthenticated", async () => {
  const req = new Request("http://localhost:3000/api/schedules/advising/change-slot", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      courseCode: "CSEN 701",
      oldSlotId: "CSEN701-T-G1",
      newSlotId: "CSEN701-T-G2",
    }),
  });
  const res = await changeSlotRoute(req);
  assert.equal(res.status, 401);
  const json = await res.json();
  assert.equal(json.error, "Authentication required");
});

test("API POST /api/schedules/advising/change-slot: returns 400 when newSlotId equals oldSlotId", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/change-slot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        oldSlotId: "CSEN701-T-G1",
        newSlotId: "CSEN701-T-G1",
      }),
    });
    const res = await changeSlotRoute(req);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.error, "Validation failed");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/change-slot: returns 409 when slot clashes", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  const original = scheduleSlotAssignmentService.changeAssignedSlot;
  scheduleSlotAssignmentService.authorizeStaff = () => {};
  scheduleSlotAssignmentService.changeAssignedSlot = async () => {
    throw new SlotAssignmentClashError("Slot clashes with student's schedule");
  };

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/change-slot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        oldSlotId: "CSEN701-T-G1",
        newSlotId: "CSEN701-T-G2",
      }),
    });
    const res = await changeSlotRoute(req);
    assert.equal(res.status, 409);
    const json = await res.json();
    assert.equal(json.error, "Slot clashes with student's schedule");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.changeAssignedSlot = original;
  }
});

test("API POST /api/schedules/advising/change-slot: returns 200 on success", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  const original = scheduleSlotAssignmentService.changeAssignedSlot;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const mockResult = {
    scheduleId: new Types.ObjectId().toString(),
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    oldSlotId: "CSEN701-T-G1",
    newSlot: {
      courseCode: "CSEN 701",
      slotId: "CSEN701-T-G2",
      type: "tutorial" as const,
      day: "Tuesday" as const,
      startTime: "10:00",
      endTime: "11:30",
      room: "C6.202",
    },
    assignedSlots: [
      {
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G2",
        type: "tutorial" as const,
        day: "Tuesday" as const,
        startTime: "10:00",
        endTime: "11:30",
        room: "C6.202",
      },
    ],
    totalCreditHours: 6,
    scheduleStatus: "draft" as const,
    version: 2,
  };

  scheduleSlotAssignmentService.changeAssignedSlot = async () => mockResult;

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/change-slot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        oldSlotId: "CSEN701-T-G1",
        newSlotId: "CSEN701-T-G2",
      }),
    });
    const res = await changeSlotRoute(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.data.oldSlotId, "CSEN701-T-G1");
    assert.equal(json.data.newSlot.slotId, "CSEN701-T-G2");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.changeAssignedSlot = original;
  }
});


// =============================================================================
// REQUIREMENT 78: REMOVE ASSIGNED SLOT API TESTS
// =============================================================================

test("API POST /api/schedules/advising/remove-slot: returns 401 when unauthenticated", async () => {
  const req = new Request("http://localhost:3000/api/schedules/advising/remove-slot", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      courseCode: "CSEN 701",
      slotId: "CSEN701-T-G1",
    }),
  });
  const res = await removeSlotRoute(req);
  assert.equal(res.status, 401);
  const json = await res.json();
  assert.equal(json.error, "Authentication required");
});

test("API POST /api/schedules/advising/remove-slot: returns 400 on validation failure (missing slotId)", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/remove-slot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
      }),
    });
    const res = await removeSlotRoute(req);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.error, "Validation failed");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/remove-slot: returns 200 on successful removal", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  const original = scheduleSlotAssignmentService.removeAssignedSlot;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const mockResult = {
    scheduleId: new Types.ObjectId().toString(),
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    courseCode: "CSEN 701",
    removedSlotId: "CSEN701-T-G1",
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
    version: 2,
  };

  scheduleSlotAssignmentService.removeAssignedSlot = async () => mockResult;

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/remove-slot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        courseCode: "CSEN 701",
        slotId: "CSEN701-T-G1",
      }),
    });
    const res = await removeSlotRoute(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.data.removedSlotId, "CSEN701-T-G1");
    assert.equal(json.data.assignedSlots.length, 1);
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.removeAssignedSlot = original;
  }
});


// ==========================================
// Requirement 80 API Tests: Mark Ready for Student Review
// ==========================================

test("API POST /api/schedules/advising/ready-for-review: returns 401 when unauthenticated", async () => {
  const req = new Request("http://localhost:3000/api/schedules/advising/ready-for-review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
  });
  const res = await readyForReviewRoute(req);
  assert.equal(res.status, 401);
  const json = await res.json();
  assert.equal(json.error, "Authentication required");
});

test("API POST /api/schedules/advising/ready-for-review: returns 403 when forbidden", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {
    throw new SlotAssignmentAuthorizationError("Access denied");
  };

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/ready-for-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
      }),
    });
    const res = await readyForReviewRoute(req);
    assert.equal(res.status, 403);
    const json = await res.json();
    assert.equal(json.error, "Access denied");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/ready-for-review: returns 400 when invalid payload", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/ready-for-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "invalid-id",
        termId: "short",
      }),
    });
    const res = await readyForReviewRoute(req);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.error, "Validation failed");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/ready-for-review: returns 200 on success", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  const original = scheduleSlotAssignmentService.markReadyForReview;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const mockResult = {
    scheduleId: "6ae4beb7e943ef3b1b133999",
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    status: "readyForStudentReview" as const,
    version: 2,
    totalCreditHours: 8,
  };

  scheduleSlotAssignmentService.markReadyForReview = async () => mockResult;

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/ready-for-review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
      }),
    });
    const res = await readyForReviewRoute(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.data.status, "readyForStudentReview");
    assert.equal(json.data.version, 2);
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.markReadyForReview = original;
  }
});


// ==========================================
// Requirement 81 API Tests: Process Schedule
// ==========================================

test("API POST /api/schedules/advising/process: returns 401 when unauthenticated", async () => {
  const req = new Request("http://localhost:3000/api/schedules/advising/process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
    }),
  });
  const res = await processRoute(req);
  assert.equal(res.status, 401);
  const json = await res.json();
  assert.equal(json.error, "Authentication required");
});

test("API POST /api/schedules/advising/process: returns 403 when forbidden", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {
    throw new SlotAssignmentAuthorizationError("Access denied");
  };

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
      }),
    });
    const res = await processRoute(req);
    assert.equal(res.status, 403);
    const json = await res.json();
    assert.equal(json.error, "Access denied");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/process: returns 400 when invalid payload", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "invalid",
        termId: "bad",
      }),
    });
    const res = await processRoute(req);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.error, "Validation failed");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/process: returns 200 on success", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  const original = scheduleSlotAssignmentService.processSchedule;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const mockResult = {
    scheduleId: "6ae4beb7e943ef3b1b133999",
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    status: "processed" as const,
    version: 3,
    totalCreditHours: 8,
  };

  scheduleSlotAssignmentService.processSchedule = async () => mockResult;

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/process", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
      }),
    });
    const res = await processRoute(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.data.status, "processed");
    assert.equal(json.data.version, 3);
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.processSchedule = original;
  }
});


// ==========================================
// Requirement 82 API Tests: Reopen Schedule
// ==========================================

test("API POST /api/schedules/advising/reopen: returns 401 when unauthenticated", async () => {
  const req = new Request("http://localhost:3000/api/schedules/advising/reopen", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      studentId: "64-10001",
      termId: "6ae4beb7e943ef3b1b133976",
      reason: "Prerequisite waiver",
    }),
  });
  const res = await reopenRoute(req);
  assert.equal(res.status, 401);
  const json = await res.json();
  assert.equal(json.error, "Authentication required");
});

test("API POST /api/schedules/advising/reopen: returns 403 when forbidden", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {
    throw new SlotAssignmentAuthorizationError("Access denied");
  };

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/reopen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        reason: "Prerequisite waiver",
      }),
    });
    const res = await reopenRoute(req);
    assert.equal(res.status, 403);
    const json = await res.json();
    assert.equal(json.error, "Access denied");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/reopen: returns 400 when reason is empty", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/reopen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        reason: "",
      }),
    });
    const res = await reopenRoute(req);
    assert.equal(res.status, 400);
    const json = await res.json();
    assert.equal(json.error, "Validation failed");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
  }
});

test("API POST /api/schedules/advising/reopen: returns 200 on success", async () => {
  const origAuth = scheduleSlotAssignmentService.authorizeStaff;
  const original = scheduleSlotAssignmentService.reopenSchedule;
  scheduleSlotAssignmentService.authorizeStaff = () => {};

  const mockResult = {
    scheduleId: "6ae4beb7e943ef3b1b133999",
    studentId: "64-10001",
    termId: "6ae4beb7e943ef3b1b133976",
    status: "reopened" as const,
    version: 4,
    reopenReason: "Prerequisite waiver submitted",
    totalCreditHours: 8,
  };

  scheduleSlotAssignmentService.reopenSchedule = async () => mockResult;

  try {
    const req = new Request("http://localhost:3000/api/schedules/advising/reopen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        studentId: "64-10001",
        termId: "6ae4beb7e943ef3b1b133976",
        reason: "Prerequisite waiver submitted",
      }),
    });
    const res = await reopenRoute(req);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.success, true);
    assert.equal(json.data.status, "reopened");
    assert.equal(json.data.version, 4);
    assert.equal(json.data.reopenReason, "Prerequisite waiver submitted");
  } finally {
    scheduleSlotAssignmentService.authorizeStaff = origAuth;
    scheduleSlotAssignmentService.reopenSchedule = original;
  }
});
