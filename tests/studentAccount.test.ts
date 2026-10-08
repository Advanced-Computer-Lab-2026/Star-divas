import assert from "node:assert/strict";
import test from "node:test";
import type { IUserDocument } from "@/models/User";
import {
  StudentAccountAuthorizationError,
  StudentAccountNotFoundError,
  StudentAccountService,
  type StudentAccountRepositoryPort,
} from "@/services/student-account.service";
import {
  studentAccountIdSchema,
  studentAccountStatusSchema,
} from "@/validators/student-account.validator";

const administrator = {
  role: "administrator",
  accountStatus: "active",
} as IUserDocument;

const coordinator = {
  role: "coordinator",
  accountStatus: "active",
} as IUserDocument;

function fakeRepository(
  overrides: Partial<StudentAccountRepositoryPort> = {}
): StudentAccountRepositoryPort {
  return {
    updateStudentAccountStatus: async (studentId, accountStatus) =>
      ({
        studentId,
        accountStatus,
      }) as IUserDocument,
    ...overrides,
  };
}

test("administrator can activate and deactivate a student account", async () => {
  const updates: Array<[string, "active" | "inactive"]> = [];
  const service = new StudentAccountService(
    fakeRepository({
      updateStudentAccountStatus: async (studentId, accountStatus) => {
        updates.push([studentId, accountStatus]);
        return { studentId, accountStatus } as IUserDocument;
      },
    })
  );

  assert.deepEqual(
    await service.updateStatus("64-12345", "inactive", administrator),
    { studentId: "64-12345", accountStatus: "inactive" }
  );
  assert.deepEqual(
    await service.updateStatus("64-12345", "active", administrator),
    { studentId: "64-12345", accountStatus: "active" }
  );
  assert.deepEqual(updates, [
    ["64-12345", "inactive"],
    ["64-12345", "active"],
  ]);
});

test("only administrators can change a student account status", async () => {
  let called = false;
  const service = new StudentAccountService(
    fakeRepository({
      updateStudentAccountStatus: async () => {
        called = true;
        return null;
      },
    })
  );

  await assert.rejects(
    service.updateStatus("64-12345", "inactive", coordinator),
    StudentAccountAuthorizationError
  );
  await assert.rejects(
    service.updateStatus("64-12345", "inactive", null),
    /Authentication required/
  );
  assert.equal(called, false);
});

test("reports a missing student without changing other user roles", async () => {
  const service = new StudentAccountService(
    fakeRepository({ updateStudentAccountStatus: async () => null })
  );

  await assert.rejects(
    service.updateStatus("64-99999", "inactive", administrator),
    StudentAccountNotFoundError
  );
});

test("validates student account IDs and supported statuses", () => {
  assert.equal(studentAccountIdSchema.safeParse("64-12345").success, true);
  assert.equal(studentAccountIdSchema.safeParse("staff@guc.edu.eg").success, false);
  assert.equal(
    studentAccountStatusSchema.safeParse({ accountStatus: "inactive" }).success,
    true
  );
  assert.equal(
    studentAccountStatusSchema.safeParse({ accountStatus: "deleted" }).success,
    false
  );
});
