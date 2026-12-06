# Own wallet — requirement 89

30 November 2026 user-authorized test funding: added **EGP 5,000** (not a reset) to Mariam Advising, `advisingstudent@student.guc.edu.eg` / `64-10001`. Balance changed **EGP 1,800 → EGP 6,800**, atomically with one standalone `walletCredit`, wallet/paid, reference `TEST-WALLET-5000-20261130-64-10001`, resulting balance EGP 6,800. Record tagged `wallet-receipt-test-credit-20261130-5000` and labelled synthetic test funds, not real money. Deterministic record ID/reference guards against duplicate execution. Independent database readback verified the credit amount, resulting/current balances and exactly one reference match; diff check passed. No payment was performed and no earlier ledger row was changed. Student may now pay WALLET RECEIPT TEST / DEMO 842 (request `3a258cd492f24bc90b3bc5cd`, EGP 3,200) through the app, then view/download its receipt.

Requirement 93 (10 November): gateway retry does not debit/credit wallet; failed/cancelled gateway financial records are not effective wallet movements. Late conflicting success is retained for review, never automatically credited or applied twice. Local replica-set/browser checks verified nonmutation; labelled shared diagnostic examples preserve EGP 1,800. See PROFILE-MILESTONE-2 for actual sandbox limitations.

Requirement 92 (10 November): confirming next installment creates a deferred charge/active request without changing wallet balance or effective wallet history; its cancellation never credits wallet. Replica-set and production-browser tests verified this. Meeting preparation preserved EGP 1,800; the user performs confirmation, not setup. See [Milestone 2](PROFILE-MILESTONE-2.md).

10 November writer update: requirement 91 initiates wallet payment from `/student/extra-hours`, with an atomic sufficient-funds debit, one linked payment/resulting balance and request activation. The wallet screen remains read-only; Paymob never debits it. Paid-slot attribution survives assignment/replacement and was tested through refund-to-wallet on an isolated replica set. This supersedes the historical reader-only handoff below for wallet/gateway writers. Shared-index provisioning/real Paymob round trip remain unrun; deferred confirmation remains requirement 92. See [Milestone 2](PROFILE-MILESTONE-2.md).

Implemented 9 October 2026 as stage 3 of the Profile plan. **Advising Students** can select Wallet or open `/student/wallet`. Final unit, real-MongoDB, production HTTP and browser verification passed on 9 October 2026. See [the combined verification record](PROFILE-VERIFICATION.md) for exact results and the payment-writer handoff.

## Scope

The screen shows the persisted current balance in EGP and a newest-first history of effective wallet movements. Each movement shows credit/debit wording and sign, amount, Cairo date/time, transaction reference, related extra-hours request when recorded, and recorded resulting balance.

Current balance comes from `users.walletBalance`, independently of the selected history page. No amount is calculated by summing one page. A stored zero is shown as EGP 0.00; an absent balance is labelled Not recorded. A missing student ID makes history explicitly unavailable while preserving any available current balance. Missing historical resulting balances are labelled and explained. Invalid/nonfinite/negative money, material fractions below one piastre, or malformed ledger records produce a safe unavailable response rather than invented numbers.

The page uses shared PageShell/PageHeader, Alert, EmptyState, SecondaryButton and StatusBadge primitives. A coral balance card and cream explanation card accompany white movement rows. On narrow screens the summary precedes history; desktop places history at left and summary at right. Credit/debit meaning uses words and signs as well as badge color. There are no payment, top-up, refund or account-edit controls.

## Reader/writer contract

The repository had a documented financial schema and user balance, but no FinancialRecord model or implemented payment writer. This stage defines the following explicit interpretation of that schema for teammate integration; it is not evidence that a separate payment owner has reviewed it. Confirm it with future financial writers before they create evaluation or production movements.

| Record type | Settlement | Accepted status | Wallet direction |
| --- | --- | --- | --- |
| payment / walletDebit | wallet | paid or refunded | Debit |
| refund / walletCredit | wallet | paid or refunded | Credit |
| deferredCharge | any | any | Excluded |
| Any type | gateway or installment | any | Excluded |
| Any type | wallet | failed, cancelled or deferred | Excluded |

Rules for future payment/refund owners:

1. Persist one effective wallet record per movement, using either the domain type or its wallet alias. Never write both payment + walletDebit or refund + walletCredit for the same event.
2. Use a globally unique `referenceNumber` per financial record and retain domain-level idempotency. Different references are not deduplicated by guessing their amount/date/request.
3. Record money in EGP, using the existing Number storage with two decimal places. Do not silently change to piastres/Decimal128. Such a change needs an explicit migration and updated contracts.
4. Atomically update `users.walletBalance` and insert the corresponding immutable movement with `resultingWalletBalance`. Payment writers own sufficient-funds checks, concurrent writes, retries and refund-once enforcement.
5. A refunded original wallet payment keeps its original debit amount/date/resulting balance. Create a separate refund credit with a new reference and post-refund balance. Do not rewrite the original debit into a credit.
6. A gateway-origin payment is not a wallet debit. If it is later refunded into the wallet, the separate refund row must use `settlementOption: wallet`, since that row describes the refund destination. An unpaid deferred-charge cancellation is never a wallet credit.
7. Request-based payments/refunds must populate `extraHoursRequestId`; standalone adjustments may leave it null. The reader exposes references as text, since related payment/request detail routes are not implemented here.
8. Provision the declared indexes before loading large histories or enabling writers. The new model disables automatic collection/index creation so browsing the wallet does not provision shared financial storage.

### Requirement 102 extra-hours reversals

The staff reversal service implements the refund-once part of the future payment-writer contract in one MongoDB transaction. Refunding a paid wallet/gateway charge atomically credits `users.walletBalance`, marks the source payment `refunded`, cancels the approved request's settlement, and inserts one uniquely referenced wallet refund credit with its resulting balance and reversal audit fields. The original payment remains a debit in history. A missing/invalid recorded wallet balance aborts without mutation; it is never assumed to be zero. In particular, the Requirement 98 list fixture does not seed a wallet balance, so that placeholder by itself is not reversal-ready. Cancelling an unpaid installment charge marks the source record/request `cancelled` and never credits the wallet. Both paths retain the staff reason/actor/time and remove only schedule slots explicitly tagged with the request ID.

Requirements 90/91 must integrate with this contract: payment/deferred writers must link the financial record to the approved request and tag every applied schedule slot with `extraHoursRequestId`. The reversal rejects ambiguous legacy matching slots rather than deleting another assignment. Refund and wallet mutations require MongoDB transaction support. The opt-in `npm run test:extra-hours-reversal:persistence` test uses only an explicitly supplied localhost replica-set URI and a disposable database name; no remote-database persistence test or shared-data mutation was performed for this implementation.

Example (fictional): a wallet at EGP 5,000 pays EGP 3,600. The payment row records a debit of 3,600 and resulting balance 1,400. Refunding it creates a separate credit of 3,600 and resulting balance 5,000; both rows remain in the history. A gateway payment or installment confirmation alone adds neither row to wallet history.

The acceptance pass inspected the shared database without inserting ledger records. Because `financial_records` was empty, it safely provisioned the unique reference index and wallet pagination index declared below. The reader neither migrates ambiguous historical rows nor repairs balances. It uses persisted financial data only, with no demo fallback.

### Consistency boundary

Account balance and the requested ledger page are separate reads. A concurrent payment can commit between them, so the response does not promise a single transaction snapshot or a balance frozen across pages. Each successful refresh reads the current account balance again. The UI never replaces it with the latest visible movement's resulting balance. Future strict snapshot requirements can be added behind the repository interface after the payment writer's atomicity contract is established.

## HTTP contract

`GET /api/wallet/me?limit=20&cursor=...`

- Signed-cookie authentication uses `getAuthenticatedActor(request)`, including active-account and password-reset revocation checks.
- Service permits only active Advising Students and re-reads the account by the authenticated user ID. All four other roles receive 403, including administrators.
- Owner selection never comes from request parameters. The ledger uses the student ID from the current account.
- Optional `limit`: integer string 1–50, default 20. Optional `cursor`: opaque versioned position returned by the previous response. Unknown/repeated query parameters are rejected.
- Cursor is bound to the current user and stored student ID. It contains an ISO creation time and ObjectId for deterministic descending pagination, including equal timestamps. Changing a cursor never changes the query's owner.
- Success: `{ success: true, data: WalletPage }`. The authoritative types are in `src/types/wallet.types.ts`.
- Responses use `Cache-Control: private, no-store` and `Vary: Cookie`.
- No mutation methods exist.

Response data:

```ts
{
  currency: "EGP",
  balance: { state: "available", amount: 1400 }, // or { state: "unavailable" }
  history: {
    state: "available",
    items: [{
      id: "...",
      type: "payment",
      direction: "debit",
      amount: 3600,
      createdAt: "2026-10-09T10:00:00.000Z",
      referenceNumber: "EXAMPLE-PAYMENT-001",
      relatedRequestId: "...", // nullable
      resultingBalance: 1400, // nullable when not recorded
      status: "paid"
    }],
    nextCursor: null
  }
}
```

Without a usable student ID, history is `{ state: "unavailable", reason: "missingStudentId", items: [], nextCursor: null }`. This is distinct from a successfully queried empty wallet history.

| Status | Meaning |
| --- | --- |
| 200 | Own wallet, including explicit missing-data states |
| 400 | Invalid/extra query, malformed cursor or cursor belonging to a different account |
| 401 | Missing, invalid, expired/revoked session or inactive/deleted account |
| 403 | Role is not Advising Student |
| 503 | Database unavailable or financial data cannot be safely displayed |
| 500 | Unexpected error, generic response; diagnostic details stay on the server |

DTOs exclude credentials, account/academic data, reversal staff/reasons, raw receipts, gateway information and unrelated financial records. Cursors contain the owning user/student IDs as pagination metadata; these are not credentials.

## Files and shared integration

| Layer | Files |
| --- | --- |
| Page/UI | `src/app/student/wallet/page.tsx`, `src/components/wallet/{walletView,walletHistory,walletSummary}.tsx` |
| API | `src/app/api/wallet/me/route.ts`, `src/lib/walletApi.ts` |
| Validator/contracts | `src/validators/wallet.validator.ts`, `src/types/wallet.types.ts` |
| Rules/composition | `src/services/wallet.service.ts`, `walletRuntime.service.ts` |
| Persistence | `src/repositories/wallet.repository.ts`, `src/models/FinancialRecord.ts`; existing User model |
| Pure shared code | `src/constants/wallet.ts`, `src/utils/wallet.utils.ts` |

The exact wallet page prefix precedes the broader student prefix in `PROTECTED_PATH_ROLES`, so Normal Students cannot enter through the general student rule. Existing notification-link validation also uses this ordered role map. Wallet navigation appears only for Advising Students. No existing role home, account schema, financial balance, dependency or environment setting changed.

## Source review and verification

Final verification passed: 187 default-suite tests, 6 opt-in persistence tests, 205 combined production HTTP assertions, lint and production build/TypeScript. The ordinary suite intentionally skips the database test when its explicit local URI is absent.

Wallet coverage includes all role boundaries, foreign IDs/cursors, effective movement filtering, stable equal-date pagination, unique financial references, current balance independent of history, zero/missing-data states, invalid money, unchanged ledger/account data during reads, and desktop/tablet/mobile browser navigation. Large balances, long references, missing resulting balances and sign-out behavior were exercised. API error mappings are tested; no live browser database outage was induced.

Testing found and fixed a relative-tolerance error for extremely large fractional amounts: material fractions below a piastre are now rejected instead of silently rounded, while harmless binary floating-point noise is accepted. The storage unit remains EGP.

The source audit confirmed the documented model, read-only repository and layer boundaries; existing signature-card UI choices are unchanged. Shared Atlas connectivity was verified read-only. Financial fixtures and indexes were exercised only in a disposable local database.

Requirements 90/91 still need their payment/deferred writers, index provisioning and evaluation-data verification. Requirement 102's staff reversal path now implements the transactional refund-once and deferred-cancellation behavior described above; its opt-in local-replica-set persistence test is available but was not run. The student wallet remains a read-only screen and does not initiate payments. See [PROFILE-VERIFICATION.md](PROFILE-VERIFICATION.md) for reader reproduction commands and the separate inherited advisor test failures.

### Refund UI fixture

To exercise a paid refund without treating the Requirement 98 placeholder charge as a wallet balance, `scripts/seed-extra-hours-refund-test.mjs` creates a separate test Advising Student with an EGP 5,000 `users.walletBalance` and a matching standalone `walletCredit` record (`resultingWalletBalance: 5000`). It also creates a separately linked approved paid gateway request/charge. The opening credit is synthetic test data—not real funds—and is deliberately separate from the payment being refunded. After confirming the configured `.env.local` target, run `EXTRA_HOURS_REFUND_FIXTURE_CONFIRM=extra-hours-refund npm run seed:extra-hours-refund-test -- --apply` (PowerShell: `$env:EXTRA_HOURS_REFUND_FIXTURE_CONFIRM='extra-hours-refund'; npm run seed:extra-hours-refund-test -- --apply`). Search the staff financial-record page by the printed student ID or payment reference, then use Refund to wallet. Cleanup is available with the same confirmation and `--cleanup`; it is conservative and refuses to remove data if the fixture's balance/history or linked records changed unexpectedly.

## User-requested shared manual-test fixtures — 9 October 2026

After the isolated verification above, the user explicitly requested records in the configured team MongoDB for manual requirement-89 testing. Batch `ACL-W89-20261009-A` was inserted into `aclmongodb` in one transaction: five financial records, two clearly labelled fictional extra-hours requests, and the corresponding balance/timestamp updates for two existing demo accounts. No application functionality, credentials, roles, assignments, schedules, or indexes changed.

| Account | Current balance | Expected newest-first history |
| --- | --- | --- |
| `demo.student2@student.guc.edu.eg` | EGP 5,000 | Refund +3,600 → 5,000; original refunded payment −3,600 → 1,400; opening wallet credit +5,000 → 5,000 |
| `demo.student4@student.guc.edu.eg` | EGP 1,400 | Payment −3,600 → 1,400; opening wallet credit +5,000 → 5,000 |
| `demo.student6@student.guc.edu.eg` | EGP 0 | Empty history; account unchanged |

The request-based payment/refund records reference newly inserted, same-student requests with existing term/course/advisor/coordinator references. Opening credits are standalone fixture adjustments and deliberately have no related request. These are wallet-reader fixtures, not execution of the future payment/refund/scheduling workflow. `demo.student1@student.guc.edu.eg` currently has role `normalStudent`, so it is useful for the denied-access check.

One pre-existing malformed record (`6ac929750d0772256d4a3d8a`) contained the wallet search filter itself, including `$in` objects as field values. Its exact contents were backed up before removal; no legitimate existing financial transactions were replaced. Use Atlas's Filter box, not Insert Document, for query examples.

Local artifacts are under `C:\Users\mosho\Documents\Codex\2026-10-09\i-x20\outputs\`: `wallet-manual-test-guide.txt`, `wallet-test-backup.json`, and `wallet-test-verification.json`. The guarded one-off helper is `work\wallet-manual-fixtures.cjs` in that same Codex workspace. Its `verify` mode checks the records; `cleanup` transactionally restores the exact pre-fixture state (including the backed-up malformed record) and refuses if relevant state has changed. It reads the ignored repository `.env.local`; no credentials are saved in artifacts.

Verified through the running wallet API: expected balances/movements/references/request ownership/timestamps, stable repeat reads, current balance independent of a paginated historical balance, cross-account cursor rejection, and Normal Student/Advisor/signed-out denials. The user can now perform the browser walkthrough with the account matrix above.

Requirement 97 (10 Nov 2026): Wallet's Payment history link opens `/student/payments`, a separate own-student request-linked financial history that includes gateway outcomes and deferred charges alongside wallet payments/refunds. Wallet's existing balance and effective-movement query are unchanged. No sum of history pages is treated as a balance; unrelated opening wallet credits remain here. Existing wallet test/regression checks pass; exact four-record student-payment scenarios are documented in PROFILE-MILESTONE-2.
