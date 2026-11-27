import assert from "node:assert/strict";
import test from "node:test";
import { STUDENT_NOTIFICATION_EVENTS, studentNotification, type StudentNotificationEvent } from "../src/utils/studentNotification.utils";
import { notificationPublishSchema } from "../src/validators/notification.validator";
import { safeNotificationActionUrl } from "../src/utils/notification.utils";

const entityId = "123456789012345678901234", id = "223456789012345678901234";
test("student events are role-specific, validated and link only to allowed pages", () => {
  for (const event of Object.keys(STUDENT_NOTIFICATION_EVENTS) as StudentNotificationEvent[]) {
    const role = event.startsWith("swap") ? "normalStudent" : "advisingStudent";
    const input = { studentId: "64-10001", entityId, event, revision: 2 };
    const result = studentNotification(input, { id, role });
    assert.ok(result); assert.equal(notificationPublishSchema.safeParse(result).success, true);
    assert.ok(safeNotificationActionUrl(result.actionUrl, role));
    for (const wrong of ["advisor", "coordinator", "administrator", role === "normalStudent" ? "advisingStudent" : "normalStudent"] as const) {
      assert.equal(studentNotification(input, { id, role: wrong }), null);
    }
  }
});
test("stable event keys distinguish revisions, outcomes and records", () => {
  const input = { studentId: "64-10001", entityId, event: "scheduleReady" as const, revision: 1 };
  const recipient = { id, role: "advisingStudent" as const };
  assert.deepEqual(studentNotification(input, recipient), studentNotification(input, recipient));
  assert.notEqual(studentNotification(input, recipient)?.eventKey, studentNotification({ ...input, revision: 2 }, recipient)?.eventKey);
  assert.notEqual(studentNotification(input, recipient)?.eventKey, studentNotification({ ...input, event: "scheduleReopened" }, recipient)?.eventKey);
  assert.throws(() => studentNotification({ ...input, revision: undefined }, recipient));
  assert.throws(() => studentNotification({ ...input, revision: -1 }, recipient));
});
test("financial notices distinguish unpaid charges, cancelled attempts and wallet refunds", () => {
  const message = (event: StudentNotificationEvent) => studentNotification({ studentId: "64-10001", entityId, event }, { id, role: "advisingStudent" })!.message;
  assert.match(message("chargeDeferred"), /unpaid.*not a payment receipt/);
  assert.match(message("chargeCancelled"), /No money was credited/);
  assert.match(message("paymentRefunded"), /refunded to your wallet/);
  assert.match(message("paymentCancelled"), /No successful payment/);
});
