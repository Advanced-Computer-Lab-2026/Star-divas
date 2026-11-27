# Financial reversal requests

27 November: Omar adopted this existing workflow for evaluation: Coordinator review/execute; Administrator direct execution; pending-request fulfillment and one-refund guards retained. Earlier Profile guide wording allowing direct Coordinator execution was incorrect and is superseded. No permission change was required.

Implemented on 18 November 2026 for the pending financial-reversal workflow and requirement 120.

## Confirmed decisions

- An active Advising Student can submit for their own charges.
- An active Advisor in the advising system can submit only for currently assigned, active advising students.
- Any active Coordinator can approve or reject. Every active Coordinator receives an in-app notification when a request is submitted.
- Approval executes the refund or cancellation immediately in the same transaction as the decision.
- Only Administrators can use the direct financial-record reversal action. Coordinators execute reversals by approving pending requests. A direct action marks a matching pending request `fulfilled`, recording the staff member, reason and time in the same transaction.

## Screens and contracts

Navigation includes Refund requests for Advising Students, Advisors and Coordinators. The Advisor extra-hours panel also links to the selected student's reversal workspace.

| Screen | Purpose |
| --- | --- |
| `/student/financial-reversals` | Own eligible charges, submission and history |
| `/advisor/financial-reversals?studentId=...` | Assigned-student charges, submission and history |
| `/coordinator/financial-reversals` | Shared queue, history, student/status filters and decisions |

| Endpoint | Contract |
| --- | --- |
| `GET /api/financial-reversal-requests` | Scoped workspace. Optional `studentId`, `status`, `page`, `chargePage`. History and charges are independently paginated with 20 items per page. |
| `POST /api/financial-reversal-requests` | `{ financialRecordId, reason }`, with a required reason of up to 1000 characters. Student or assigned Advisor only. |
| `PATCH /api/financial-reversal-requests/[id]/decision` | `{ decision: "approved" | "rejected", note }`, with a required response note of up to 1000 characters. Coordinator only. |

All API requests resolve the active signed-session account. Mutations also require same-origin checks. Student/Advisor ownership is applied in database queries, and mutation access is rechecked inside transactions. Normal Students and Administrators cannot use the request APIs; Administrators retain their existing financial-record reversal route. No advising-deadline restriction is introduced for financial reversals.

Eligible charges are paid extra-hours payments through wallet/gateway, or unpaid deferred installment charges. Submission verifies the linked extra-hours request, student, term, approval, settlement state, currency and matching amount. The existing reversal executor revalidates eligibility again on approval. The request captures charge ID, extra-hours request ID, student, term, action, amount, reference, settlement option, reason and requester identity.

## Persistence and atomicity

The collection is `financial_reversal_requests`. Statuses are `pending`, `approved`, `rejected` and `fulfilled`. Approved means execution completed successfully. A rejection leaves the charge and wallet unchanged. A rejected charge may be submitted again if it remains eligible. Fulfilled means an existing direct Administrator action executed the reversal.

The partial unique index on `financialRecordId` for `status: pending` prevents simultaneous Student/Advisor requests for one charge. Model/index initialization completes before starting submission transactions. Do not disable this index while accepting requests.

Coordinator decisions conditionally update a pending record. Approval calls `ExtraHoursFinancialReversalMongoRepository.reverseRecord(input, session)` with the same MongoDB session. If eligibility, wallet, seat release, schedule cleanup, or ledger persistence fails, the decision rolls back to pending. Competing decisions/direct actions cannot refund twice. Direct reversal uses the same executor, then fulfills a matching pending request within its transaction.

Schedule cleanup now includes request-attributed selected-course objects, even before meeting assignment. Remaining selections retain their metadata and contribute to credit-hour totals alongside assigned meetings. Missing attribution produces a conflict for deliberate correction rather than removing an unrelated selected course.

## Notifications and colleague handoff

Submission and all active Coordinator notifications commit together through `notificationRepository.publishOnce(input, recipient, session)`. A publication failure aborts submission. Each notification uses category `financial`, action URL `/coordinator/financial-reversals`, related entity `financial_reversal_request`, and event key `financial-reversal:<requestId>:submitted:v1`. Retries and duplicate submissions cannot leave duplicate request notifications.

The shared execution seam for both direct reversals and Coordinator approval is `src/repositories/extraHoursFinancialReversal.repository.ts`. Its optional session parameter preserves existing direct callers while enabling atomic request approval. Student post-execution notification work owned by the colleague should use this shared execution point with the same transaction session when merging, so both execution paths are covered. This change adds the requirement-120 submission notifications.

## Verification

Default suite: 441 passed, 5 opt-in skips, zero failures. The dedicated isolated-MongoDB suite has 8 passing checks including the production browser workflow. It covers ownership and assigned-Advisor scoping, one winning concurrent submission, notifications to both active Coordinators and none to an inactive Coordinator, one winning concurrent approval, exactly one wallet refund/ledger entry, rejection without settlement changes, deferred cancellation without wallet credit, direct staff fulfillment, rollback on missing schedule attribution and rollback on notification failure.

Browser checks use real login forms, the production server and an isolated real MongoDB database. They exercise Student submission, Coordinator feed delivery, approval/refund, Advisor submission, rejection, deferred cancellation and direct Admin fulfillment. Student and unassigned-Advisor access checks are included. The three workspaces fit 1280/900/390px with no browser runtime errors. Evidence is git-ignored under `.cache/financial-reversal-qa/`. Temporary databases are deleted in test teardown and the test server is stopped.

Run the opt-in verification after building:

```powershell
$env:FINANCIAL_REVERSAL_QA='isolated-database'
$env:FINANCIAL_REVERSAL_BROWSER='enabled'
node --env-file=.env.local --import ./tests/support/serverOnly.mjs --import tsx --test tests/financialReversalRequestsPersistence.test.ts
```

The test replaces only its process's database name with a newly generated `acl_rv_qa_<24 hex characters>` database. It checks that the target is empty before inserting synthetic data and drops that database in teardown. It never writes shared application records.

Lint, TypeScript, Webpack production build and git diff --check passed. The focused UI scan has zero leads. Backend scan increased from 235 to 236 heuristic leads: the new service is flagged by its findActor call, but it imports the repository only as a TypeScript type, holds no secrets and is composed by the guarded server-only runtime. This is consistent with the existing testable service/repository split.

Permission clarification (18 November 2026): the direct POST reverse endpoint and service are Administrator-only. The Admin server page supplies the direct-action UI capability; Coordinator financial records retain read/detail/export controls and hide the reversal form. Coordinator queue approval still executes the shared transaction. Regression tests verify Coordinator direct service/API denial and browser absence of direct controls, followed by successful Coordinator approval and direct Admin execution.

Publication integration with current main: 476 default tests passed / 6 opt-in skips, plus all 8 database/production-browser checks. The seat/metadata case also reads mixed selections through the upstream advising-rules repository and writes them back without losing request ownership or unrelated metadata. See AGENTS.md for branch publication status.
