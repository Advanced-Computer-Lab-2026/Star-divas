# Own notifications — requirement 5

Implemented 9 October 2026 as stage 2 of the Profile plan. All five roles can open **Notifications** from their signed-in navigation. The Sprint 1 acceptance pass added focused service/HTTP tests for owner-scoped listing, cursor binding, mark-read ownership, and cross-site mutation rejection. The configured collection and all four documented indexes were inspected; it is currently empty, so persisted mark-read behavior still requires a seeded browser walkthrough.

## Behavior and UI

- The feed displays only the signed-in recipient's messages, newest first.
- Read/unread and category filters combine. The unread summary is the total across all categories, independent of filters.
- Pages default to 20 records and use a stable creation-date/ObjectId cursor, not increasing database offsets. API limits range from 1 to 50. Refresh returns to the newest page; changing filters resets pagination.
- Explicit **Mark as read** updates MongoDB. Repeating it preserves the first read timestamp. Failed writes show an error and leave the displayed state unchanged; successful writes update the count and remove the row from the Unread filter.
- Opening the feed, following a detail link, and link prefetching never mark a notification read. Detail links have prefetch disabled.
- Links are restricted to local application page prefixes and the recipient's current role. External, protocol-relative, API/logout and unsafe encoded URLs are suppressed. Linked pages/APIs retain responsibility for their own object-level authorization.
- Loading, empty, unavailable-database, expired-session, error and retry states use shared primitives. Titles/messages are rendered as text. Dates are displayed in Cairo time.
- The compact layout follows the confirmed schedule/profile styling: white feed cards, coral unread-summary card, cream account card, shared tokens and responsive stacking.

## HTTP contracts

Both endpoints use `getAuthenticatedActor(request, { allowDemo: false })`, which re-reads the active account and checks session revocation. The service checks active status and recognized roles. Responses are private/no-store with `Vary: Cookie`.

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

Existing advisor membership notices read `advisor_emails` and remain unchanged. Requirements 117–121 event integrations and email delivery are outside this requirement-5 stage. An empty `notifications` collection correctly produces an empty feed; sample records belong in the isolated final-stage fixtures.

## Database and integration changes

The new collection and indexes are documented in [DATABASE.md](DATABASE.md). The optional stored `eventKey` supports existing records, while all new publisher calls require one. Mongoose initialization establishes declared indexes under the repository's default index behavior; deployments disabling automatic indexes must provision these indexes before producers run. Do not run `syncIndexes` against shared data casually.

Shared edits: add `/notifications` for all roles in protected paths; add the navigation link using the verified actor; reduce desktop navigation spacing to accommodate it; add category labels. The existing profile navigation test's expected normal-student links now includes Notifications. No dependency, environment, login or existing membership/email behavior changed.

## Verification and remaining stage

- Route type generation, TypeScript and targeted ESLint passed on 9 October 2026.
- UI/backend source audit completed. The two UI scan leads are deliberate full signature-card surfaces. Five new backend scan leads were reviewed: delegated route error handling (2), API error-class imports (1), Zod error formatting (1), and a query-only status enum (1). No new confirmed layer/schema drift was found; the repository-wide scan still reports inherited leads. Routes delegate authorization/query work to service/repository layers.
- The Sprint 1 acceptance suite now covers recipient-bound listing/cursors, owner-scoped mark-read, unread-count updates, and cross-site mutation rejection. The configured collection/index state was inspected without inserting notifications. A real seeded browser mark-read walkthrough remains outstanding.
- Final-stage checks must cover all five roles; two recipients and guessed IDs; tampered/demo/expired/revoked cookies; absent/foreign origins; body/ID/query validation; equal-timestamp pagination; changing filters; empty and unavailable database states; concurrent repeated mark-read preserving readAt; publisher duplicate/concurrent deliveries; unsafe links; reload persistence; keyboard/mobile layouts and the wider navigation.
- The prior profile-only verification remains in [PROFILE.md](PROFILE.md); it does not establish notification behavior. The Atlas access issue from local setup remains unresolved.
- The subsequent requirement-89 wallet reader is now implemented; see [Wallet](WALLET.md). The final integration checks remain deferred. Wait for the user's instruction before moving on.
