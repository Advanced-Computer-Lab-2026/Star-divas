import assert from "node:assert/strict";
import test from "node:test";
import { COORDINATOR_NOTIFICATION_EVENTS } from "@/constants/coordinatorNotifications";
import { coordinatorNotificationSchema } from "@/validators/coordinatorNotification.validator";
import { notificationPublishSchema } from "@/validators/notification.validator";
import { coordinatorNotification } from "@/utils/coordinatorNotification.utils";
import { safeNotificationActionUrl } from "@/utils/notification.utils";
const base = { entityId: "100000000000000000000001", studentId: "64-10001", revision: 1 };
const recipient = { id: "100000000000000000000002", email: "coordinator@guc.edu.eg", role: "coordinator" as const };
test("Coordinator notices cover five actionable event kinds with safe links and no payment-success claims", () => {
  for (const event of COORDINATOR_NOTIFICATION_EVENTS) {
    const input = coordinatorNotificationSchema.parse({ ...base, event });
    const notice = coordinatorNotification(input, recipient)!;
    assert.equal(notificationPublishSchema.safeParse(notice).success, true);
    assert.equal(safeNotificationActionUrl(notice.actionUrl, "coordinator"), "/coordinator/students/64-10001");
    assert.match(notice.message, /requires Coordinator review/);
    assert.ok(notice.message.includes(base.entityId));
    assert.equal(notice.category, event === "financialReversalRequested" ? "financial" : "academic");
    for (const role of ["administrator", "advisor", "normalStudent", "advisingStudent"] as const) assert.equal(coordinatorNotification(input, { ...recipient, role }), null);
  }
});
test("Coordinator event keys are stable and distinguish new review cycles", () => {
  const input = { ...base, event: "extraHoursRequested" as const };
  const first = coordinatorNotification(input, recipient)!;
  assert.deepEqual(coordinatorNotification(input, recipient), first);
  assert.notEqual(coordinatorNotification({ ...input, revision: 2 }, recipient)!.eventKey, first.eventKey);
  assert.notEqual(coordinatorNotification({ ...input, event: "exitExamRequested" }, recipient)!.eventKey, first.eventKey);
});
test("Internal Coordinator event input rejects arbitrary recipients, invalid IDs and missing review revisions", () => {
  const input = { ...base, event: "extraHoursRequested" };
  for (const invalid of [{ ...input, recipientId: recipient.id }, { ...input, actionUrl: "https://example.com" },
    { ...input, event: "refundCompleted" }, { ...input, entityId: "bad" }, { ...input, studentId: "someone" },
    { ...input, revision: undefined }, { ...input, revision: 0 }, { ...input, revision: 1.5 }]) {
    assert.equal(coordinatorNotificationSchema.safeParse(invalid).success, false);
  }
});
