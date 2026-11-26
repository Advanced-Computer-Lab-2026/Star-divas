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


## Financial-reversal pending-action producer - 18 November 2026

Requirement 120 financial-reversal submissions now publish in-app notifications to every active Coordinator in the request-submission transaction. Event key: financial-reversal:<requestId>:submitted:v1. Category financial, related entity financial_reversal_request, action URL /coordinator/financial-reversals. The existing publishOnce method and recipient/event unique index provide deduplication; publication failure rolls back submission. Tests verify two active recipients, exclude an inactive Coordinator, and exercise the actual notifications feed in the production browser. For the colleague's student post-execution producer, both direct reversals and approved requests execute through ExtraHoursFinancialReversalMongoRepository.reverseRecord, whose optional session joins the review transaction. See [Financial reversal requests](FINANCIAL-REVERSAL-REQUESTS.md).

18 November permission clarification: only Administrators can execute direct refund/cancellation. Coordinators execute by approving pending requests. An Admin direct action still marks a matching pending request fulfilled. See FINANCIAL-REVERSAL-REQUESTS.md.


## App-bar bell (25 Nov 2026)

`src/components/navigation/notificationsMenu.tsx` shows the unread count on every signed-in page and links directly to `/notifications` (an earlier dropdown version was replaced the same day at the user's request). It reads the count with `GET /api/notifications?limit=1` on each page change and every 60 seconds. No API or schema changes.

## Page cleanup (26 Nov 2026)

At the user's request `/notifications` is a single column: the header Refresh button, the "Still to read" card and the "Your university account" card were removed (the feed still auto-refreshes every 10 seconds, on focus and on reconnect, and Retry remains on load errors). The app-bar bell badge is now the only unread counter: `notificationsView.tsx` dispatches the `notifications:unread` window event (`NOTIFICATIONS_UNREAD_EVENT` from `notificationsMenu.tsx`, detail = unread count) whenever the feed's `unreadCount` changes, so marking an item read updates the bell immediately instead of on the next page change or 60-second poll.

Follow-up (26 Nov 2026): unread items show a small `primary` dot at the right end of the category row (`.unread-dot` in `globals.css`: a `primary-container` halo plus a soft primary glow that breathes every 2.4s, still under reduced motion) and a semibold title, with screen-reader text "Unread"; read items show no badge. The Read/Unread status badges were removed from `notificationList.tsx`. The page's status filter is now **All / Unread** only, because requirement 5 asks only to view notifications and mark them read. The API still accepts `status=read`, so no backend or test change was needed.
