# Profile final verification and integration handoff

27 November final verification: 559 default tests pass (nine opt-in skips), five Jest tests pass; lint, production build and TypeScript pass. Disposable replica-set graduation/reversal/schedule checks pass (37 including schedule and reversal production-browser workflows); history/choice, payment/receipt and Coordinator/student-notice suites add four passing cases. Browser checks cover 1280/900/390px. The old schedule Read-label expectation was corrected to template dot/button state plus persisted API isRead and rerun successfully. Two scoped UI audit leads are the accepted template semibold heading and accessible native radio; backend scan remains a heuristic review aid. No shared data changes; genuine Paymob remains blocked on sandbox configuration. Prior dependency advisories remain a separate release concern.

26 November 2026: current template integration evidence and remaining acceptance dependencies are documented in [PROFILE-MILESTONE-2.md](PROFILE-MILESTONE-2.md#26-november-2026-template-integration-and-pm-feedback-current-state). Historical results below describe earlier commits.

10 November requirement 93: 467 default tests pass/six opt-in skips; 28 focused payment/installment/retry cases, disposable replica-set retry concurrency/rollback/history/late-evidence checks and production Edge failed/cancelled controls at three widths pass; lint/build/TypeScript pass. Real Paymob retry remains unverified without keys/callback. Two explicitly synthetic unverified diagnostic examples on the selected shared test account demonstrate controls/missing-config handling without charges, preserve EGP 1,800 and cannot be mistaken for genuine gateway proof. See PROFILE-MILESTONE-2 for IDs, exact manual instructions and limitations.

10 November Milestone 2 / requirement 92: 459 default tests pass/six opt-in skips, lint/build/TypeScript pass. Expanded payment fixture verifies next-source eligibility, versions, one deferred charge under concurrent/repeated confirmation, rollback, immutable snapshots, no wallet/gateway charge, assigned-course entitlement and cancellation without wallet credit. Production Edge covers preview/confirmation/reload at 1280/900/390px; disposable processes/data cleaned. User-requested shared setup created a fresh labelled CSEN 704 request and per-student synthetic December installment/index, preserving older pending/paid records and EGP 1,800. Real-login readback confirms zero charges on the meeting request; user performs confirmation. Policy remains provisional; PDFs remain requirement 94. See [Milestone 2](PROFILE-MILESTONE-2.md) for exact manual steps, IDs and commands. Historical verification below retains its original scope.

Original verification on **9 October 2026** on `ProfileFeatureBranch`, after the user's approval of the final testing stage. Scope: requirements **4, 15, 5 and 89** (own profile/advisor, notifications, and advising-student wallet). No additional feature was introduced.

> Follow-up: the user subsequently found that coordinator membership/assignment events were not connected to the feed. The initial checks below did not verify that cross-account producer path. It has now been fixed and verified: 189 default tests passed (2 opt-in skips), 10 local replica-set tests passed, and live browser reception from real coordinator API actions passed. See [Notifications](NOTIFICATIONS.md#cross-account-delivery-fix--9-october-2026).

## Original results

| Check | Result and boundary |
| --- | --- |
| Default `npm test` | 187 passed; one opt-in database test skipped without its explicit URI |
| `npm run test:profile:persistence` with isolated local MongoDB | 6 passed, zero skipped; real models, indexes, repositories and services |
| Production build / TypeScript | Passed |
| Full ESLint | Passed |
| Production HTTP profile regression | 84 assertions passed through real login and MongoDB |
| Production HTTP notifications/wallet | 121 assertions passed through real login and MongoDB |
| Browser walkthrough | Passed for the flows below; no browser console warnings/errors observed |
| Team Atlas preflight | Connection succeeded; active accounts exist in all five roles. Read-only inspection; no test accounts, notifications or ledger entries written |
| Older advisor `.cjs/.mjs` suite, outside `npm test` | 11 passed, 10 failed, 2 skipped; same inherited failures previously reproduced on untouched integration baseline `30daccb` |

The last row is an outstanding repository-wide issue, not a passing check. Those tests expect former demo/workspace identity and older term-filter validation. The advisor owner should update their expectations and explicitly resolve test discovery. No unrelated advisor implementation was changed.

## Coverage

| Area | Verified |
| --- | --- |
| Identity and privacy | All five roles; own-account/recipient filtering; foreign IDs and cursors; no caller-selected identity; demo, tampered, expired, deactivated and password-revoked sessions rejected; private/no-store responses |
| Profile | Existing role DTOs, advisor lifecycle, current-term status, missing fields, no credentials/private schedule details returned; 84 original live assertions rerun |
| Notifications | Status/category filters; global unread count; equal-timestamp pagination; no duplicate/missing page rows; repeated/concurrent read requests retain first readAt; guessed recipient IDs return 404; read survives reload |
| Notification publisher | Eight simultaneous deliveries of one event return the same record; retries preserve content, timestamps and read state; recipients remain independent; invalid/missing recipients and unsafe role links rejected |
| Mutation boundary | Missing/null/foreign Origin, cross-site requests, request bodies, malformed IDs and invalid/repeated queries rejected; empty Next.js PATCH streams accepted; LAN Host comparison covered by unit tests |
| Wallet | Advising students only, including denial for administrators; current balance independent of history page; foreign account/cursor denied; zero versus missing balance and missing student ID; missing resulting balances; money/data failures safely mapped |
| Ledger interpretation | Payment/debit and refund/credit aliases; original refunded payment remains a debit; gateway, installment, deferred, failed and cancelled records excluded; stable pagination; unique reference index tested |
| Read preservation | Financial records and account balances unchanged after wallet HTTP reads and paging |
| Rendering | Escaped text, safe action links, role menus, credit/debit signs and labels; API unavailable/error mappings covered in automated tests |

Browser checks used the production build with a disposable, loopback-only MongoDB and fictional login accounts. Verified desktop, tablet and phone layouts using 1280/900/390 viewport settings; no horizontal page overflow in the measured layouts. Checked notification read/reload, filter combinations, empty filtered results, next/previous pages, wallet detail navigation, current balance after paging/refresh, missing wallet data, zero/empty history, large balances and long references. Keyboard activation of the mobile menu and category dropdown worked. Advising-student, normal-student and administrator menus reflected their roles. Sign-out followed by Back remained at login.

Database-unavailable messaging was verified at the HTTP adapter/service level; a live database outage was not induced in the browser. This is not a full accessibility audit or load test. Real payment processing, outbox delivery and team evaluation-data correctness remain outside this reader/feed verification.

## Fixes made during verification

- Bounded money-normalization tolerance so very large values with material sub-piastre precision are rejected. The old relative tolerance accepted `20000000000000.125` and silently rounded it; the regression test now rejects it while accepting valid two-decimal numbers and harmless floating-point noise such as `0.1 + 0.2`.
- Replaced notification updates' deprecated Mongoose `new: true` option with `returnDocument: "after"`; real concurrent mark-read and publication tests still pass.
- Added persistent notification/wallet unit tests and an explicitly guarded database suite. No new production dependency, schema migration, account mutation feature or styling change.

## Reproduce the automated checks

Use the repository root with dependencies installed:

```powershell
npm test
npm run lint
npm run build
```

For persistence tests, start a disposable **local MongoDB replica set** instance, then specify a dedicated database:

```powershell
$env:PROFILE_TEST_MONGODB_URI = "mongodb://127.0.0.1:27017/acl_profile_integration_test?replicaSet=rs0"
npm run test:profile:persistence
Remove-Item Env:PROFILE_TEST_MONGODB_URI
```

The suite now includes transactional advising event tests and requires a replica set (use its actual set name in the URI). It does **not** start MongoDB for you or read `.env.local`. It refuses Atlas/SRV, non-loopback hosts, usernames and database names outside `acl_profile_integration_*`. It refuses existing fixture student IDs, histories or reserved TEST- references before inserting anything. It creates test indexes and fictional records, then removes its own records and disconnects. Use an isolated database: fixture prefixes and index provisioning are deliberately test-only. The ordinary suite skips this test unless the environment variable is explicitly present; use the dedicated script for an enabled run.

`tests/support/serverOnly.mjs` is a test-process preload that resolves only the `server-only` marker to Next's bundled server-side empty module. It does not replace authentication, MongoDB or application modules. Validation used Node 24.15.0 and the repository's installed dependencies.

The 205 production HTTP assertions and interactive browser walkthrough were separate final-stage checks against temporary local fixtures. The fixtures and their passwords are not committed application defaults and do not create accounts on the team's Atlas deployment.

## Integration handoffs before the team demonstration

1. **Authentication/account owner:** supply existing valid evaluation logins for each role. The earlier `profile.advising` preview account was absent from the team database during this preflight. Populate genuine role-specific account fields and term dates.
2. **Coordinator/advisor owner:** maintain assignment and membership records; Profile reads them after refresh. Confirm assigned, unassigned and removed/reassigned advisor examples on evaluation data.
3. **Notification event owners:** call the documented server-side publisher after authorized committed events, using stable recipient/event keys and a durable retry/outbox strategy. The feed does not generate events itself. Existing `advisor_emails` membership notices and email delivery remain separate.
4. **Payment/refund owner:** agree to the record interpretation in [WALLET.md](WALLET.md), provision financial indexes, and atomically write one movement plus the new user balance. Prove sufficient-funds handling, idempotency and refund-once behavior in the writer's own tests. The wallet page never invents history or alters balances.
5. **Integration owner:** review shared auth/navigation/constants changes, commit this verification stage, then merge through the team's normal process. Run the combined suite after merging and walk through the team's actual evaluation data before submission.

An empty feed/history is valid until the corresponding owners produce records. Successful local verification is not evidence that those external event/payment integrations have been completed.

## Source audit

The backend scan reports 139 repository-wide leads; it is a heuristic, not 139 confirmed defects. Profile/Notifications/Wallet leads were reviewed: thin routes delegate to tested handler factories, HTTP adapters import only database error classes, Zod is used there for formatting validation errors, and notification status is a query-only enum. Actual queries remain in server-only repositories; models match documented collections. No confirmed new layer/schema drift was found. The money fix is a pure shared utility used by the service/model. Existing UI token/card decisions remain unchanged; prior signature-color leads were intentional full-card surfaces.

## Suggested verification commit

Title: `test(profile): verify profile notifications and wallet integration`

Body:

- Add notification and wallet coverage for authorization, validation, pagination, privacy, rendering and money precision.
- Add opt-in local MongoDB tests for notification concurrency/idempotency and wallet persistence/index behavior.
- Reject material sub-piastre precision for large wallet values and update notification writes to the current Mongoose option.
- Document production HTTP/browser verification and remaining event, payment and evaluation-data handoffs.
- Validation: 187 default tests passed, 6 persistence tests passed, 205 live HTTP assertions passed, lint and production build passed.
- Known baseline: 10 failures remain in the separate legacy advisor suite.

Changes are left for the user's review and commit. No commit, push, merge or pull request was created by this verification stage.
