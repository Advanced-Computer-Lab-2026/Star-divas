# Own notifications — requirement 5

Implemented 9 October 2026 as stage 2 of the Profile plan. All five roles can open **Notifications** from their signed-in navigation. Final unit, real-MongoDB, production HTTP and browser verification passed on 9 October 2026. See [the combined verification record](PROFILE-VERIFICATION.md) for exact results and remaining producer handoffs.

## Behavior and UI

- Removed the legacy Membership notifications section from `/advisor/students` on 9 October 2026. Advisors read membership updates on `/notifications`; the directory no longer mounts or fetches the legacy panel. Coordinator email-status controls and the membership email outbox remain unchanged.
- The feed displays only the signed-in recipient's messages, newest first.
- Read/unread and category filters combine. The unread summary is the total across all categories, independent of filters.
- The open feed checks for new updates every 10 seconds while visible, and when returning to the tab or reconnecting. It retains filters, pagination and existing content during background updates.
- Pages default to 20 records and use a stable creation-date/ObjectId cursor, not increasing database offsets. API limits range from 1 to 50. Refresh returns to the newest page; changing filters resets pagination.
- Explicit **Mark as read** updates MongoDB. Repeating it preserves the first read timestamp. Failed writes show an error and leave the displayed state unchanged; successful writes update the count and remove the row from the Unread filter.
- Opening the feed, following a detail link, and link prefetching never mark a notification read. Detail links have prefetch disabled.
- Links are restricted to local application page prefixes and the recipient's current role. External, protocol-relative, API/logout and unsafe encoded URLs are suppressed. Linked pages/APIs retain responsibility for their own object-level authorization.
- Loading, empty, unavailable-database, expired-session, error and retry states use shared primitives. Titles/messages are rendered as text. Dates are displayed in Cairo time.
- The compact layout follows the confirmed schedule/profile styling: white feed cards, coral unread-summary card, cream account card, shared tokens and responsive stacking.

## HTTP contracts

Both endpoints use `getAuthenticatedActor(request)`, which re-reads the active account and checks session revocation. The service checks active status and recognized roles. Responses are private/no-store with `Vary: Cookie`.

### GET /api/notifications

Optional query parameters:

| Parameter | Values |
| --- | --- |
| `limit` | Integer string 1–50; default 20 |
| `status` | `all` (default), `unread`, `read` |
| `category` | One of the shared notification categories; omitted means all |
| `cursor` | Opaque versioned cursor returned by the previous response |

Unknown or repeated query parameters are rejected. Cursor recipient and filters must match the current request. The cursor is a pagination position, never an authentication credential; every database query independently filters by the session's recipient ID.

Success: `{ success: true, data: { items, nextCursor, unreadCount } }`.

Each item contains only `id`, `title`, `message`, `category`, safe nullable `actionUrl`, `isRead`, ISO `createdAt`, and nullable ISO `readAt`. Recipient IDs/emails/roles, related-entity metadata and event keys are not returned as item fields. The cursor contains the owning recipient's ID, which is not a secret.

### PATCH /api/notifications/[id]/read

Send no body or query parameters. Browser fetch supplies the same-origin `Origin`; manual clients must supply it explicitly. Foreign/null/missing origins and cross-site browser requests are rejected. Host comparison uses the actual Host header (including the dev LAN hostname), never an untrusted forwarded-host value.

Success: `{ success: true, data: { item, unreadCount } }`.

The atomic update filters by recipient ID, notification ID and unread status. A retry reads the already-read owner-scoped record without changing the timestamp. An unknown ID and another recipient's ID produce the same 404 response.

| Status | Meaning |
| --- | --- |
| 400 | Invalid/extra input, malformed ID/cursor, cursor filter mismatch, or nonempty mutation body |
| 401 | Missing/expired/revoked session or inactive/deleted account |
| 403 | Invalid mutation origin |
| 404 | Notification does not exist for this recipient |
| 503 | Database configuration/connection unavailable |
| 500 | Unexpected failure; generic response, server diagnostics only |

## Layers and publisher handoff

| Layer | Files |
| --- | --- |
| Page/UI | `src/app/notifications/page.tsx`, `src/components/notifications/{notificationsView,notificationList}.tsx` |
| HTTP | `src/app/api/notifications/route.ts`, `src/app/api/notifications/[id]/read/route.ts`, `src/lib/notificationApi.ts` |
| Validation/types | `src/validators/notification.validator.ts`, `src/types/notification.types.ts` |
| Rules | `src/services/notification.service.ts`, `notificationPublisher.service.ts` |
| Server composition | `src/services/notificationRuntime.service.ts` |
| Persistence | `src/repositories/notification.repository.ts`, `src/models/Notification.ts` |
| Shared | Category labels in `src/constants/notifications.ts`; action-link policy in `src/utils/notification.utils.ts` |

Domain owners call the server-only publisher after saving their authorized domain event:

```ts
import { notificationPublisherService } from "@/services/notificationRuntime.service";

await notificationPublisherService.publish({
  recipientId: studentUserId, // users._id, never studentId or an email
  eventKey: "slot-change:" + requestId + ":approved:v1",
  category: "schedule",
  title: "Slot change approved",
  message: "Your requested tutorial change was approved.",
  actionUrl: "/student/schedule",
  relatedEntity: { entityType: "slot_change_request", entityId: requestId },
});
```

The publisher validates input, resolves recipient email/role from User, and upserts only once per recipient/event key. Retrying with that key returns the same record without changing content, timestamps or read state. Distinct events/decisions need distinct keys. Recipient metadata is a snapshot, never an authorization source.

This is not a public notification-creation endpoint. Producers own event relevance and durable delivery/retry: call after a committed domain change, preserve the event key, and retry from a durable event/outbox if a crash interrupts publication. The helper alone does not make a domain change and notification one transaction. Do not send unrelated notifications to real users to demonstrate the page.

Coordinator membership and assignment actions now publish to this feed in their existing transactions; see the cross-account delivery fix below. The advisor directory's old membership panel has been removed. Other requirements 117–121 integrations and email delivery remain separate work. Empty feeds are valid for users with no published events.

## Database and integration changes

The new collection and indexes are documented in [DATABASE.md](DATABASE.md). The optional stored `eventKey` supports existing records, while all new publisher calls require one. Mongoose initialization establishes declared indexes under the repository's default index behavior; deployments disabling automatic indexes must provision these indexes before producers run. Do not run `syncIndexes` against shared data casually.

Shared edits: add `/notifications` for all roles in protected paths; add the navigation link using the verified actor; reduce desktop navigation spacing to accommodate it; add category labels. The existing profile navigation test's expected normal-student links now includes Notifications. No dependency, environment, login or existing membership/email behavior changed.

## Verification and integration handoff

The original feed/publisher testing stage completed before the cross-account gap below was reported. Its historical results were: The default suite has 187 passes (plus the intentionally skipped opt-in database test); the separate local persistence run has 6 passes. The combined production HTTP walkthrough passed 205 assertions across Profile, Notifications and Wallet. Lint, TypeScript/production build and browser checks passed.

Notification coverage includes all five roles, recipient isolation, origin/body/query validation, tied-date pagination, filters, concurrent first-read preservation, publisher duplicate deliveries, safe links, reload persistence and keyboard/mobile controls. Updates now use Mongoose's supported returnDocument: "after" option.

Atlas connectivity is working. Only a read-only preflight was performed on the team's database; mutation tests used disposable local fixtures. Other domain producers, their durable publication retries and final evaluation data remain teammate integration work. Coordinator membership/assignment events are now connected as described below. See [PROFILE-VERIFICATION.md](PROFILE-VERIFICATION.md) for test commands, boundaries and the inherited legacy advisor test failures.

## Cross-account delivery fix — 9 October 2026

The user's real-account test exposed a gap in the initial verification: the feed and publisher had been tested with stored notifications, but the existing coordinator actions were not connected to them. A read-only Atlas probe found 11 advisor membership events and 2 student assignment events for the supplied test accounts, with no corresponding feed notifications. Manual Refresh could not retrieve records that had never been published.

### Connected events

| Coordinator action | Feed recipients | Category / destination |
| --- | --- | --- |
| Add or remove an advisor | Affected advisor | University updates / My profile |
| Assign an advisor | Student and new advisor | Academic / My profile for student, student details for advisor |
| Reassign an advisor | Student, new advisor, and previous advisor when that account still exists | Academic / profile or advising directory/details |

The coordinator's own action does not notify the coordinator. Role access and existing assignment/history preservation stay enforced by the advising flow.

- Pure event-to-notification mapping lives in src/utils/advisingNotification.utils.ts. Membership keys use the advisor_emails event ID; assignment keys use the schedule_activity event ID. Keys remain unique per recipient.
- AdvisorRepository publishes through NotificationRepository inside the existing MongoDB transaction. Domain changes, audit/outbox records and all recipient notifications commit or roll back together. Notification indexes initialize before starting the transaction. Writes within one session are sequential. A failure after the first recipient insert was explicitly tested to leave no partial notifications or assignment change.
- The email outbox continues to operate; the advisor directory's legacy membership panel was subsequently removed in favor of `/notifications`. Email delivery is independent of the committed in-app event; email configuration does not prevent the feed notification. Other domain-event producers still require their owners' integration.
- NotificationRepository.publishOnce accepts an optional existing ClientSession for repository-level transactional composition. Transaction callers must call preparePublication before opening the transaction. Duplicate errors inside transactions propagate; the existing nontransactional publisher retry behavior remains unchanged.
- The feed checks every 10 seconds while visible, and on focus, visibility return or restored connectivity. It preserves filters and pagination, avoids overlapping requests and aborts on unmount/query changes. Older pages remain older pages; Refresh returns to the newest page. A pre-mutation response cannot restore an unread state after Mark as read. Background errors preserve the current feed and show an update error; rejected sessions hide the data.
- Advising mutations and notification mark-read now share src/lib/sameOrigin.ts. It compares Origin with the browser's Host rather than Next's internal hostname, while rejecting missing/null/foreign origins and cross-site requests. Forwarded-host values are not trusted. This fixed a reproduced 403 on a valid loopback request and covers the LAN setup.

### Verification and retest

- Default suite: **189 passed, 2 intentional database-test skips**. Explicit local replica-set persistence run: **10 passed**. Lint and production build/TypeScript passed.
- Regression tests cover event recipients/role-safe links, actual membership/assignment writes reaching owner-scoped feeds, no-op duplicate assignment, complete rollback on publication failure, and valid LAN versus forged/cross-site origins.
- Browser on the production build: an advisor's initially empty feed received removal and addition events without Refresh. A read notice stayed read while another arrived. A student's initially empty feed received two successive assignments without Refresh. Console warnings/errors were absent during those flows.
- Live coordinator actions used real login/API handlers and an isolated local MongoDB replica set; outbound email credentials were explicitly empty. The team's MongoDB was inspected read-only. No shared assignment, membership, notification, password or email was changed during verification.
- UI audit: two existing intentional signature-card leads; backend scan: 139 repository-wide heuristic leads, no additional confirmed drift from this fix. The modified advising repository retains its existing transaction boundary; dynamic server-only notification imports execute only in real mutation methods. The old separate advisor test failures are still documented as baseline limitations.

Reload the recipient's Notifications page once to load the new client code, then perform a new coordinator action. Keep All categories/All or Unread selected on the first page. Use separate browser profiles, or one normal and one incognito window, for simultaneous accounts; ordinary tabs share the login cookie. New updates appear within the next 10-second check, or when returning to the tab.

Pre-fix actions remain in their original membership/assignment history. They are not silently backfilled into notifications by a GET request or by this patch. Retest with a new action; reconstructing historical notifications is a separate explicit data operation.

## Requirement 117 ? student event producers (12 November 2026)

Status: **existing workflows connected; upstream integration incomplete**. Do not mark the entire requirement complete until extra-hours approval/rejection and graduation-plan/exit-exam decision writers are merged and connected. These writers are absent from this branch. Omar Khaled owns extra-hours decisions; Mazen owns graduation-plan/exit-exam decisions. No replacement approval endpoints or synthetic production decisions were introduced.

Connected events:

| Authorized action | Recipient | Notification |
| --- | --- | --- |
| Open own group swap | Requesting Normal Student | Group swap opened |
| Complete group swap | Both participating Normal Students | Group swap completed |
| Approve/reject slot change | Owning Advising Student | Slot change approved / rejected |
| Mark schedule ready / process / reopen | Owning Advising Student | Schedule ready for review / processed / reopened |
| Wallet payment or verified gateway outcome | Owning Advising Student | Payment confirmed / failed / cancelled |
| Confirm next-installment charge | Owning Advising Student | Charge deferred to next installment (explicitly unpaid) |
| Reverse payment / cancel deferred charge | Owning Advising Student | Payment refunded to wallet / Deferred charge cancelled (no wallet credit) |

Implementation: pure event mapping in src/utils/studentNotification.utils.ts and transactional recipient resolution in src/repositories/studentNotification.repository.ts. Integrated into scheduleRequest, scheduleSlotAssignment, extraHoursPayment and extraHoursFinancialReversal repositories. Existing Notification model/feed/UI reused. No new endpoint, collection, background scheduler or email. Active students only; swap events only Normal Students, other events only Advising Students. No broad swap broadcast: this implements the specification's own-request scope; both participants receive completion. Discuss broader eligible-group announcements separately if requested by the team.

Each notification is written inside the same MongoDB transaction as its authorized domain change. Failed publication aborts the domain transaction. Index preparation uses the existing NotificationRepository before starting the transaction. Stable keys identify event type + entity ID + revision; schedule transitions use committed schedule version, financial events use financial-record ID. Replayed payment callbacks/confirmation and mark-read state are preserved. Existing historical actions are not backfilled. Shared test requests, financial records and EGP 1,800 balance were not modified. scheduleSlotAssignment retains its non-server-only import seam through dynamic imports inside mutation methods.

Missing-writer integration contract: prepare studentNotificationRepository before opening the writer transaction, then await publish({ studentId: storedRequest.studentId, entityId: String(storedRequest._id), event, revision }, session) after the guarded domain write and before commit. Use extraHoursApproved/extraHoursRejected, graduationPlanAccepted/graduationPlanRejected, exitExamApproved/exitExamRejected. Pass a persisted decision revision if the same decision can recur. The session must be in a transaction; input is internally validated, recipient derived from persisted active User by student ID. Never expose a browser notification-creation API. Academic decision links temporarily use My profile because the corresponding feature pages are absent; update to the authorized destination when upstream pages land. These mapping hooks are tested, but are not evidence that absent upstream workflows work end to end.

Verification: three focused tests added; default suite **490 passed / six optional skips / zero failures**. Production build and lint pass. Disposable local replica-set tests passed for duplicate payment replay/read-state preservation, failed-transaction nonpublication, deferred charge/cancellation/refund, both swap recipients and unrelated-user isolation, slot rejection, repeated schedule-review versions, processing/reopening and full schedule rollback on injected notification failure. Wrong student type and inactive recipients are excluded; publication outside a transaction rejected. Production Edge on isolated data passed actual payment flows and notification feed display at 1280/900/390px without overflow. No real Paymob checkout or shared-data mutation claimed. TypeScript passes; backend audit retains 241 existing heuristic leads with no new confirmed drift. No UI component changes.

### Guided manual test ? perform during the planned testing stage

Use separate browser profiles (normal and InPrivate), not ordinary tabs sharing one session. No old payment/approval should suddenly create a new alert. Existing paid/deferred meeting requests are already settled and cannot demonstrate a new payment notification.

1. Student window: log in as Advisingstudent@student.guc.edu.eg with the password supplied in chat; open /notifications. Choose All categories and All (or Unread) on page 1. Keep this window open.
2. Staff window: log in as Advisor@guc.edu.eg (or Coordinator@guc.edu.eg). Open student 64-10001, select the intended academic term, then View schedule. For this test the term must have a valid draft/reopened schedule with assigned slots; the action is disabled for an empty schedule. Click **Mark ready for student review**. After a successful action, return to the student window, wait up to 10 seconds or click Refresh. Expect exactly one **Schedule ready for review** notice. Its detail link opens the student's schedule; following it does not mark the notice read.
3. Back on Notifications click **Mark as read** on that notice. Expect the unread total to decrease by one; reload and it stays read. Refreshing the schedule or feed must not create another notice.
4. With a valid review-ready schedule and no blocking requests, staff click **Process schedule**. Expect one **Schedule processed** notice. Then click **Reopen schedule**, enter a reason and confirm. Expect one **Schedule reopened** notice. A rejected/invalid operation must create no notice. Do not force the existing meeting records through validation; prepare a separate valid schedule fixture when starting this test.
5. Slot decision: submit a NEW slot-change request from the student's schedule on a review-ready schedule before its deadline. Staff open the slot-change workspace, select that pending request and approve or reject it. Expect exactly one matching **Slot change approved/rejected** notice on the owning student feed; unrelated students must not see it.
6. Financial scenarios need a NEW approved request with sufficient wallet funds or an eligible future installment source. Complete a wallet payment: expect **Payment confirmed** and a link to payment history. Confirm an installment: expect **Charge deferred to next installment**, explicitly unpaid. In Coordinator financial records, reverse the eligible payment: expect **Payment refunded to wallet**; cancel the unpaid installment: expect **Deferred charge cancelled**, explicitly no wallet credit. Do not reuse/reset the settled meeting requests just to generate alerts. Genuine gateway outcomes require Paymob sandbox setup; diagnostic failed/cancelled fixtures cannot simulate verified callbacks.
7. Normal Student: log in as Normalstudent@student.guc.edu.eg, use an eligible processed group schedule and open swap deadline; submit a new group swap from the schedule. Expect **Group swap opened**. An eligible SECOND Normal Student completes it; both participants receive **Group swap completed**, an unrelated student receives neither completion notice. A second normal-student test account and compatible group schedule are prerequisites; the supplied five accounts contain only one Normal Student.
8. Extra-hours approval, graduation-plan and exit-exam decision tests remain pending the upstream writers above. Do not count seeded rows or direct hook tests as passing app-level tests for these workflows.

Next implementation: requirement 119 (Advisor slot submission/withdrawal; assignment already connected), then 120 (Coordinator action-required events). Keep 117's missing upstream integrations on the final merge checklist.
