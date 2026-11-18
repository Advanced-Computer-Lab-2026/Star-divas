# Extra-hours requests

This note documents this implementation of requirements 83–87 and 96. It complements the collection contract in [DATABASE.md](DATABASE.md#extra_hours_requests) and the schedule builder in [STUDENT-SCHEDULE.md](STUDENT-SCHEDULE.md#draft-construction-and-extra-hours-requests--9-november-2026).

## Advisor flow

Advisors open an advising student's schedule workspace and select an editable draft term. The extra-hours panel lists catalogue-backed course candidates from the student's remaining, completed, failed and unattended academic records, excluding current or already-selected courses. A probation indicator blocks requests. The Advisor selects up to 20 courses and sees the estimated hours and itemized EGP cost before submission.

The server does not trust UI pricing or eligibility. It requires an active Advisor, active advising student, existing term before the advising deadline, an open draft, eligible course codes, catalogue credit hours and an allowed total across the schedule plus outstanding requests. The regular allowance is 34 hours through semester 4, 30 for semesters 5–6, 28 for semester 7, and 24 from semester 8 onward. An extra-hours request may bring the total to at most the regular allowance plus 3, capped at 34; semesters 9 and 10 use 34 as their maximum. Draft-builder display adds only hours already approved and settled as paid/deferred. Repeat status is derived from completed/failed/unattended records. Current hourly rates are `FINANCIAL_RATES.REPEATED_COURSE_PER_HOUR` (EGP 1,000) and `FINANCIAL_RATES.NEW_COURSE_PER_HOUR` (EGP 800). The itemized calculation and eligibility snapshot are persisted in `extra_hours_requests`.

The Advisor sees requests for the selected student and term. Only the Advisor who submitted a request is shown its Withdraw action, and the server permits withdrawal only while `coordinatorDecision` is `pending`. Withdrawal preserves the request as history and records `withdrawnBy`/`withdrawnAt`.

## Coordinator flow

`/coordinator/extra-hours` is Coordinator-only. `GET /api/extra-hours-requests` provides stable newest-first pagination and supports:

- exact student-ID lookup;
- case-insensitive Advisor name/email search (literal text, regex metacharacters escaped);
- academic term, submitting Advisor, Coordinator decision, settlement option, and settlement status filters.

The results include the student and Advisor identities, itemized course/rate/subtotal details, submission-time eligibility snapshot, settlement fields, and any prior Coordinator note. A pending request can be approved or rejected only with a non-empty decision note. Approval rechecks probation, the current academic record, selected draft courses/hours, outstanding requests, current catalogue IDs/credit hours, and calculated pricing. A successful approval sets `coordinatorDecision: "approved"` and `settlementStatus: "awaitingPaymentChoice"`; rejection has no schedule or payment side effects.

The request service does not implement payment choice, wallet/gateway/installment writes, schedule application after settlement, or reversals. Those remain separate requirement integrations. Do not treat approval as paid or as an instruction to assign meeting slots.

## Graduation estimate

The workbook does not define how to determine whether a student is “graduating within one year.” The user clarified that current semester 9 or 10 is the proxy. This is implemented by `isGraduatingWithinOneYear()` in `src/utils/advisingScheduleBuilder.utils.ts` and applied in request creation and Coordinator approval revalidation. The user should review this assumption before it is treated as academic policy.

## Routes and layers

| Surface | Endpoint / location | Access |
| --- | --- | --- |
| Advisor submit/list | `GET|POST /api/extra-hours-requests` | Active Advisor |
| Advisor withdraw | `POST /api/extra-hours-requests/[id]/withdraw` | Submitting Advisor, pending only |
| Coordinator list/search/filter | `GET /api/extra-hours-requests` | Active Coordinator |
| Coordinator decision | `PATCH /api/extra-hours-requests/[id]/decision` | Active Coordinator, pending only |
| Advisor interface | `src/components/student-schedule/extraHoursRequestsPanel.tsx` | Advising workspace |
| Coordinator interface | `src/components/extra-hours/extraHoursRequestsPage.tsx` | `/coordinator/extra-hours` |

`ExtraHoursRequestService` owns role and domain checks; `ExtraHoursRequestRepository` persists requests and constructs paginated student/Advisor summaries. Mutations require the signed session and same-origin requests. `src/models/ExtraHoursRequest.ts` declares indexes, but `autoIndex` is disabled and no index provisioning was performed as part of this implementation.

## Verification boundary

Unit coverage is in `tests/extraHoursRequest.test.ts`. The focused suite validates request pricing, semester-9/10 graduation estimation, probation/hour-limit rejection, approval revalidation, Advisor ownership/pending withdrawal, and list access/filter boundaries. No live MongoDB writes, index creation, payment, or real browser/database workflow verification are implied by those tests.


## Legacy request compatibility and UI QA fixes - 15 November 2026

Existing rows can lack the historical eligibilityChecks snapshot. List DTOs explicitly permit null; repository serialization returns null and the Coordinator UI displays Not recorded for this request. Approval will recheck current eligibility. Historical values are not fabricated and shared rows are not backfilled. New writes still require a complete snapshot. Approval still revalidates catalogue pricing, academic record, probation and hours, then records a fresh snapshot. Coordinator workspaces no longer show the Advisor-only submission form.

Production browser reads with supplied credentials verified all five legacy rows render, exact student-ID search, Pending filtering and required-note review controls work. All 12 selected requirements passed exercised production UI flows in a disposable MongoDB database, including request submission, withdrawal, approval and rejection with notes; approval left schedule selections unchanged and set awaitingPaymentChoice. No browser errors occurred. Shared records were not mutated. Final automated-check counts are recorded in AGENTS.md.

Final automated verification: 438 passed, 4 opt-in skips, zero failed; lint, TypeScript, Webpack production build and git diff --check passed. Focused UI scan: zero leads. Backend heuristic scan unchanged at 235 leads. Disposable mutation database removed and test servers stopped. No shared MongoDB writes or migration performed.


## Refund and deferred-charge cancellation requests - 18 November 2026

The Advisor panel links to refund/cancellation submission for the selected student. The user confirmed that only the assigned Advisor may submit this financial request, while the Advising Student may submit for themselves. Any active Coordinator can decide and all active Coordinators are notified. Approval executes reversal atomically. Direct Administrator reversal remains available and fulfills any matching pending request. Full contracts, statuses and evidence are in [Financial reversal requests](FINANCIAL-REVERSAL-REQUESTS.md).

18 November permission clarification: only Administrators can execute direct refund/cancellation. Coordinators execute by approving pending requests. An Admin direct action still marks a matching pending request fulfilled. See FINANCIAL-REVERSAL-REQUESTS.md.
