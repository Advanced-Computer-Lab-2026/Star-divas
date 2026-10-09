# Own wallet — requirement 89

Implemented 9 October 2026 as stage 3 of the Profile plan. **Advising Students** can select Wallet or open `/student/wallet`. The Sprint 1 acceptance pass added focused service/HTTP tests for owner scoping, role denial, cursor binding, credit/debit interpretation, persisted balance, and private responses. The configured ledger is currently empty; its two documented indexes were provisioned and verified.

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

Example (fictional): a wallet at EGP 5,000 pays EGP 3,600. The payment row records a debit of 3,600 and resulting balance 1,400. Refunding it creates a separate credit of 3,600 and resulting balance 5,000; both rows remain in the history. A gateway payment or installment confirmation alone adds neither row to wallet history.

The acceptance pass inspected the shared database without inserting ledger records. Because `financial_records` was empty, it safely provisioned the unique reference index and wallet pagination index declared below. The reader neither migrates ambiguous historical rows nor repairs balances. It uses persisted financial data only, with no demo fallback.

### Consistency boundary

Account balance and the requested ledger page are separate reads. A concurrent payment can commit between them, so the response does not promise a single transaction snapshot or a balance frozen across pages. Each successful refresh reads the current account balance again. The UI never replaces it with the latest visible movement's resulting balance. Future strict snapshot requirements can be added behind the repository interface after the payment writer's atomicity contract is established.

## HTTP contract

`GET /api/wallet/me?limit=20&cursor=...`

- Signed-cookie authentication uses `getAuthenticatedActor(request, { allowDemo: false })`, including active-account and password-reset revocation checks.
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

Route type generation, TypeScript and targeted ESLint passed. UI/backend scans were reviewed: the two UI leads are intentional full-card signature colors. Three backend leads are the established API-boundary pattern (Zod error formatting, importing database error classes, and the route delegating error handling to its handler factory); actual reads remain server-only and confined to the repository.

The new model matches the documented financial collection and enums. Source review confirms only read queries in this slice. No new functional tests, full suite, production build, browser walkthrough, seed, shared-database probe or migration was performed, as requested.

### Deferred final-stage acceptance checks

- Real login for Advising Students; reject all four other roles and forged/demo/expired/revoked cookies.
- Two advising students with separate histories: guessed user/student IDs and foreign/tampered cursors cannot reveal the other wallet.
- True zero and empty history; absent balance; missing student ID; missing resulting balance; invalid money/date/reference; database failure.
- Refund credit, wallet debit, both aliases, retained refunded original debit, gateway-origin refund credit, and exclusion of failed/deferred/cancelled/non-wallet events.
- Amount/date/reference/resulting balance correctness; no double rows from producer alias duplication.
- More than 20 movements with equal timestamps; page forward/back, refresh and correct independent current balance.
- Index deployment and payment-owner agreement on this contract; atomic writer behavior remains outside the reader.
- Browser checks at 1280/900/390 pixels, keyboard navigation, long references, large balances, role navigation and session changes.
- Notification functional/persistence checks plus the combined Profile/Notifications/Wallet regression suite, lint and production build.

All three planned feature slices now have implementation code. The final verification stage remains pending; wait for the user's instruction before further work.
