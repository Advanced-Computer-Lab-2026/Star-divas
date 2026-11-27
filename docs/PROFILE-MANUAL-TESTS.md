# Omar Shereef — Milestone 2 manual acceptance tests

27 November evaluation policy: notify all active Coordinators; use a university/admin-configured future installment; keep past-due charges outstanding; Coordinator approves reversal requests and Admin alone executes directly. These defaults are adopted by Omar without claiming PM approval. Genuine Paymob remains unconfigured and must not be marked passed. See PROFILE-MILESTONE-2 for the full policy and release verification.

## Current template acceptance checklist - 26 November 2026

Use the feature/profile-settlement build that includes template 8698707. The top-left menu opens role navigation; the bell opens notifications; the avatar opens My profile. Filters are now behind **Filters**: open it, select values, then Done (or Apply where shown). Marking a notification read removes its dot/button; no Read badge is expected. Historical fixture counts/balances below are the last observed November data, not a new live-data assertion. Use the named accounts below; never reseed/reset a used request to force a result.

Preparation through the app: Advisor opens Advising students, the assigned student's schedule and an open term. In Extra-hours requests select eligible courses and Submit extra-hours request. Coordinator opens Extra-hours requests, finds the new pending request, enters a note and Approves. Student now sees it in Extra hours. Create separate requests for wallet, installment and gateway tests; a settled request cannot be paid again. The Advisor must actually be assigned to this student. An open term, eligible course and funded wallet/configured installment are prerequisites, not reasons to bypass a rule. Detailed submission steps are in the 18 November section below.

| Requirement | Manual action | Expected result |
| --- | --- | --- |
| 88 | Student: Extra hours, open freshly approved request; compare courses, hours and total with Coordinator decision | Same approved itemized prices; pending/rejected requests excluded; approval alone does not activate hours |
| 90 | Save Pay now, reload; save Next university installment, reload | Choice persists; wallet/financial records unchanged; timeline records each successful save |
| 91 wallet | On a fresh approved Pay now request, choose Wallet and confirm; reload twice | One debit and payment, Paid status, usable entitlement; repeat creates no extra charge; insufficient funds leaves it unpaid |
| 91 gateway | With sandbox configured, choose Paymob, enter phone, complete genuine sandbox checkout | Verified matching callback produces one paid record/activation; browser return alone never settles; absent configuration gives clear unavailable message |
| 92 | Select Next university installment, inspect label/date/amount, then confirm and reload | One deferred charge and usable entitlement; wallet unchanged; explicit unpaid wording; no eligible source prevents confirmation |
| 93 | After provider-confirmed failure/cancellation, retry and complete new checkout | New attempt; old failure retained; one success; pending/uncertain attempts cannot retry. Synthetic failed fixtures only test the configuration guard |
| 94 | Download paid receipt and deferred confirmation; compare screen/PDF | GUC logo, itemized total, original dates/reference; deferred PDF says unpaid; repeated download creates no charge |
| 95 | Open Decision history, View settlement history; review timeline and Filters | Submission, decision, saved choices, payment/deferral and reversal evidence in chronological order; financial outcomes newest first; earlier failed attempt retained |
| 95 permissions | Assigned Advisor searches same student; different Advisor repeats; Coordinator repeats | Assigned Advisor/Coordinator can read; unrelated Advisor cannot. Reassignment revokes previous Advisor access immediately |
| 97 | Payment history: Filters, combine method/status, clear and page | Only own linked records; deferred/failed/cancelled/refund distinctions retained; no writes from viewing |
| 117 | Perform an approved/rejected extra-hours decision, payment/deferral and eligible reversal in separate cases; check owning student's bell/feed | One relevant notice per successful event; correct note/link; no duplicate on refresh and none for unrelated students. Also run schedule/swap/graduation cases below |
| 119 | Submit/withdraw slot request; assign or reassign student through Coordinator | Current assigned Advisor receives relevant notices; unrelated Advisor does not; previously read notices remain read |
| 120 | Submit extra-hours, mandatory-removal, graduation, exit-exam and pending reversal requests | All active Coordinators receive each action-required notice under provisional routing; links open correct review page; Admin is not implicitly a Coordinator |

Timeline follow-up: with more than 20 recorded events use Later events/Earlier events. Expect ordered nonoverlapping pages while data is unchanged. Older saved choices before this feature may be absent. Rejected graduation plans remain private; the generic student rejection notice does not expose the draft.

Record case, account, request ID, time, observed outcome and PASS/FAIL/BLOCKED. Genuine Paymob round-trip remains BLOCKED until configured. Three PM policy answers remain pending (routing, installment owner/overdue behavior, direct versus reviewed reversals). Automated tests do not replace Omar's final manual acceptance before merging to main.


Updated 18 November 2026. Branch: `feature/profile-settlement`. Record PASS, FAIL or BLOCKED for each case. Automated tests and seeded notices do not count as manual acceptance. Requirements 117/120 now have all source workflows connected; use the latest 18 November section for extra-hours and reversal tests. Genuine Paymob testing still needs configuration.

## Accounts and setup

Use the passwords supplied in chat, not stored here. Use separate browser profiles or normal/InPrivate windows for simultaneous roles; ordinary tabs share a login cookie.

| Role | Account |
| --- | --- |
| Advising Student, ID `64-10001` | Advisingstudent@student.guc.edu.eg |
| Normal Student, ID `64-10002` | Normalstudent@student.guc.edu.eg |
| Advisor | Advisor@guc.edu.eg |
| Coordinator | Coordinator@guc.edu.eg |
| Administrator | admin@guc.edu.eg |

Open `http://127.0.0.1:3100/login`. If the app is not running, from the repository root run:

```powershell
$env:ADVISING_REMINDERS='disabled'
$env:ADVISING_REMINDER_EMAILS='disabled'
npm run start -- --hostname 127.0.0.1 --port 3100
```

This uses the production build and `.env.local`. Keep automatic reminders disabled during testing. Do not run shared-data seed/reset commands blindly.

Read-only preflight on November 15: the Advising Student has EGP **1,800**, an assigned Advisor, a Winter review-ready schedule, a later draft, no graduation plan and no exit-exam request. Winter term ID: `6ae4beb7e943ef3b1b133976`. Its advising deadline is November 15; after that day new submissions may require a separate open test term. Domain validation remains authoritative.

## Existing records — preserve these

| Request ID | State |
| --- | --- |
| `6ae4c1252e0d707e21f47d5b` | Original pending DMET 706 |
| `5df78f35fe8b9d4f754e24d3` | DMET 706: already paid EGP 3,200 from wallet |
| `5f68d1ac967c3ad5c17a43bd` | CSEN 704: EGP 3,200 deferred, unpaid |
| `eb979f5bba7c4b072eb1c785` | Synthetic Failed gateway diagnostic |
| `165353ad5e0f266d18d8039b` | Synthetic Cancelled gateway diagnostic |

The deferred source is a synthetic December meeting fixture, not official billing policy. Failed/cancelled examples are not verified Paymob attempts. Do not reset these rows, top up the wallet or manufacture callbacks to turn a blocked test into a pass.

## 88 — approved extra hours: ready on existing data

1. Advising Student: open **Extra hours**, or `/student/extra-hours`.
2. Expect four approved requests. DMET 706 and CSEN 704 each show four hours × EGP 800 = EGP 3,200, stored notes and current Paid/Deferred states.
3. The original pending request must be absent from this approved-only page.
4. Reload: amounts/states stay unchanged, wallet remains EGP 1,800, no new charge or notification.
5. Other supplied roles have no student settlement link; direct `/api/extra-hours/me` returns 403. Signed out returns 401.

## 90 — save payment choice: fresh approved request needed

Setup: NEW approved request, valid costs, Awaiting Payment Choice, no payment/charge/gateway claim. The teammate approval workflow is deferred; existing settled/diagnostic records are unsuitable. Mark BLOCKED until a reviewed fresh fixture exists.

1. Choose **Pay now** → **Save payment choice** → reload. Expect Pay now retained, status still Awaiting Payment Choice, no financial or schedule effect.
2. Choose **Next university installment**, save and reload. Expect selection retained, still no confirmed deferral/debit.
3. Change/save from one browser, then save a stale version from another. Expect conflict/refresh feedback; latest choice survives.
4. Paid/deferred cards must not allow changing their settled choice.

## 91 — wallet and Paymob payment

Wallet setup: fresh approved request costing no more than the available balance. EGP 1,800 cannot fund another EGP 3,200 request; prepare a separate test fixture rather than reset the meeting account.

1. Save Pay now, choose Wallet, click **Confirm wallet payment**.
2. Expect Paid, exactly one payment record, wallet reduced by the exact amount, receipt available and one **Payment confirmed** notification.
3. Reload/replay: no second debit, record or alert. Insufficient balance: explicit failure, unchanged state/balance, no success notice.
4. Existing-data check: paid DMET 706 still shows Wallet/EGP 3,200; wallet stays EGP 1,800.

Paymob is BLOCKED: all five configuration settings were absent on November 15. A real test needs sandbox credentials/integration and an HTTPS callback origin; keep secrets out of chat/docs. Once configured, use a NEW approved request, save Pay now, choose Paymob, enter a valid billing phone and complete the provider's documented sandbox checkout. Expect pending until a valid matched callback, then Paid exactly once. Returning from/closing checkout is not proof of payment; wallet remains unchanged.

## 92 — next installment

1. Existing deferred CSEN 704: expect EGP 3,200, synthetic December installment, December 1 at 12:00 Cairo due date, explicitly unpaid, wallet EGP 1,800.
2. Refresh: no second charge or new confirmation timestamp.
3. New-confirmation test needs a fresh approved request and explicit future installment source covering the test student. Save Next university installment, verify preview label/date/amount and confirm. Expect one deferred charge, deferred request, no wallet debit/gateway call; replay creates nothing extra.
4. No eligible installment source: expect unavailable feedback and unchanged request. Official installment ownership/eligibility remains a team decision.

## 93 — retry failed payment

1. Open each diagnostic Failed/Cancelled card. Enter billing phone and click **Retry Paymob payment**.
2. While unconfigured, expect **Paymob sandbox isn't configured**, unchanged state/wallet, no new charge. This tests only the configuration guard.
3. Genuine retry is BLOCKED until a real sandbox failure/cancellation has verified callback evidence. Retry that attempt: expect a NEW checkout, retained old failure, then exactly one successful payment after verified success.
4. Pending/uncertain, paid, deferred, refunded and foreign requests must not be retryable. Never manually unlock an uncertain attempt.

## 94 — receipts and confirmations: ready

1. Paid DMET 706: **View payment receipt**, then **Download payment receipt (PDF)**. Open the PDF.
2. Expect Paid, Wallet, EGP 3,200, student `64-10001`, reference `EH-W-5df78f35fe8b9d4f754e24d3`, original date, 4 × EGP 800. Screen/PDF agree.
3. Deferred CSEN 704: **View deferred-payment confirmation**, then its PDF. Expect `EH-D-5f68d1ac967c3ad5c17a43bd`, original date, synthetic installment, EGP 3,200 **Unpaid / outstanding**, not proof of payment.
4. Download twice: same references/dates/amounts, no wallet change. Failed/cancelled cards have no receipt controls; other roles cannot retrieve these documents.

## 95 — extra-hours decision history: ready

1. Student: Extra hours → **Decision history** (`/student/extra-hours/history`). All decisions: five requests. Pending: one original request. Approved: four. Rejected: empty on current data.
2. **View settlement history** on paid DMET 706: Wallet/Paid/EGP 3,200/EH-W reference. Deferred CSEN 704: Deferred charge/Installment/EGP 3,200/EH-D reference and unpaid wording. Pending: no financial outcomes.
3. Advisor and Coordinator: **Extra-hours history**, enter `64-10001`, **Find request history**. Expect same evidence/filters, no payment controls.
4. Staff search for `64-10002`: Advising student not found. Normal Student/Admin cannot use these APIs.

## 97 — payment/charge history: ready

1. Student: Wallet → **Payment history**, or `/student/payments`. Expect FOUR request-linked rows: wallet paid, installment deferred, gateway failed and gateway cancelled. Unlinked wallet credits and original pending request are absent.
2. Installment + All statuses: one unpaid charge. Installment + Paid: empty.
3. Gateway + Failed: one diagnostic failure. Gateway + Cancelled: one diagnostic cancellation. Wallet + Paid: one EGP 3,200 payment.
4. Refunded: empty. Clear filters: four. Refresh: unchanged dates/references and EGP 1,800 wallet.
5. No pagination is expected for four records; larger isolated data tests paging. Other roles receive 403 from the own-student payment API.

## 117/119 — slot notifications and Advisor assignment

1. Advisor window: Notifications, All categories, page 1. Student window: `/student/schedule?term=6ae4beb7e943ef3b1b133976`. Verify My profile identifies the Advisor account being tested.
2. Under **Request a slot change**, select **Assigned meeting**, enter `Manual notification test` in **Preference note (optional)** and click **Submit slot-change request**. Expect Pending and unchanged timetable. Deadline/validation failure means setup is BLOCKED and no alert should be produced.
3. Advisor feed: within 10 seconds while visible, one **Slot-change request submitted**, student/course/request ID, Schedule category. View details opens the same term's workspace.
4. Mark submission Read; reload: it stays Read. Student opens **Slot-change requests**, finds the new request and clicks **Withdraw request**. Expect Withdrawn, withdrawal button gone, unchanged timetable.
5. Advisor gets separate **Slot-change request withdrawn**; earlier submission stays Read. Unrelated roles receive neither Advisor alert.
6. Submit another valid request. Advisor/Coordinator opens Slot-change requests, searches student ID, selects Pending, **Apply filters** → **View request details**. Reject with a note: student gets **Slot change rejected**. For approval select a valid free replacement and **Approve replacement**: updated timetable and one **Slot change approved**. Clashes/capacity failures produce no success alert.
7. Assignment: Coordinator opens `/coordinator/students/64-10001` → **Assign or reassign advisor** → **Active advisor** → **Save assignment**. A NEW assignment produces **New student assignment** to the new Advisor; same selection is disabled/no alert. Use a separate test student to preserve the meeting assignment if needed.
8. Reassignment needs a second active Advisor: request under A, reassign to B, withdraw as student. B receives withdrawal; A retains historical submission only and cannot access the reassigned request.

## 117 — schedule, swap and financial notifications

Schedule: staff opens a valid draft/reopened schedule → **Mark ready for student review**: student gets Schedule ready for review. Resolve blockers → **Process schedule**: Schedule processed. **Reopen schedule**, enter reason, confirm: Schedule reopened. Failed operations create no success notices; refresh creates none. Separate successful review cycles produce distinct notices.

Swap: Normal Student needs processed group schedule, eligible target group, open swap deadline and a SECOND eligible Normal Student. Submit swap: requester gets Group swap opened. Second student completes: both get Group swap completed; unrelated students get neither completion. The five supplied accounts alone cannot perform the two-student scenario.

Financial: fresh case-91/92 payment/deferral produces the corresponding student notice. Reverse a separate eligible test payment: Payment refunded to wallet. Cancel a separate unpaid deferred charge: Deferred charge cancelled, no wallet credit. Preserve existing meeting receipts.

## 117/120 — graduation events: integrated

Prerequisite: eligible Advising Student, configured Winter/Spring/Summer planning window, complete valid one-year plan and published offerings. Meeting student has no plan. Use the teammate's agreed graduation fixture if its academic data cannot satisfy validation; do not overwrite academic history to force a pass.

1. Advisor: **Graduation plans** → **Create graduation plan** → search/select student. Allocate remaining courses to offered terms within prerequisite/credit limits. **Save private draft**: NO Coordinator submission notice.
2. **Submit plan**: submitted/read-only state; Coordinator gets **Graduation plan submitted**. View details opens that plan.
3. Coordinator rejects with note: returns to private draft; owning student gets **Graduation plan rejected**. Private rejected content remains inaccessible to student/Coordinator; notice links to profile/advisor.
4. Advisor corrects/resubmits the same plan: NEW submission notice for the new review version.
5. Coordinator accepts: student gets **Graduation plan accepted** and can view their accepted plan. Other students cannot. Refresh/replay creates no duplicate.

## 117/120 — exit-exam events: integrated

1. Advisor: **Exit-exam requests**, search/select an eligible student with exactly one remaining failed catalogue course and a valid planning window. Enter explanation and submit.
2. Expect Pending and Coordinator **Exit-exam request needs review**. Duplicate pending/approved request is rejected without another notice.
3. Coordinator: `/coordinator/exit-exams`, find request and approve/reject with note.
4. Owning student receives matching **Exit-exam request approved/rejected**. Student Exit-exam requests displays the decision/note; notification links there. Use a separate valid request for the opposite terminal decision.

## 120 — mandatory removal: integrated

1. Advisor: `/advising/students/<studentId>/rules`, choose **Academic term**. Select **Mandatory course**, permitted **Reason**, enter explanation, **Submit removal request**. Use genuinely eligible course/reason; invalid submission produces no alert.
2. Expect pending request and Coordinator **Mandatory-course removal needs review**. View details opens `/coordinator/mandatory-removals`.
3. Repeat same pending course/term: no second request/notice. Coordinator can inspect/decide through existing screen. This notice concerns incoming review work, not a newly implemented student removal-decision alert.

## Historical pending cases (superseded by 18 and 26 November updates)

| Case | Dependency |
| --- | --- |
| 117 extra-hours approval/rejection | Omar deferred until return from work: Omar Khaled's approval workflow |
| 120 incoming extra-hours | Same missing upstream submission workflow |
| 120 incoming financial-reversal requests | Omar deferred: Yahia's pending-review workflow; completed refunds are not requests |
| 91/93 genuine Paymob success/failure/retry | Sandbox configuration and public HTTPS callback absent |
| 92 official installment policy | Configurable code works; synthetic fixture is not official policy |

Do not mark these passed based on helper tests. No public API manufactures notifications.

## Results and release

For each test record requirement/case, account, request ID, time, expected/observed output and PASS/FAIL/BLOCKED. Attach a screenshot or downloaded file where useful; never include credentials/cookies/provider secrets.

Before release: runnable tests pass; deferred integrations and real gateway gaps are resolved or explicitly accepted by the team/product manager; user approves the manually tested result. Use a merge PR, no rebase/force push. This work has not pushed or merged into main.

## Latest acceptance steps ? 18 November 2026 (supersedes deferred workflow sections)

The extra-hours and financial-reversal workflows are now present. No shared fixture was created or reset during integration. Use separate browser profiles for Advisor, Coordinator and student; existing paid/deferred requests cannot be reused for a fresh approval. Do not change production deadlines just to bypass validation.

### Extra-hours submission and decisions: 120 and 117
1. Sign in as Advisor@guc.edu.eg. Open the advising student's schedule from Advising students ? View schedule. Select an open term with an editable draft/reopened schedule for a non-probation student. If unavailable, mark BLOCKED and arrange an agreed test fixture; the previously recorded term deadline may have passed.
2. Find Extra-hours requests ? Courses to include in the request. Select an eligible remaining/previously attempted course not already selected in the draft, within the displayed hour limit. Click Submit extra-hours request. Expected: pending request with stored itemized cost; no charge, wallet debit or usable extra hours.
3. In the Coordinator window open Notifications and refresh/wait for polling. Expected: one Extra-hours request needs review notice per active Coordinator; View details opens /coordinator/extra-hours. Admin, unrelated students and Advisors do not receive this Coordinator notice.
4. On Extra-hours requests, search the student ID, locate the pending request, fill Decision note for that student with a distinctive test note, and click Approve. Expected: approved / Awaiting Payment Choice; no payment or activation yet.
5. In the owning student's window open Notifications. Expected: one Extra hours approved notice containing course codes, requested hours and the exact note; View details opens /student/extra-hours. The new request is ready for tests 88/90/91/92. Refreshing must not duplicate notices.
6. Create a separate eligible request and use Reject with a distinctive note. Expected: one Extra hours rejected notice linking to decision history, with courses/hours/note; no charge or activation. A resolved request cannot be decided again.

### Reviewed refunds/cancellations: 120 and existing 117
1. Use an agreed disposable paid/deferred request. Approval here changes financial history; preserve the existing meeting fixtures unless intentionally choosing them for this test.
2. Sign in as the owning Advising Student ? Refund requests (/student/financial-reversals). On the intended charge click Request refund or cancellation, enter Request reason, then Submit request. An assigned Advisor can also submit from their Refund requests page.
3. Expected: request Pending; wallet and original charge unchanged; duplicate submission blocked. Coordinator Notifications shows Refund or cancellation request awaiting review; its link opens /coordinator/financial-reversals.
4. Coordinator opens the pending request's review controls, enters Coordinator response note, then chooses Reject request. Expected: request rejected, original charge/wallet unchanged. This is not a completed refund, so no refund-completed notice should appear.
5. Submit another request for an eligible charge. Coordinator enters a response and chooses Approve and execute. For a paid charge, expect one wallet refund credit and one student Payment refunded to wallet notice. For an unpaid deferred charge, expect cancellation, no wallet credit and one Deferred charge cancelled notice. Check payment history and wallet, not only the success message.
6. Repeat refresh/review attempts. Expected: no second reversal, no duplicate credit or completion notice; another student's account cannot access these requests.

Record PASS/FAIL/BLOCKED with student ID, request ID, action, expected and actual result. Automated notification browser checks and real repository transactions passed; the complete new submission/review UI sequence above still requires manual acceptance. Real Paymob sandbox success/failure/retry remains separately pending configuration.
