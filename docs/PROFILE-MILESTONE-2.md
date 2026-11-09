# Omar Shereef — Profile Milestone 2

## Scope and order

Implement requirements 88, 90, 91, 92, 93, 94, 95, 97, 117, 119 and 120 in that order, with one meaningful verified commit per requirement where practical. Existing Sprint 1 profile, notification feed and wallet reader are preserved. No other member's requirement is claimed as Omar's work.

| Requirement | Commit title/message | Status |
| --- | --- | --- |
| 88 | `feat(extra-hours): display approved requests and itemized costs` | Reader implemented; verification below |
| 90 | `feat(settlement): add payment and installment choice` | Choice UI/API/persistence implemented; payment/deferral execution remains 91/92 |
| 91 | `feat(payments): add wallet and Paymob sandbox payments` | Pending |
| 92 | `feat(settlement): confirm next-installment deferred charges` | Pending |
| 93 | `feat(payments): support failed gateway payment retries` | Pending |
| 94 | `feat(receipts): add payment and deferred confirmation downloads` | Pending |
| 95 | `feat(extra-hours): display decision and settlement history` | Pending |
| 97 | `feat(payments): display student payment and charge history` | Pending |
| 117 | `feat(notifications): connect student domain events` | Pending |
| 119 | `feat(notifications): connect advisor assignment and slot-change events` | Pending |
| 120 | `feat(notifications): connect coordinator action requests` | Pending |

For each step: implement frontend/API/persistence integration, test appropriate business/permission rules, update relevant docs and AGENTS.md, then commit exact files. Do not create empty commits to meet a count.

## Agreed assumptions — discuss with team ASAP

- Omar selected **Paymob sandbox**, using hosted checkout and verified provider callbacks. No browser return URL may settle a payment. Sandbox credentials must stay in ignored environment configuration; real provider testing still needs setup.
- Omar authorized a provisional **university-configured installment source**. Resolve the next eligible installment server-side; snapshot its identity/label/due date when confirming. With no configured applicable installment, leave the request Awaiting Payment Choice and show deferral unavailable. Never invent a university date or let a student supply the installment label. **Team discussion ASAP:** configuration owner, eligibility/overdue policy, actual evaluation dates and billing-system integration.
- Read the documented `extra_hours_requests` collection used by other features. Approval alone must not activate hours/courses. Future successful payment/deferral will activate eligibility; slot assignment remains in scheduling. Coordinate the entitlement representation with Omar Khaled, and retain request attribution on slots for Yahia's reversal flow.
- Reuse current wallet/financial-record/refund semantics. A payment and its wallet/entitlement effects must be atomic and idempotent; do not rewrite a refunded debit into a credit.
- Connect notification producers that exist, and explicitly track missing teammate producers. An unconnected helper is not completed notification delivery. Requirement 120's actionable financial-reversal request has no documented submitting workflow yet; confirm that seam with Yahia rather than treating an already completed refund as a pending request.

## Requirement 88 — approved extra-hours reader (10 November 2026)

Page: `/student/extra-hours`, visible through **Extra hours** only to Advising Students. API: `GET /api/extra-hours/me?limit=10&cursor=...`.

The signed cookie chooses the active account, which the service re-reads. The stored student ID scopes every repository query; callers cannot select a user/student. Only Coordinator-approved requests are returned. Historical approved requests remain visible after payment/deferral/refund. The DTO includes term, course codes, hours, repeat/new classification, stored price per hour, subtotals, total, Coordinator note/decision date, submission date and settlement state. Internal user IDs, raw financial records, credentials and private academic data are excluded.

Stored prices are approval snapshots, not recalculated from today's rates. Validate nonnegative/two-decimal money, positive hours, unique courses, each subtotal, total and summed hours before display. Missing or inconsistent financial fields yield a safe 503 instead of fabricated prices or a fabricated payable status. An unrecorded decision date is labelled explicitly. Nothing is written, seeded, activated or charged by viewing the page.

Pagination is bounded to 1–50 (default 10), ordered by descending `submittedAt` and `_id`, with an opaque cursor containing owner identity/date/ID. Both current user and stored student ID must match the cursor. Unknown/repeated queries are rejected. Responses are `{ success: true, data: { items, nextCursor } }`, with `Cache-Control: private, no-store` and `Vary: Cookie`. 400 = invalid query/cursor; 401 = signed out/inactive; 403 = wrong role; 503 = unavailable database or financial data; unexpected failures return a generic 500.

Layers: page/components → `studentExtraHoursApi.ts` → strict validator and injected `StudentExtraHoursService` → server-only `StudentExtraHoursRepository` → existing User model/documented extra-hours collection. No incomplete second schema is registered for another member's future writer. The repository uses a bounded projection, native collection reads and no mock fallback. The ordered page-role map protects the specific route before `/student`.

Shared changes: Advising Student navigation gained Extra hours; `PROTECTED_PATH_ROLES` gained the specific advising-only page prefix. Native dates render in Africa/Cairo. UI uses PageShell, PageHeader, SectionHeading, Alert, EmptyState, SecondaryButton and shared Tailwind tokens, with stacked itemized course rows to avoid mobile-wide tables.

Approval-writer handoff: persist `studentId`, `coordinatorDecision: approved`, valid `submittedAt`, `academicYear`, itemized `courses`, requested hours and total, and an explicit documented settlement state. This reader does not create a request or silently fix incomplete shared records. Do not create payment buttons until their server mutations are implemented.

### Verification

- Ten focused tests in `tests/studentExtraHours.test.ts`: exact itemization, owner selection, role boundaries, live account recheck, missing identity, cursor binding, invalid arithmetic/data, strict HTTP queries/cache, safe text rendering and navigation.
- Full default suite: 430 passed, five opt-in skips (including the new local persistence test), zero failures. Full lint passed.
- Focused UI drift scan: zero findings. Backend trace follows documented layers; native collection access remains confined to the repository.
- Production build including TypeScript passed after removing only the stale ignored generated validator for a deleted preview route and restoring the already-declared Playwright package locally (`npm install --no-save --package-lock=false --ignore-scripts playwright@1.64.1`). Neither manifest nor lock changed; npm also refreshed installed transitive packages. The dependency refresh motivated the final suite/build rerun.
- Real MongoDB check passed: `tests/studentExtraHoursPersistence.test.ts` starts its own loopback-only MongoDB in a disposable temp directory, inserts fictional records, verifies exclusion of another student's requests and pending/rejected requests, traverses tied-date pages with no duplicates, checks private projections and proves reads leave the collection unchanged. It stops its owned process and deletes only its verified temporary directory. Run explicitly in PowerShell: `$env:STUDENT_EXTRA_HOURS_TEST_MONGOD='C:\Program Files\MongoDB\Server\8.2\bin\mongod.exe'; node --import ./tests/support/serverOnly.mjs --import tsx --test tests/studentExtraHoursPersistence.test.ts`. It never reads `.env.local` or accepts a shared MongoDB target.
- UI scan: zero findings. Repository-wide backend scan: 222 heuristic leads; new API-adapter leads were reviewed (Zod belongs at the HTTP boundary, shared DB error-class imports map errors but perform no queries). Repository/runtime imports are server-only, matching the wallet reader pattern. The default WSL Bash could not start; scans ran successfully through installed Git Bash.
- No team database mutation, approval, payment or notification was performed. No production-browser success is claimed; browser layout/interaction checks and shared evaluation-data walkthrough remain unrun. Playwright's browser executable is not installed locally.

Branch note: this checkout started clean on `Omar'sBranchSprint2` at `60c2c25`; implementation uses feature branch `feature/profile-settlement`. Earlier planning commits discussed in chat are absent from this checkout's starting history; do not claim they were merged or replace the user's branch.

## Requirement 90 — payment or installment choice (10 November 2026)

The approved-request card now offers native, labelled **Pay now** and **Next university installment** radios and **Save payment choice**. A selection is not a successful payment or confirmed deferred charge. The page explicitly explains that no charge has been made and retains `awaitingPaymentChoice` until the payment (91) or installment-confirmation (92) action completes. Save/reload preserves the selected intention; it can be changed while the approved request is unsettled. This step does not resolve an installment date or call Paymob.

`PATCH /api/extra-hours/[id]/choice` accepts only `{ choice: "payNow" | "nextInstallment", expectedVersion: number }`, without query parameters. The active signed-in Advising Student is resolved again by account ID, and the stored student ID scopes the request. Foreign/missing requests share 404. Strict params/body, invalid JSON rejection, same-origin guard, private/no-store responses and safe errors mirror the existing API conventions. Wrong role/origin = 403; missing session = 401; invalid input = 400; stale version or ineligible state = 409; invalid financial data/database unavailable = 503.

`ExtraHoursChoiceService` revalidates approval, financial arithmetic, settlement state and absence of financial/reversal links. The server-only repository conditionally updates the single request only if it is still approved, awaiting a choice, has no settlement method/financial record/reversal, and its `paymentChoiceVersion` matches. One of two racing version-0 updates wins; the other gets 409. A choice update changes only `paymentChoice`, `paymentChoiceVersion`, `paymentChoiceUpdatedAt` and `updatedAt`; it cannot debit money, create a record or activate hours/courses. No transaction is needed for this single-document atomic preference update. Later settlement writers must revalidate the account/request/choice inside their own financial transaction; the choice itself grants no entitlement.

Compatibility: absent choice/version fields on historical records are projected as null/0 without writes. Null or malformed recorded versions are not silently repaired. New fields/enums are documented in DATABASE.md and constants; `settlementOption` remains reserved for actual wallet/gateway/installment settlement. Choice conflict/session errors disable the stale form and direct the student to refresh/sign in. Network/non-JSON failures do not claim success; a refresh reads the authoritative persisted choice.

Verification:

- Nine new focused tests in `tests/extraHoursChoice.test.ts` plus the existing ten reader tests pass: both choices, role/ownership/account checks, pending/rejected/settled guards, corrupt prices, stale/concurrent versions, strict input/origin/privacy and conditional UI.
- Full default suite: 439 passed, five opt-in skips, zero failed. Lint and production build/TypeScript passed.
- Extended disposable MongoDB test passed: one winner for racing choices, version progression across changes, persisted reload, no updates after settlement, unchanged approval data, wallet, financial records and schedules.
- Production-browser path passed using the installed Microsoft Edge channel, real login and isolated local fixtures: both options saved, next-installment selection persisted through reload, no page overflow at 1280/900/390px. The fixture disables reminder scheduling, starts its own loopback MongoDB/Next server, and cleans its owned processes/temp directory. Opt in with `STUDENT_EXTRA_HOURS_TEST_BROWSER=1` alongside `STUDENT_EXTRA_HOURS_TEST_MONGOD`, then use the persistence test command above; run after `npm run build`.
- UI scan: one reviewed native-radio lead (there is no shared radio primitive; TextField is not a radio-group replacement). Backend scan: 225 heuristic leads, with new adapter leads reviewed as shared error-class imports and HTTP-boundary Zod validation. Repository/runtime remain server-only. No team database changes, real charges, production keys or notifications.
