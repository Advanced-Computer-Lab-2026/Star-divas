# Own notifications — requirement 5

27 November: Omar adopted all-active-Coordinator routing for evaluation across graduation, exit exam, mandatory removal, extra hours and financial reversals. This is an explicit team default, not a PM reply. Retain stable per-recipient event keys and transactional fan-out.

26 November template integration: graduationNotification.repository is the single transactional publisher for template graduation/exit events. It delegates a generic student rejection event to the existing student publisher while keeping rejected drafts private. Do not restore the older parallel graduation publishers: that would duplicate accepted/submitted/exit notifications. The template feed shows an unread dot and removes it after marking read; there is no visible Read badge. All-active Coordinator routing remains provisional. See PROFILE-MILESTONE-2 for current verification.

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

Graduation privacy correction (27 November, explicit user instruction): do not publish `graduationPlanRejected` to students when the Coordinator rejects a plan. The extra integrated call in `graduationNotification.repository.ts` was removed; the existing returned-plan event remains owner-Advisor-only, and acceptance still notifies the student. This supersedes any earlier handoff requesting student rejection notices. Exit-exam decision notifications are unaffected. Targeted ESLint/diff checks and recipient-path inspection passed; existing feed records were not removed.

Graduation/exit-exam producers (20 November): `graduationNotification.repository.ts` validates notification input and role-safe links, selects active recipients and calls the existing repository's `publishOnce` with the domain MongoDB session. `graduation.repository.ts` prepares notification indexes before its transactions and publishes only after successful mutation predicates. Recipient/event/entity/version keys deduplicate retried deliveries without resetting read state. Draft events remain owner-only; submissions reach Coordinators; accepted plans and exit-request/decision events reach the relevant student/Advisor. Plan rejection remains owner-only. No mail, view/search/filter notices or historical backfill are produced. See `GRADUATION.md` for the complete recipient mapping.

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

## Requirement 119 ? Advisor notifications (12 November 2026)

Implemented on feature/profile-settlement. Existing transactional **New student assignment** notifications are retained. New slot-change submission/withdrawal events notify the student's **current assigned Advisor**, resolved from users.assignedAdvisorId in the domain transaction, rather than the request's historical advisorId. This interpretation matches the current-assignment authorization of the slot-change workspace. After reassignment, old submission notices remain as historical messages; new withdrawal notices go to the new Advisor. Following an old link does not restore access to a reassigned student's requests.

Files: advisorSlotNotification.repository.ts, advisingNotification.utils.ts, and the existing scheduleRequest repository. The existing transaction initializes notification indexes before writing. Student writes serialize assignment changes; an Advisor revision increment serializes publication with membership/account changes. Only active Advising Students with an active Advisor still in the advising system produce these alerts. Missing/unassigned/inactive/removed/wrong-role recipients are skipped without preventing the student's otherwise authorized submission/withdrawal. Publication errors abort the whole request transaction. No Coordinator broadcast, email, new endpoint, schema, backfill or shared test-data mutation.

Category: Schedule. Titles: **Slot-change request submitted** / **Slot-change request withdrawn**. Message identifies student number, course code and request ID; preference text and private profile fields are not copied. Keys advisor-slot-change:<requestId>:submitted|withdrawn distinguish the two events. Replays preserve first timestamps and read state. Link /advising/slot-changes?term=<termId> opens the correct term's existing authorized workspace; the recipient can locate the request by student/course/status. Existing assignment keys and Academic category are unchanged.

Verification: two focused tests added (492 default passes, six optional skips). Disposable local replica-set checks exercise real SlotChangeService submission/withdrawal, existing AdvisorRepository assignment/reassignment, duplicate/no-op suppression, read-state preservation, recipient exclusion and rollback after publication failure. Fourteen tests pass without browser mode. Production Next/Edge with separate real-login sessions passed automatic delivery without Refresh, retained Read state, correct-term links, student/Advisor isolation and responsive 1280/900/390px checks; 15 tests total with browser mode. Backend audit: 241 unchanged heuristic leads, no new confirmed drift; no UI component changes. All data is isolated in a newly named local database and removed afterward. The browser harness now explicitly disables automatic advising reminders and email. A production type-check exposed an existing UniversityInstallment model generic mismatch; adding the explicit UniversityInstallmentDocument model generic fixes it without changing persisted data or runtime behavior. Production build and lint pass.

### Guided manual test for the planned testing stage

**Prerequisites:** the app is running with this commit; student 64-10001 is assigned to Advisor@guc.edu.eg; the selected term has a valid schedule in **Ready for student review**, assigned meetings, and an open advising deadline. The shared Winter deadline is November 15, 2026; after that date a separate open-term test fixture is needed. Do not change deadlines or reset existing payments just for this test. We will check/prepare these prerequisites when starting manual testing; this change did not prepare new shared fixtures.

1. Open a normal browser window and an InPrivate window. Sign in to one as **Advisor@guc.edu.eg**, the other as **Advisingstudent@student.guc.edu.eg**, using the password supplied in chat. Ordinary tabs share the same login cookie and are unsuitable for simultaneous roles.
2. Advisor: open **Notifications** (/notifications), choose **All categories**, **All** or **Unread**, and page 1. Keep the page open.
3. Student: open **My profile** and verify the assigned Advisor email. Then open **My schedule**, choose the intended term if prompted, and locate **Request a slot change**. Select an existing meeting in **Assigned meeting**, enter ?Requirement 119 manual test? in **Preference note (optional)**, and click **Submit slot-change request**. Expected student message: **Request submitted. Your timetable stays unchanged until staff approval.** If validation/deadline blocks it, the prerequisite is not satisfied and no notification should be created.
4. Advisor: return to the open Notifications tab and wait up to 10 seconds (or click Refresh). Expect exactly one new **Slot-change request submitted**, with student **64-10001**, the selected course and a request ID. Category is **Schedule**, status **Unread**. Click **View details**: expect Slot-change requests for the same academic term. Search for **64-10001**, choose **Pending** and click **Apply filters**; the submitted request is available through **View request details**. Do not approve/reject it yet.
5. Advisor: return to Notifications and click **Mark as read** on that submission notice. Reload: it remains Read and unread count decreases by one. The detail link alone does not mark it read.
6. Student: open **Slot-change requests** (/student/slot-changes), find the new pending request by course/note and click **Withdraw request**. Expected message: **Your pending slot-change request was withdrawn.** Request status becomes **Withdrawn**, and its withdrawal control disappears.
7. Advisor: expect one **Slot-change request withdrawn** within the next visible-feed check. The earlier submission notice remains Read; the withdrawal is a separate Unread notice. View details opens the same-term workspace; choose Withdrawn and Apply filters to locate it. Refresh both pages: no duplicate alerts and no change to the student's timetable or wallet.
8. Assignment coverage: Coordinator@guc.edu.eg opens /coordinator/students/64-10001, then **Assign or reassign advisor**. Choose an active Advisor in **Active advisor** and click **Save assignment**. Expected: newly assigned Advisor receives **New student assignment** (Academic category), the student receives the assignment update, and the former Advisor receives **Student reassigned**. Selecting the already assigned Advisor disables Save assignment; it must not create another notification. A true reassignment test needs a second active Advisor; only one Advisor is in the five supplied accounts, so prepare a separate test Advisor/student when testing this scenario rather than repeatedly disturbing the meeting account.
9. With a pending request, reassign the test student from Advisor A to B, then withdraw as the student. Expected: **B receives the withdrawal**, A retains the historical submission only and cannot access the reassigned request. Unrelated students, Coordinators and Administrators receive no slot-submission/withdrawal alert.

Next: **120 ? Coordinator action-required notifications**. Requirement 117's absent upstream decision writers remain on the merge checklist.

## Coordinator notification foundation (15 November 2026)

Requirement 120 publisher supports graduationPlanSubmitted, exitExamRequested, mandatoryRemovalRequested, extraHoursRequested and financialReversalRequested. Strict internal input (stored student ID, entity ID, positive persisted review revision), existing advising-student check, active Coordinator-only fan-out, sequential same-transaction upserts and recipient/event/revision deduplication. Assumption: all active Coordinators receive review work, because no department scope exists. No public creation endpoint, emails, historical backfill or shared-data mutations. Missing recipients return zero deliveries; future Coordinators are not retroactively notified. The authorized source writer must establish the actionable transition; this helper does not create or approve domain requests. Financial reversal means a pending review request, not a completed refund.

Three focused tests pass; full suite 495 passed/seven optional skips. Disposable replica-set tests verify five event kinds, two active recipients, wrong/inactive-role exclusion, replay/read preservation, new revision, absent student, zero recipients and second-recipient failure rolling back the domain write and every notification. Build/TypeScript/lint pass. Latest origin/main now supplies graduation, exit-exam and mandatory-removal writers; these will be merged into the feature branch and integrated next. Extra-hours submission/approval and a financial-reversal request queue remain absent.

## 15 November 2026: remaining available notification integrations

Merged origin/main de2089a into feature/profile-settlement (merge 9f38a8a) to consume the actual team workflows. Graduation submissions and exit-exam requests now publish Coordinator notices in the domain transaction; graduation acceptance/rejection and exit-exam decisions publish student notices. Mandatory-course removal submission publishes Coordinator notices in its existing transaction. Revision-based keys preserve replay/read-state behavior; links open the relevant role-protected screens. Failed notification publication rolls back the source write. No email or historical backfill.

User explicitly deferred missing extra-hours submission/approval and financial-reversal request queue integrations until returning from work. Requirements 117 and 120 therefore remain partially blocked; 119 is implemented. Paymob configuration is absent, so real sandbox payment/retry acceptance remains blocked. Do not simulate provider proof or claim those cases passed.

Verification: 530 default tests passed, eight optional skips; production build including TypeScript and lint passed. Disposable MongoDB graduation persistence plus production Edge workflow/notification/browser checks: 12 passed. Coordinator fan-out/removal persistence and production browser passed; payment persistence/browser regression passed. Browser checks include 1280/900/390px. Mandatory-removal publication was tested through the real repository, not a complete manual eligibility workflow. Audit scans report 269 backend heuristic leads after the upstream merge and three native-input UI leads (two existing advising-rule controls and the existing payment radio); counts are not verified defects.

Read-only shared-data preflight: existing five extra-hours records and EGP 1,800 balance preserved. No shared fixture writes, no main mutation, and no push. Small upstream verification fixes use Mongoose set for document arrays, preserve search narrowing, and clear UI errors on successful loads to satisfy lint. The live verification script was not executed.

Manual acceptance: [PROFILE-MANUAL-TESTS.md](PROFILE-MANUAL-TESTS.md) covers all eleven requirements with accounts, prerequisites, actions, expected outcomes and explicit blocked cases. Manual acceptance remains the next gate before merge/submission.

## Financial-reversal pending-action producer - 18 November 2026

Requirement 120 financial-reversal submissions now publish in-app notifications to every active Coordinator in the request-submission transaction. Event key: financial-reversal:<requestId>:submitted:v1. Category financial, related entity financial_reversal_request, action URL /coordinator/financial-reversals. The existing publishOnce method and recipient/event unique index provide deduplication; publication failure rolls back submission. Tests verify two active recipients, exclude an inactive Coordinator, and exercise the actual notifications feed in the production browser. For the colleague's student post-execution producer, both direct reversals and approved requests execute through ExtraHoursFinancialReversalMongoRepository.reverseRecord, whose optional session joins the review transaction. See [Financial reversal requests](FINANCIAL-REVERSAL-REQUESTS.md).

18 November permission clarification: only Administrators can execute direct refund/cancellation. Coordinators execute by approving pending requests. An Admin direct action still marks a matching pending request fulfilled. See FINANCIAL-REVERSAL-REQUESTS.md.

## 18 November 2026: extra-hours and reversal workflows integrated

Merged origin/main db5bbc0 (PR 47), preserving existing settlement, notification, attribution and navigation changes. ExtraHoursRequestRepository.create now saves the pending request and all-active-Coordinator notifications atomically. decide atomically saves the conditional pending decision and owning active student's notification, including courses, requested hours and Coordinator note. Stable request/event keys prevent duplicate decision notices; approval remains awaitingPaymentChoice and does not settle or assign courses. Repository composition preserves the service's existing authorization/eligibility rules and keeps database transactions out of the service. Dynamic publisher imports preserve upstream unit-test seams.

The upstream financialReversalRequest repository now supplies the previously missing pending student/assigned-Advisor request and Coordinator review workflow. Its existing transactional Coordinator publisher is retained (no second notice). Review approval composes the reversal in the same session, including our existing student refund/cancellation notice; publisher preparation occurs before the outer transaction. Direct staff reversals still fulfill pending requests and notify the student atomically. Therefore the previously deferred 117/120 source integrations are now connected; historical missing-workflow statements below are superseded. All-active-Coordinator routing remains the explicit assumption.

Verification: 551 default tests passed, nine opt-in skips; production build/TypeScript and lint passed. Isolated extra-hours repository tests cover two active Coordinators, excluded recipients, competing decisions, approval/rejection content and transaction rollback on publication failure. Production Edge notification checks at 1280/900/390px passed for Coordinator and student feeds. Seven real reversal persistence tests passed, including student refund notice after reviewed execution; payment persistence/production browser regression passed. Backend audit baseline 286 heuristic leads after merge; see final scan result. No shared database writes or fixture resets. Full new submission/review UI manual acceptance remains outstanding, as does genuine Paymob sandbox verification.

Manual instructions: PROFILE-MANUAL-TESTS.md latest section supersedes earlier unavailable-workflow blockers. Main was merged into the feature branch, not modified remotely. Preserve user .vscode untracked files. No UI redesign in this integration.

18 Nov final verification addendum: reviewed-reversal production browser flow also passed (eight tests total including persistence); backend audit stayed at 286 heuristic leads before/after integration, with no new scan leads. Notification integration preserves existing recipient/session validation; the scan count is not a defect count.

## App-bar bell (25 Nov 2026)

`src/components/navigation/notificationsMenu.tsx` shows the unread count on every signed-in page and links directly to `/notifications` (an earlier dropdown version was replaced the same day at the user's request). It reads the count with `GET /api/notifications?limit=1` on each page change and every 60 seconds. No API or schema changes.

## Page cleanup (26 Nov 2026)

At the user's request `/notifications` is a single column: the header Refresh button, the "Still to read" card and the "Your university account" card were removed (the feed still auto-refreshes every 10 seconds, on focus and on reconnect, and Retry remains on load errors). The app-bar bell badge is now the only unread counter: `notificationsView.tsx` dispatches the `notifications:unread` window event (`NOTIFICATIONS_UNREAD_EVENT` from `notificationsMenu.tsx`, detail = unread count) whenever the feed's `unreadCount` changes, so marking an item read updates the bell immediately instead of on the next page change or 60-second poll.

Follow-up (26 Nov 2026): unread items show a small `primary` dot at the right end of the category row (`.unread-dot` in `globals.css`: a `primary-container` halo plus a soft primary glow that breathes every 2.4s, still under reduced motion) and a semibold title, with screen-reader text "Unread"; read items show no badge. The Read/Unread status badges were removed from `notificationList.tsx`. The page's status filter is now **All / Unread** only, because requirement 5 asks only to view notifications and mark them read. The API still accepts `status=read`, so no backend or test change was needed.

## Requirement 118 probation warning (27 Nov 2026)

`src/repositories/academicStanding.repository.ts` publishes one `academic` notification ("Academic probation warning", link `/profile`, key `student:probationWarning:<academic_standing_records id>`) to an active Advising Student when a Coordinator saves the second consecutive probation semester. It publishes through `notificationRepository.publishOnce` inside the standing transaction, so it does not use `studentNotification.utils.ts`. The matching email is sent after commit; see `docs/DATABASE.md` → `academic_standing_records`.
