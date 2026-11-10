# Omar Shereef — Profile Milestone 2

## Ready-to-run manual fixture — 10 November 2026

Meeting follow-up: original DMET 706 fixture is now Paid by the user's test, leaving EGP 1,800; do not reset it. User requested another meeting test. Ran helper with `--meeting`: new idempotent tagged request `5f68d1ac967c3ad5c17a43bd`, CSEN 704, four hours × EGP 800 = EGP 3,200, Awaiting Payment Choice, note MEETING DEMO 88–92. The helper verifies a published offering, no existing assignment and no other request for this course. Existing pending/paid records, wallet/history and schedules were unchanged. Use `--apply --meeting` (or conservative `--cleanup --meeting` if unused) with the same confirmation variable; no balance reset. This request is reserved for the upcoming requirement-92 demonstration.

User requested runnable tests on the named existing accounts. Added only a labelled synthetic approved request `5df78f35fe8b9d4f754e24d3` for `advisingstudent@student.guc.edu.eg`, student ID `64-10001`, using its pending request's existing term and the canonical four-hour DMET 706 course. Rate EGP 800/hour, total EGP 3,200. Its Coordinator note says MANUAL TEST 88/90/91 and no real university billing. Original pending request `6ae4c1252e0d707e21f47d5b`, user credentials/profile and EGP 5,000 balance were preserved. No payment, charge or schedule addition was made by preparation.

Fixture helper: `scripts/seed-profile-payment-manual-test.mjs`. It requires `PROFILE_PAYMENT_MANUAL_CONFIRM=profile-payment-manual`, `.env.local` loading and `--apply` or `--cleanup`. Deterministic tagged identity makes apply idempotent without resetting used data. Cleanup refuses after a choice/version change, payment, gateway attempt or related schedule activity; it never resets a wallet or deletes financial history. Apply requires the expected account, staff, pending request, term, canonical course and untouched balance; no guesses/seeding unrelated users.

Explicitly provisioned the declared financial-reference/payment-attempt indexes through the guarded payment-index script. Verified with the running production server on port 3100: real login 200, own approved request read 200 with exact course/rate/total/awaiting status, wallet read 200 with EGP 5,000. No credential values were recorded. Paymob remains unconfigured; no real sandbox payment is claimed.

Manual steps: sign in as the Advising Student → Extra hours → Refresh → verify labelled 4 × EGP 800 = EGP 3,200 → save Pay now/reload → save Next university installment/reload (no charge) → switch/save Pay now → Wallet → Confirm wallet payment. Expected after the user's payment: Paid/active status, exactly one EGP 3,200 debit, wallet EGP 1,800; repeated refresh adds no debit. Do not pay before finishing the choice/reload checks. Admin/Coordinator/Advisor/Normal Student are denied this student-only page. Existing wallet rows predate this fixture.

## Scope and order

Implement requirements 88, 90, 91, 92, 93, 94, 95, 97, 117, 119 and 120 in that order, with one meaningful verified commit per requirement where practical. Existing Sprint 1 profile, notification feed and wallet reader are preserved. No other member's requirement is claimed as Omar's work.

| Requirement | Commit title/message | Status |
| --- | --- | --- |
| 88 | `feat(extra-hours): display approved requests and itemized costs` | Reader implemented; verification below |
| 90 | `feat(settlement): add payment and installment choice` | Choice UI/API/persistence implemented; execution covered by 91/92 |
| 91 | `feat(payments): add wallet and Paymob sandbox payments` | Implemented; real Paymob round trip pending test configuration |
| 92 | `feat(settlement): confirm next-installment deferred charges` | Implemented; configured source/policy provisional; meeting ready |
| 93 | `feat(payments): support failed gateway payment retries` | Implemented/tested locally; genuine Paymob round trip still needs configuration |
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

## Requirement 91 — wallet and Paymob payment (10 November 2026)

Saved Pay now choices offer Wallet and Paymob sandbox, with the full amount before confirmation. Wallet success reloads authoritative Paid/active status. Paymob requires a billing phone and redirects to hosted checkout; the app never collects card data. No split payment. Pending checkout locks alternative payment/choice. Failed attempts remain recorded; retry controls remain requirement 93.

### API and implementation

- `POST /api/extra-hours/[id]/pay`: `{ method: "wallet", expectedVersion }` or `{ method: "gateway", expectedVersion, phone }`, strict body/params, no queries or client amounts/identity/card data. Signed active owning Advising Student and same-origin required. Success returns paid status/reference/amount/method or checkoutUrl. Safe errors: 400 input; 401 session; 403 role/origin; 404 foreign/missing request; 409 stale/ineligible/pending; 422 funds; 503 configuration/data/provider unavailable; generic 500 otherwise. Responses are private/no-store.
- Layers: thin routes → `extraHoursPaymentApi` → validators and injected `ExtraHoursPaymentService` → session-bound `ExtraHoursPaymentRepository` → existing User/FinancialRecord and documented collections. Types/errors/runtime are separate feature modules. Server-only PaymobClient uses native fetch; no new package.
- Wallet transaction re-reads account, approval, itemized arithmetic, saved choice/version, term/course references and recorded balance. It conditionally debits, inserts one uniquely referenced payment/resulting balance and links/marks the request paid with activatedAt. Replay returns its matching existing payment. Any failure rolls back everything; different requests cannot spend the same funds.
- Gateway creation durably claims the request/attempt before the external call (no transaction spans network I/O). The returned order binds to the claim. No wallet debit or entitlement before verified payment. Network/rejected/malformed responses or interrupted binding remain claimed for reconciliation; do not unlock on timeout or blindly retry a possibly chargeable intention.
- `POST /api/payments/paymob/callback?hmac=...` is provider-authenticated, not session/Origin authenticated. Strict transaction parsing and constant-time HMAC-SHA512 use the documented field order, configured integration, bound order and exact EGP amount. Neither the return URL nor unsigned merchant metadata can settle a request. Verified success atomically inserts payment/activates request; failed callbacks retain failed records and Failed status. Pending/auth-only/refund/void/child callbacks cannot create entitlement. Duplicate success is idempotent; a later success for the same failed attempt retains failure history. Replay after a platform refund does not reactivate. Raw callbacks/card data/checkout secrets are not stored/logged.

### Activation and teammate handoff

Omar's assumption: the paid approved request is course/hour entitlement; meeting selection remains staff scheduling. Current settlementStatus plus the matching ledger entry determines eligibility, not retained activatedAt alone. `scheduleSlotAssignment.repository.ts` now blocks unpaid extra-hours courses, requires exactly one matching paid/deferred request and ledger entry, touches the request in the seat/schedule transaction to conflict with refunds, and stamps assignedSlots.extraHoursRequestId. Staff slot replacement preserves attribution. Existing reversal removes/releases attributed slots and revokes eligibility. No guessed slots/capacity changes at payment time; no legacy/duplicate request migration. Preserve the shared repository's existing non-server-only test seam.

### Setup — not executed against shared data

1. Privately check the `.env.local` target. Writers require MongoDB replica-set/sharded transactions and explicit indexes. PowerShell: `$env:EXTRA_HOURS_PAYMENT_INDEX_CONFIRM='payment-indexes'; node --env-file=.env.local scripts/provision-extra-hours-payments.mjs`. This guarded script only creates declared financial-reference/attempt indexes, without balance/record changes or syncIndexes. Missing indexes disable writers. Duplicate legacy references require review, not automatic deletion.
2. Add `.env.local` values from `.env.example`: PAYMOB_SECRET_KEY (`sk_test_...`), PAYMOB_PUBLIC_KEY (`pk_test_...`), test PAYMOB_INTEGRATION_ID, PAYMOB_HMAC_SECRET and PAYMOB_APP_ORIGIN (public HTTPS origin without trailing slash). Live keys rejected. Callback path `/api/payments/paymob/callback`; return page `/student/extra-hours`. No real keys were inspected/written in this change.
3. Reconcile uncertain attempts with Paymob before any reset. No automatic reconciliation tool or real sandbox round trip has been verified. Requirement 93 must preserve uncertainty and late-success safety when adding retries.

Official references: [Intention API](https://developers.paymob.com/paymob-docs/intention-apis/create-intention), [callbacks](https://developers.paymob.com/paymob-docs/developers/transaction-callbacks), [HMAC field order](https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback).

### Verification

- 13 new tests in `tests/extraHoursPayment.test.ts`; full suite **452 passed, six opt-in skips, zero failures**. Tests cover exact balances/replay/rollback, permissions/foreign IDs, approval/choice/version/price guards, checkout locks/configuration, pending/failure/late success, callback duplicates/mismatches, independent HMAC vector, strict input and HTTP errors.
- `tests/extraHoursPaymentPersistence.test.ts` passed on its owned disposable loopback replica set: duplicate wallet replay, competing spends, injected post-debit failure, unpaid-course blocking, gateway lock/amount/idempotence, paid assignment/replacement attribution, refund cleanup/revocation and no reactivation after refund. Real adapter payload/response checked with stubbed HTTP transport; this is not a real Paymob payment.
- Real-login production Edge browser: successful wallet confirmation at 1280/900/390px, final balance correct, no overflow; unconfigured Paymob did not claim. Existing 88/90 persistence/browser regression also passed. Owned databases/Next processes/temp directories cleaned; no shared-data mutation.
- Reproduce after `npm run build`: set EXTRA_HOURS_PAYMENT_TEST_MONGOD to local mongod.exe, optionally EXTRA_HOURS_PAYMENT_TEST_BROWSER=1, then `node --import ./tests/support/serverOnly.mjs --import tsx --test tests/extraHoursPaymentPersistence.test.ts`. It never reads `.env.local` or accepts a shared DB target; test server overrides credentials/reminders/Paymob configuration.
- Lint, build/TypeScript and provisioning syntax checks passed. UI scan retains one reviewed native-radio lead; backend callback session/catch leads are expected for HMAC verification and delegated adapter error handling. Existing duplicate course-index/deprecated-new warnings observed in scheduling models, without test failure.
- Outstanding for Paymob: real test credentials/public callback round trip and operational reconciliation. Deferred confirmation is covered by requirement 92 below; receipts and notification production remain later steps.

## Requirement 92 — next-installment confirmation (10 November 2026)

After saving Next university installment, the card previews the server-resolved label, Cairo due date and approved amount. Confirm next installment is a separate explicit financial action. No configured future installment means unavailable, leaving the request unchanged. No inferred term/date or student-entered billing label. Confirmation creates one outstanding deferred charge, activates approved courses/hours and shows Deferred to next installment, never Paid. Wallet balance/history do not change. Reference, amount, installment, due date and confirmation time survive reload; PDF remains requirement 94.

`GET /api/extra-hours/[id]/installment` returns available preview, unavailable message or the owning student's existing confirmation. `POST` accepts only `{ expectedVersion, installmentId, installmentVersion }`. Same strict signed-session/ownership/Origin/private-response/error boundary as payments. Client amounts/identities/labels/dates rejected. Wrong role, foreign request, stale choice/source, pending gateway, paid/refunded/ineligible request or malformed financial data cannot defer. Missing/invalid source yields a nonmutating unavailable response (confirmation 503).

The transaction re-reads account/request/source, checks Next installment choice and both versions, touches the active account, conditionally advances source version, inserts `deferredCharge`/`installment`/`deferred` reference `EH-D-<requestId>`, and links/activates the request as deferredToNextInstallment. It never calls Paymob/debits wallet. Failure rolls back config version, charge and activation. Duplicate/concurrent confirmation returns one matching record. Financial snapshots installmentId, installmentPeriod, installmentDueAt, installmentVersion and confirmedAt remain unchanged by configuration edits. Legacy records without snapshots fail safely rather than borrowing today's configuration.

Provisional source: new server-only UniversityInstallment model/collection with explicit studentIds, active flag, label, dueAt, version. Select earliest active future dueAt, stable ID tie-break. Configuration edits must increment version; confirmation advances it for transactional conflict detection. No normal-request provisioning. Explicit index added to guarded payment setup script. No Administrator billing CRUD or real university integration claimed. Team source/policy/ownership discussion remains ASAP; demo date below is synthetic, not official billing policy.

Existing assignment guards accept deferred entitlement; existing cancellation cancels the charge/request and removes attributed additions without wallet credit. Deferred and paid remain mutually exclusive. Notifications wait for requirement 117.

Verification: seven new focused cases (20 payment/installment cases total), full suite **459 passed/six skipped/zero failed**, lint/build/TypeScript pass. Owned disposable-replica-set tests pass: absent/expired/inactive/foreign source, stale source version, racing/repeated confirmation, rollback, immutable snapshot, wallet nonmutation, no wallet payment after deferral, assignment and deferred cancellation. Production real-login Edge tests at **1280/900/390px** pass for preview/confirmation/reload and wallet regression, no overflow; owned processes/temp data cleaned. UI: one reviewed existing native-radio lead; backend 232 heuristic leads, new route delegates error handling. Reuse the payment persistence test command with EXTRA_HOURS_PAYMENT_TEST_BROWSER=1 after build.

### Meeting setup and exact manual test

Guarded `scripts/seed-installment-meeting-test.mjs` requires INSTALLMENT_MEETING_CONFIRM=installment-meeting and --apply/--cleanup. It is idempotent, preserves earlier applicable configuration and refuses cleanup after use/linked charges. Ran apply: source **9be05533c569a3183f7063af**, only student **64-10001**, label **MEETING DEMO — December 2026 installment (synthetic)**, due **1 December 2026, 12:00 Cairo**. No balance/request/charge changed in source preparation; lookup index provisioned explicitly. No credentials stored.

The fresh CSEN 704 meeting request **5f68d1ac967c3ad5c17a43bd** remains Awaiting payment choice/choice null, zero charges, total EGP 3,200. Original pending request and paid DMET 706 preserved; wallet EGP 1,800. Production app restarted on http://127.0.0.1:3100 with reminders disabled; real login/readback 200, source active/version 0. Setup deliberately does not confirm it.

1. Sign in as the existing Advising Student → Extra hours → Refresh. Locate MEETING DEMO 88–92, **CSEN 704**, 4 × EGP 800 = EGP 3,200. Old DMET 706 remains Paid.
2. Select Next university installment → Save payment choice. Expect the synthetic December installment, date and EGP 3,200; wallet unchanged at EGP 1,800.
3. Click Confirm next installment. Expect Deferred to next installment, explicit unpaid/outstanding charge, reference **EH-D-5f68d1ac967c3ad5c17a43bd**, amount EGP 3,200 and confirmation time. Choice/payment controls disappear.
4. Reload then open Wallet. Confirmation persists; balance remains **EGP 1,800**, no new wallet debit, no second deferred charge on refresh.
5. Optionally sign in as Coordinator/Administrator → Financial records → search **64-10001**. Expect exactly one new EGP 3,200 installment/deferred record for the meeting request alongside the earlier paid wallet record. A deferred confirmation is not a paid receipt.

## Requirement 93 — failed/cancelled gateway retries (10 November 2026)

Approved own requests whose latest gateway attempt is Failed/Cancelled now show Retry gateway payment, billing phone and Retry Paymob payment. `POST /api/extra-hours/[id]/retry` accepts only `{ expectedVersion, attemptId, phone }`, with the existing signed-active-owner/Origin/strict-body/private-response boundary. No client amount, reference, method, status or identity override. It revalidates the live approval, prices, choice/version, absence of successful financial/reversal links and reconciliation flags, and the matching latest attempt's user/student/request/amount, terminal state and server-verified terminal timestamp. Pending/creating/unknown, paid/deferred/refunded/reversed, foreign, stale and unverified attempts cannot retry.

The transaction links the old attempt's supersededBy to a fresh attempt, preserves the old status/transaction/evidence/financial row, claims the new attempt on the request, advances choice version and returns the request to awaitingPaymentChoice. Only after commit does it call Paymob's normal Intention API and bind the new order. A second stale submission cannot create another intention. Missing configuration fails before changing the request. Provider timeout/uncertain response leaves the new claim pending; never clear it or old evidence on a timer. The service rechecks reconciliation before returning a new checkout URL. No wallet effect or entitlement until verified success.

Callbacks retain failed/cancelled financial records (`PM-FAIL-<transactionId>` / `PM-CANCEL-<transactionId>`), suppress repeated/out-of-order terminal references, and record terminalVerifiedAt. Cancellation qualification is conservative: a verified non-success voided standalone transaction; a browser back/return/cancel parameter alone is not proof. Old pre-93 failures without stored proof need a verified duplicate callback/reconciliation, not invented proof. A late failure on a superseded order cannot fail the current checkout. A late success is retained in an add-to-set reconciliationTransactionIds audit array, with attempt reconciliation state and request paymentReconciliationRequired/time; it does not silently apply hours again. Further payment/choice/assignment is blocked for review. This prevents duplicate application settlement, not a guarantee against all processor-side late charges; resolving/refunding such external exceptions remains operational reconciliation, never an automatic wallet credit.

Public own-request projection adds gatewayAttemptId and reconciliation flag; no card/provider secrets. The card displays a review notice when flagged and hides payment/retry controls. Shared assignment guard excludes flagged entitlements. Existing valid paid/deferred history is not reset or deleted.

Verification: eight new focused cases (28 payment/installment/retry tests total); full default suite **467 passed/six skipped/zero failed**. Lint/build/TypeScript pass. Owned replica-set tests verify racing retries create one new attempt, linked history/proof, cancellation retry, failed-claim rollback, unchanged wallet, old late-success evidence and no double activation. Production Edge at 1280/900/390px verifies failed/cancelled controls, phone/submit, missing-config feedback, no unintended new attempt and no overflow, alongside wallet/installment regression. Browser retry tests do not claim a real Paymob redirect/payment; genuine sandbox setup remains unconfigured. UI scan: one reviewed existing native-radio lead. Backend: 233 heuristics, new route delegates authentication/error handling to the existing adapter.

### Runnable manual examples

User's designated test account now has two clearly labelled **MEETING DEMO 93** examples, via guarded/idempotent `scripts/seed-gateway-retry-manual-test.mjs` (`GATEWAY_RETRY_MANUAL_CONFIRM=gateway-retry-manual`, --apply/--cleanup):

- Failed: request **eb979f5bba7c4b072eb1c785**.
- Cancelled: request **165353ad5e0f266d18d8039b**.

Each uses a synthetic failed/cancelled gateway record and unverified attempt, no paid charge or entitlement. Negative reserved provider-order IDs cannot match a valid positive-ID Paymob callback. No verified-terminal proof is fabricated, so these examples cannot become genuine payable retry attempts even after keys are configured. Cleanup refuses changed/linked activity and never resets balances or real history. Original pending, paid DMET 706 and deferred CSEN 704 records are preserved. Wallet remains EGP 1,800. No notifications or real gateway transactions were created.

Manual test now: sign in as the Advising Student → Extra hours → Refresh → find each MEETING DEMO 93 card → enter billing phone `+201000000000` → Retry Paymob payment. Expected: **Paymob sandbox isn't configured**; request remains Failed/Cancelled, wallet EGP 1,800, no new attempt/charge. Real-login readback 200 and this nonmutating 503 path were verified after restarting port 3100 with reminders disabled.

Full sandbox test once configured: use a genuine approved request, complete a failed/cancelled sandbox checkout and wait for its verified callback → retry with billing phone → a new hosted checkout opens → complete sandbox success → request Paid, exactly one successful charge/activation, old failure retained and wallet unchanged. Refreshing Paid must not offer retry. Leaving a checkout without verified termination must remain Pending. Keep synthetic diagnostic examples distinct from this end-to-end test.
