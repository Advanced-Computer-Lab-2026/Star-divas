import assert from "node:assert/strict";
import test from "node:test";
import { membershipNotification, assignmentNotifications, advisorSlotChangeNotification } from "@/utils/advisingNotification.utils";
import { notificationPublishSchema } from "@/validators/notification.validator";
import { safeNotificationActionUrl } from "@/utils/notification.utils";

const event = "100000000000000000000010";
const advisor = { id: "100000000000000000000001", fullName: "New advisor", email: "new@guc.edu.eg", role: "advisor" as const };
const previous = { ...advisor, id: "100000000000000000000002", fullName: "Previous advisor" };
const student = { id: "100000000000000000000003", fullName: "Student", email: "student@student.guc.edu.eg", role: "advisingStudent" as const, studentId: "98-90201" };

test("membership events produce distinct, role-safe added and removed notifications", () => {
  for (const added of [true, false]) {
    const result = membershipNotification(event, advisor, added);
    assert.equal(result.input.recipientId, advisor.id);
    assert.equal(result.input.eventKey, "advisor-membership:" + event);
    assert.match(result.input.title, added ? /Added/ : /Removed/);
    assert.equal(notificationPublishSchema.safeParse(result.input).success, true);
    assert.equal(safeNotificationActionUrl(result.input.actionUrl, "advisor"), "/profile");
  }
});

test("assignment notifies the student and new advisor; reassignment also notifies the previous advisor", () => {
  const first = assignmentNotifications(event, student, advisor, null);
  assert.deepEqual(first.map(row => row.recipient.id), [student.id, advisor.id]);
  const changed = assignmentNotifications(event, student, advisor, previous);
  assert.deepEqual(changed.map(row => row.recipient.id), [student.id, advisor.id, previous.id]);
  assert.equal(new Set(changed.map(row => row.input.eventKey)).size, 1);
  for (const row of changed) {
    assert.equal(notificationPublishSchema.safeParse(row.input).success, true);
    assert.equal(row.input.recipientId, row.recipient.id);
    assert.ok(safeNotificationActionUrl(row.input.actionUrl, row.recipient.role));
  }
  assert.match(changed[0].input.message, /new@guc.edu.eg/);
  assert.match(changed[1].input.message, /98-90201/);
  assert.match(changed[2].input.title, /reassigned/i);
  assert.equal(assignmentNotifications(event, student, advisor, advisor).length, 2);
});


const slotRequest = { id: event, studentId: student.studentId, term: "100000000000000000000011", courseCode: "CSEN 704", status: "pending" as const };
test("Advisor slot notices identify the request and preserve distinct submission/withdrawal keys", () => {
  const submitted = advisorSlotChangeNotification(slotRequest, advisor)!;
  const withdrawn = advisorSlotChangeNotification({ ...slotRequest, status: "withdrawn" }, advisor)!;
  assert.equal(submitted.input.title, "Slot-change request submitted");
  assert.equal(withdrawn.input.title, "Slot-change request withdrawn");
  assert.notEqual(submitted.input.eventKey, withdrawn.input.eventKey);
  assert.deepEqual(advisorSlotChangeNotification(slotRequest, advisor), submitted);
  for (const result of [submitted, withdrawn]) {
    assert.equal(notificationPublishSchema.safeParse(result.input).success, true);
    assert.match(result.input.message, /98-90201/); assert.match(result.input.message, /CSEN 704/);
    assert.ok(result.input.message.includes(event));
    assert.equal(safeNotificationActionUrl(result.input.actionUrl, "advisor"), "/advising/slot-changes?term=" + slotRequest.term);
  }
});
test("Advisor submission/withdrawal notices exclude decisions and other roles", () => {
  for (const status of ["approved", "rejected"] as const) assert.equal(advisorSlotChangeNotification({ ...slotRequest, status }, advisor), null);
  for (const role of ["normalStudent", "advisingStudent", "coordinator", "administrator"] as const) {
    assert.equal(advisorSlotChangeNotification(slotRequest, { ...advisor, role }), null);
  }
});
