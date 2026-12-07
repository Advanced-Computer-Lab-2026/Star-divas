# Student Schedule - requirements 31 through 49

27 November Profile integration: kept Seif's 18c740a schedule QA and UI changes while preserving 117/119 transactional producers. Browser read-state assertions now follow template unread-dot semantics and verify the persisted API flag.

Requirement 93 (10 November): the extra-hours assignment guard additionally excludes paymentReconciliationRequired requests. Late superseded gateway success is recorded for review by payment processing, not silently applied to schedules. Existing valid history/slots are not automatically deleted; no new attribution or authority changes beyond this guard.

10 November 2026 Requirement 91 integration: `scheduleSlotAssignment.repository.ts` now requires a settled approved extra-hours entitlement and matching financial record when assigning a course linked to an extra-hours request, tags each new slot with extraHoursRequestId, and preserves the tag on staff replacement. Request touching inside the seat/schedule transaction conflicts with concurrent refunds; the existing reversal removes attributed additions/releases capacity. Withdrawn requests do not gate ordinary assignment; ambiguous active requests are rejected. No other scheduling rules were changed; no server-only marker added to this shared test seam. A disposable-replica-set test verified unpaid blocking, successful attribution/replacement and refund revocation. See [Milestone 2](PROFILE-MILESTONE-2.md).

## Student schedule UI/UX redesign — 26 November 2026

Advisor Requirement 31 access was rechecked with the real Advisor test account after the user reported that the schedule could not be seen. The protected schedule route and weekly timetable were working, but the only directory access link sat in the final column of the wide `/advisor/students` table and was effectively hidden until horizontal scrolling. `advisorWorkspace.tsx` now places the existing `View schedule` action directly below each eligible student's identity in the first column; students without a schedule still receive no schedule link, and `Open details` remains in the Actions column. The destination, term query, authorization and schedule rendering are unchanged. Live verification signed in normally, confirmed the action was visible without horizontal scrolling, opened `/advising/students/64-10005/schedule?termId=…`, and observed the Requirement 31 weekly timetable with course code/name, lecture/tutorial/lab times, rooms and days off. Scoped ESLint, the 20 focused Requirement 31/34/49 tests and `git diff --check` passed.

The student-facing `/student/schedule` page was reorganized without changing the purple palette, API contracts, permissions or requirement behavior. The page now follows one clear sequence: schedule identity/status and summary, weekly timetable, registered-course inspection, then the role-specific change workspace. The redesign is confined to `src/components/student-schedule/` plus the existing Seif browser helper; no global CSS, shared primitive or colleague feature file was changed.

- `scheduleHeader.tsx` always exposes the schedule status and groups study group, registered load, days off and version into one compact definition-list summary. Review-ready copy now states clearly that the schedule is complete but not yet final.
- `studentScheduleView.tsx` moves meeting-type badges beside the timetable heading, auto-selects the first registered course, gives the course workspace its own heading and places Normal/Advising Student actions inside one visually distinct `Change your schedule` region.
- `weeklySchedule.tsx` and `scheduleSlotCard.tsx` keep the same data and responsive horizontal scrolling while removing unnecessary elevation/opacity drift, restoring the 14px text floor and making table hierarchy quieter.
- Registered-course and meeting panels use a clear selected state, course/credit totals and immediate assigned-meeting details instead of opening on an empty prompt.
- Normal Student group previews are accessible tabs with a structured group summary. The swap request and activity areas are separated; activity views are tabs, open/closed state is explicit, disabled submission explains why, and every original submit/withdraw/complete/history action remains.
- Advising Student slot changes now explain that staff choose the alternative and the timetable stays unchanged until approval. The request card exposes open/closed status, a clearer `Meeting to change` field, a single primary submission action and a persistent history link.

Verification: full ESLint passed; the focused schedule/request suite passed **38/38**; Next's split production compile and generate modes passed; the isolated real-MongoDB/production-browser suite passed **14/14**, including Normal Student, Advising Student, Advisor, Coordinator and Administrator flows at 1280px, 900px and 390px with no page overflow. Generated desktop/mobile screenshots were visually reviewed. The standard full TypeScript command remains blocked only by the pre-existing missing Jest globals in `tests-jest/core.test.ts`.

### Advising PDF clarity and student request history follow-up

Requirement 49 already authorizes both Normal and Advising Students, but only for a `processed` schedule. A `readyForStudentReview` Advising schedule remains intentionally non-downloadable until staff process it. The review-ready notice in `scheduleHeader.tsx` now states when the PDF becomes available, and `studentScheduleReader.test.ts` explicitly proves both the processed-Advising success case and review-ready rejection.

The student branch of `/student/slot-changes` was redesigned separately from the unchanged Advisor/Coordinator workspace. Students now get All/Pending/Approved/Rejected/Withdrawn status tabs instead of an empty staff-style filter form, a single header refresh action, structured request cards, focused details that temporarily replace the list, outcome-specific pending/approved/rejected/withdrawn guidance, a clear staff-response block, and pagination only when another page exists. Submission, detail, withdrawal, response and approved-replacement behavior is unchanged. Verification after this follow-up: focused schedule/request tests **38/38**, isolated MongoDB/production-browser suite **14/14**, split production compile/generate and scoped ESLint passed; 1280px/900px/390px screenshots showed no page overflow.

The Advisor/Coordinator branch of `/advising/slot-changes` was then reorganized into two explicit modes. The review queue has one compact search row, the existing filter popover, clearer student/course/status cards and no duplicate clear/refresh controls. Opening a request replaces the queue rather than stacking another workspace above it; the focused review orders information as request identity and meeting context, alternative comparison, then a distinct decision surface with one primary approval action and a secondary destructive rejection action. Returning restores the search, filters and page. APIs, authorization, Advisor scoping, Coordinator access, Cairo date filters, capacity/clash rules, approval/rejection transactions and the purple design tokens are unchanged. Production changes remain inside Seif's `student-schedule` components; no global CSS or colleague feature file changed. Verification: scoped ESLint, focused schedule/request tests **38/38**, split Next production compile/generate, and isolated real-MongoDB production-browser checks **14/14** across Advisor, Coordinator, student and Administrator flows at 1280/900/390px. Generated queue/detail screenshots were visually reviewed with no viewport overflow.

## Seif requirements audit and functional fixes — 26 November 2026

Scope: all 19 requirements assigned to Seif in `docs/TODO.md` (31–49, 49 marks), on branch `codex/fix-seif-schedule-qa`. The user authorized fixes but required the same UI and no changes to colleagues' work. Application edits are confined to the Student Schedule request repository/rules and slot-change components. Shared primitives, styles, models, auth, academic rules, financial features and schedule lifecycle services are unchanged.

### Fixes

- `ScheduleRequestRepository` normalizes **detached read DTOs** for schedule/template/offering meeting types and existing request component types. Existing `Lecture`/`Tutorial`/`Lab` records now compare consistently with canonical `lecture`/`tutorial`/`lab`. No read migrates or updates database records. Metadata, selected-course objects and extra-hours attribution are preserved. The supplied Advisor's existing pending CSEN 701 request previously showed no alternatives; after the fix it shows group 2, its 28/30 free seats, and its actual CSEN 702 lecture clash. Closed-deadline approval remains disabled correctly.
- `completeSchedule` rejects selected courses with no assigned meetings before swap submission/completion or slot-change submission/approval. This closes the mismatch with the weekly reader when a stale valid flag exists. It does not replace the academic-rules owner's prerequisite/mandatory/allowance validation.
- New `slotChangeFilters.tsx` wraps the **unchanged shared `FilterMenu`** only on Seif's request screen. It shifts an overflowing panel into the viewport and restores trigger focus after keyboard/inside-panel closure. Existing controls, labels, styling, dimensions and desktop placement are preserved. At 390px the staff panel moved from approximately x=-223px to x=16px, with its right edge approximately 374px. No shared UI component or global CSS was edited.
- Updated the existing schedule browser helper to open Filters, use the current Apply/Search controls, assert that the panel stays within the viewport at 1280/900/390px, and verify Escape restores focus. No production UI was changed to satisfy old test labels.

### Requirement evidence

PASS below means the described scenarios passed; the upstream academic-validity dependency is listed separately.

| Req | Result | Exercised evidence |
| --- | --- | --- |
| 31 | PASS, with upstream caveat below | Supplied Normal/Advising Student timetable reads, names/types/times/rooms/days off; Advisor/Coordinator/Admin advising reads; Administrator read-only controls; own/foreign isolation; incomplete draft/reopened schedules hidden from students. |
| 32 | PASS | Supplied Normal Student: 4 courses/18 hours; Advising Student: 3 courses/14 hours; isolated catalogue-backed totals; no duplicate meeting credit counting. |
| 33 | PASS | Actual course selection reveals Lecture/Tutorial/Lab details and correct assigned day/time/room. |
| 34 | PASS | Complete destination-group previews; exact subject-set exclusions and duplicate group ambiguity tests; same-term published offering validation. |
| 35 | PASS | Multi-destination submission, stored identity/group, one-active protection, reload persistence, open/closed deadline enforcement. Legacy capitalized data covered by real persistence regression. |
| 36 | PASS | Actual eligible partner saw complete anonymous timetable. Nonempty HTTP DTO contained only `id`, `currentGroup`, `desiredGroups`, `slots`; no requester identity fields. |
| 37 | PASS | Actual UI completion exchanged all Lecture/Tutorial/Lab meetings and groups; persisted both versions/groups; concurrent completer and rollback tests passed. |
| 38 | PASS | Open/Withdrawn/Completed history through UI, accepter's group direction after reload, Expired status on supplied closed-term data. |
| 39 | PASS | Actual own open withdrawal; terminal/foreign/deadline rejection tests. |
| 40 | PASS after fixes | Actual review-ready request submission with and without a note; duplicate rejection; incomplete selections denied; legacy capitalized records create canonical valid requests. |
| 41 | PASS | Student saw Pending/Approved/Rejected/Withdrawn, staff response, exact approved replacement and resolver details; reviewed records persisted after reload. |
| 42 | PASS | Actual pending withdrawal; terminal records have no withdrawal action; ownership/state HTTP and domain checks. |
| 43 | PASS | Assigned Advisor versus Coordinator lists; student ownership; other-student/former-Advisor isolation; Administrator and Normal Student denied request access. |
| 44 | PASS | Actual student-ID, student-name and course-code searches; literal case-insensitive query tests. |
| 45 | PASS after fix | Actual combined status/Advisor/course/Cairo-date filters; inclusive midnight persistence tests; inverted/invalid dates rejected; staff and student panels remain usable at 390px. |
| 46 | PASS | Open matching request details, Back preserves search plus all five filters; network/detail retry and decision-busy protections exercised. |
| 47 | PASS after fix | Supplied legacy-data comparison now shows the real alternative, capacity and clash. Isolated UI compares full seats, available seats and a real overlapping tutorial. |
| 48 | PASS after fixes | Actual Advisor approval and Coordinator rejection, optional notes, canonical and legacy types, exact replacement, review-ready state retained, old/new seat counts verified, final-seat concurrency and transaction rollback. |
| 49 | PASS | Actual normal-student download and processed-advising fixture PDF both 200 `application/pdf`, private/no-store, correct metadata and readable A4 rendering. Review-ready downloads denied; staff and foreign-student downloads denied. |

### Verification and boundaries

- Focused schedule suite: **38/38 passed** (`studentScheduleReader`, `scheduleSwapGroups`, `scheduleSwapRequests`, `slotChangeRequests`, `scheduleRequestClient`). New incomplete-selection regressions failed before the fix.
- Updated real MongoDB persistence plus production browser suite: **14/14 passed**, including legacy-case regression, final-seat/concurrent completion races, rollback, current-Advisor reassignment, Cairo date boundaries, processing/submission race, all-role browser flows, retries and responsive filter/focus checks. The new legacy-data regression also failed before the fix.
- Independent isolated HTTP role/invalid-input matrix: **48/48 passed**, plus nonempty anonymity and request-detail ownership checks. All five supplied role logins and source-data reads were separately verified.
- Full ESLint passed. Full default tests: **482 passed, 1 existing unrelated failure, 6 skipped**. The existing failure is `tests/extraHoursFinancialRecords.test.ts:303`, whose old assertion expects `Apply filters` instead of the existing shared menu's `Apply`; this colleague-owned test was left unchanged.
- Standard `npm run build` and full TypeScript remain blocked by missing installed Jest globals (`describe`/`test`/`expect` in `tests-jest/core.test.ts`). No changed source/test file adds a TypeScript error. Next's documented split `compile` then `generate` modes produced the unchanged production runtime used for the browser suite; this is **not** recorded as a passing standard build. Dependencies/package files were not edited.
- Before/after drift scans: no new UI/backend drift introduced. Existing visual scan leads were preserved per the user's same-UI instruction; the backend heuristic remains at 271 leads, mostly existing adapter/guard convention false positives.
- Browser evidence is generated under git-ignored `.cache/schedule-request-qa/`. Normal and processed-Advising PDF downloads were also rendered and visually checked in the OS temporary QA directory. Test credentials and connection strings are not recorded here.
- Cleanup completed: the persistence/browser suite dropped its owned database automatically; the additional interactive fixture server was stopped and its guarded disposable database removal was confirmed. Temporary fixture scripts/account manifests were removed. No test server remains on port 3104; the requested local dev server on port 3000 remains available.

The supplied Winter term's advising deadline is **15 November 2026** and swap deadline **20 November 2026**. At this audit's date both are closed, so their new-request controls correctly remain disabled. Positive mutation flows were run against owned disposable databases with open deadlines. Shared schedules, requests, offerings, academic records and term dates were not modified; shared accounts were only used for normal authentication and read checks.

**Colleague handoff, left unchanged:** requirements 79–81 own full academic-validity enforcement before marking ready/processing. The earlier reproducible lifecycle gap can mark an academically invalid timetable valid (missing mandatory/prerequisite/allowance checks); Seif's reader necessarily depends on that upstream publication contract. The new request completeness guard fixes missing selected meetings, but does not claim to repair the separate lifecycle/academic-rules implementation. Do not silently alter those owners' files as part of this slice.

## Draft construction and extra-hours requests — 9 November 2026

The advising student schedule workspace now also hosts the staff-only draft builder for requirements 62 and 71–74. Advisors and Coordinators can create an open draft, add eligible non-mandatory courses, remove selected courses, review the selected/allowed/approved-extra/remaining hour totals, and save an incomplete draft. `selectedCourses` is distinct from `assignedSlots`, allowing selection before meeting slots are assigned. Eligibility is checked server-side against the student's remaining-course record, major/semester placement, completed prerequisites, current term, published cohort offering, mandatory-course removals, and hour limit. Removing a selected course removes all of its assigned meeting slots and releases their offering seats in one transaction. Mandatory candidates cannot be removed through this UI. `readyForStudentReview`/processing validations reject selected courses missing required meeting components.

The Coordinator's `Course slots & remaining capacities` selector is filtered by the same term-specific eligibility snapshot: it includes courses eligible to add and courses already selected in the draft, and hides every other published offering. It refreshes after schedule changes and fails visibly if eligibility cannot be loaded. The Administrator schedule page remains read-only and its existing course-capacity selector is unchanged.

The same workspace provides the Advisor extra-hours request panel (requirements 83 and 96). It supports itemized requests from the student's course history, repeat/new hourly rates, current eligibility feedback and pending-only withdrawal by the submitting Advisor. The separate Coordinator page `/coordinator/extra-hours` (requirements 84–87) supports paginated student-ID search, Advisor name/email filtering, term/decision/settlement filters, course-price and eligibility details, and approve/reject decisions with a required note. Approval revalidates current eligibility and changes the request to `awaitingPaymentChoice`; it does not change the schedule or create payment records. Payment and applying paid hours remain with their corresponding requirement owners.

The current policy proxy for “graduating within one year” is semesters 9 or 10, per the user's clarification; review this assumption before relying on it as an official policy. No Atlas writes or index provisioning were done for this feature. Implementation details and schema are in [Extra-hours requests](EXTRA-HOURS-REQUESTS.md) and [DATABASE.md](DATABASE.md#extra_hours_requests).

## Sprint 2 implementation — 5 November 2026

Seif owns requirements 35–48 (36 marks), confirmed against the supplied university workbook and `docs/TODO.md`. Baseline on this checkout: 374 passing tests, 3 intentional skips, lint and production build pass. The branch was renamed at the user's request to `student-schedule-requests`.

### Full requirements 31–49 audit — 6 November 2026

The follow-up review includes Sprint 1 schedule/course/group-preview/PDF requirements as well as every Sprint 2 request. Confirmed UI fixes add the actual inclusive Cairo deadline and server-derived request availability, disable closed/unconfigured submissions, discard ineligible selected swap groups, correct the accepter's completed-history direction, preserve the selected term on Back to schedule, show readable requested/replacement meetings and responder names in details, and announce successful decisions/withdrawal. Comparison and Advisor-options failures now have working local retry controls; staff result/filter changes are disabled during decisions. The request HTTP client maps network/non-JSON errors to a safe availability message. Existing 38/40px schedule actions and the reopen prompt now use the shared 44px controls and design tokens.

Browser review also caught a mobile filter-grid overflow when a long Advisor label was selected. The form now uses a zero-minimum-width fieldset and an explicit single-column mobile grid; the populated filter/comparison screen passes at 390px. The PDF now uses clear metadata/meeting separators, readable component labels and a Cairo generation timestamp; the downloaded PDF was rendered with Poppler and visually inspected.

`ScheduleTerm`/`WeeklySchedule` add optional deadline/window read fields; `SlotChangeDetail` adds optional published meeting definitions and resolver display name. These are DTO changes only, with no database schema migration or historical snapshots invented. Approval authorization/capacity validation remains in the service. The expanded isolated fixture includes all three component types, an Administrator and explicit rejected requests.

The user approved enforcing Administrator read-only schedule access conditional on reviewing every other requirement first. Reviewed the roles across all **128 functional requirements** in the original `University Scheduling System Requirements.xlsx`, including the non-functional sheet for any broad access override, and the Markdown specification. Requirements **16–27 and 128** grant Administrator term/catalogue/offering management; **10** grants account activation/deactivation; **98–102 and 127** grant financial reads/exports and the specific reversal workflow. Requirement **102** can revoke related extra hours and schedule additions through its own transaction; it does not grant arbitrary student schedule editing. Requirements **59 and 123–126** provide advising/activity reads and exports. None grants an Administrator the student schedule actions assigned to Coordinators in **28–30** or Advisors/Coordinators in **76–82**.

Corrected the shared `ScheduleSlotAssignmentService` guard for all six slot/lifecycle mutations, the `ScheduleAssignmentService` group-assignment guard, and the three `ScheduleTemplateService` write guards (including its existing deletion action). All template/term reads remain available to their previous staff roles. The weekly DTO now supplies optional server-derived `canEditSchedule`; the shared screen hides lifecycle controls when absent/false, including on `/students/[studentId]/schedule`. The Administrator schedule page passes no editing student ID to the capacity panel, and the shared directory renders group-assignment actions only for the Coordinator workspace. Administrator catalogue/offering, account and financial services were not changed. Historical activity records may still contain Administrator actors; do not rewrite or reject those records.

Final 6 November verification: **395 default tests passed / 4 opt-in skips**, **12 isolated MongoDB/production-browser checks passed** (including full lecture/tutorial/lab exchange, Cairo midnight boundaries and the final Administrator permission checks), clean typegen/TypeScript/lint/build/diff checks, and **0 findings across Student Schedule + TopNav + the changed Administrator page/directory UI scan**. The expanded production-browser sequence passes student/Advisor/Coordinator workflows, PDF download, simulated HTML/503 recovery, decision feedback, filtered-result preservation, and closed-window controls. It confirms Administrator timetable/capacity reads, template/detail/term reads, denial of all six advising mutations and their aliases, denial of group assignment and valid template create/update/delete, no edit action on the shared schedule route, and no group-assignment controls in the Administrator directory. Screenshots at 1280/900/390px and the downloaded PDF were inspected. The backend scan retains its 191 pre-existing heuristic leads; no new layer violation was introduced. Every temporary database was cleaned up. All audited requirements 31–49 now pass the recorded checks; this does not assert that every unrelated team requirement was functionally tested.

| Requirement | Audit evidence / current result |
| --- | --- |
| 31 weekly schedule and role access | Live timetable and days off, student ownership, hidden draft/reopened schedules and staff reads pass. Administrator reads remain available; slot/lifecycle, group-assignment and template writes are denied. |
| 32 registered courses and hours | Canonical catalogue totals and unique courses verified in unit/live reader and browser. |
| 33 assigned course meetings | Selecting a course shows Lecture/Tutorial/Lab details; all three types verified. |
| 34 eligible group preview | Exact course-set inclusion/exclusion, published same-term groups and complete three-component previews pass. |
| 35 submit swap | Persisted identity/current group, eligible destinations, one active request and inclusive deadline enforcement pass. |
| 36 anonymous eligible swaps | Explicit anonymous DTO, exact subjects/term, desired-group membership and processed-state checks pass. |
| 37 atomic completion | One concurrent winner; every lecture/tutorial/lab assignment and both groups/versions exchanged with unchanged seat totals. |
| 38 own swap history | Requester and accepter history, completed direction, withdrawn/expired status presentation pass. |
| 39 withdraw swap | Own open-only and deadline/state guards pass; browser withdrawal confirms success. |
| 40 request slot change | Own review-ready meeting, optional note, server-derived course/component and closed-window rejection pass. |
| 41 status and response | Readable requested/replacement meetings, response note and responder shown; own history isolated. |
| 42 withdraw slot change | Pending-only withdrawal and explicit success feedback pass. |
| 43 staff list | Current assigned-Advisor scope, Coordinator access and reassignment revocation pass. |
| 44 search | Literal student ID/name/course search and special-character handling pass. |
| 45 filters | Combined status/Advisor/course/date filters, Cairo midnight inclusivity and clear/reset pass. |
| 46 open details | Detail selection, keyboard focus, independent retries and unchanged filters after closing pass. |
| 47 slot comparison | Actual meetings, remaining seats, clashes, stale-data refresh and mobile horizontal scrolling pass. |
| 48 approve/reject | Final-seat race, rollback, preserved review state/extra-hours attribution, rejection without seat/timetable changes and live confirmations pass. |
| 49 processed PDF | Normal-student real browser download/valid PDF, advising review-ready PDF denial and visual inspection pass; processed advising eligibility is also unit-tested. |

Evidence lives in `tests/studentScheduleReader.test.ts`, `tests/scheduleSwapGroups.test.ts`, `tests/scheduleSwapRequests.test.ts`, `tests/slotChangeRequests.test.ts`, `tests/scheduleRequestClient.test.ts`, and the expanded `tests/scheduleRequestsPersistence.test.ts` / `tests/support/scheduleRequestBrowser.ts`. Production browser screenshots and the synthetic downloaded PDF are in ignored `.cache/schedule-request-qa/`.

Requirements 35–39 now have request models, a session-scoped repository, service, strict validators, private signed-session APIs at `/api/schedule-swaps` and `/api/schedule-swaps/[id]`, and student controls below the existing group preview. Every submission rechecks eligible templates and complete published-offering snapshots. Completion rechecks both processed schedules, course sets, deadline and request state, exchanges both schedules/groups and increments versions in one transaction. Counts remain unchanged because the exchange has zero net seat movement. Public open results use an explicit anonymous allowlist. Own history includes both participants and the captured matched group. Deadline-expired history is derived on reads without database writes.

User-approved decisions: completing another request automatically withdraws the accepter's own open request in the same transaction. Requirement 81 rechecks pending requests inside the processing transaction and serializes submissions against processing. The directory query and workflow grouping include both swap participants, even when search returns only the accepter.

Requirements 35–39 are covered by focused domain/HTTP tests, real MongoDB transactional tests, and production-browser submission/completion/withdrawal flows. Public meeting fields are allowlisted, including when legacy stored meetings contain extra properties.

The subsequent requirements 40–48 implementation adds `/student/slot-changes`, `/advising/slot-changes`, `/api/slot-change-requests` and `/api/slot-change-requests/[id]`. The schedule page contains the self-only submission form; a processed student can still read their history but cannot submit. Staff search/filter/detail/compare/decision controls use shared primitives and tokens. Filters include status, Advisor, exact course and inclusive Cairo submission dates, combined with literal student-ID/name/course search. Details close back to the unchanged filters/page. Every Advisor read/decision is restricted to currently assigned students; Coordinators can review all.

Approval rechecks the published same-course/component alternative and the entire timetable, conditionally moves both seats, preserves `extraHoursRequestId`, increments the schedule version and resolves the pending request in one transaction. Submission changes no timetable/capacity but increments the schedule version to serialize against processing. The approved requirement-81 guard now rechecks pending requests inside the processing transaction and requires the review-ready state. Pending withdrawal/rejection remain available after the deadline because they change no timetable. The directory reader derives expired swap status from the current term deadline so dashboard status agrees with student history.

Final verification: 15 focused domain/HTTP tests pass. Full default suite: **389 passed, 4 opt-in database tests skipped**. Lint, explicit route type generation, TypeScript and production build pass. The explicitly approved isolated MongoDB/browser run passed **9 tests**, covering concurrent completion, duplicate submissions, final-seat approval, real query filters and ownership, rollback after seat movement, current-Advisor access, processing's pending check, real-login browser flows, and submission racing processing. The user-approved Coordinator menu fix preserves every link and the other roles' breakpoint behavior. Student, Advisor and loaded Coordinator screens fit at **1280/900/390px**; Coordinator menu open/close was also verified. Screenshots were visually inspected. Focused new-UI audit: zero findings; the backend scan's additional leads were error-mapping/helper heuristics, with no new query-layer violation.

The first test-database attempt exceeded this cluster's 38-byte database-name limit; the test now generates a guarded 37-byte `acl_req_test_<24 hex characters>` name. Each completed test run removed its temporary database and stopped its server. Existing project records were not changed. A read-only check confirmed Winter 2026/2027 deadlines of 15 Nov (advising) and 20 Nov (swap), both open on 5 Nov. Existing Course duplicate-index and processing `new`-option deprecation warnings are unrelated and were not expanded into this feature's scope.

### Sprint 2 API and verification commands

All new success responses are `{ success: true, data }`; errors use `{ error }`, with validation `details` when applicable. Responses are private/no-store and vary by Cookie. Missing sessions return 401; forbidden role/origin 403; unknown or inaccessible request 404; stale state, deadline, duplicate active request or capacity conflicts 409; invalid/repeated/unknown input 400; database availability failures 503. Identities are always read from the signed session/current account.

| Route | Input / result |
| --- | --- |
| `GET /api/schedule-swaps` | Required `term`, optional `view=own|open` and `page` (20 rows). Open results contain only request ID, group options and allowlisted meeting fields; own results contain group/status/date history and whether the viewer requested it. |
| `POST /api/schedule-swaps` | `{ term, desiredGroups: number[] }`; server derives the requester, current group, schedule and subjects. |
| `PATCH /api/schedule-swaps/[id]` | `{ action: "complete"|"withdraw" }`; returns only the changed ID/status. |
| `GET /api/slot-change-requests` | Optional `term`, `page`, `status`; staff additionally use `search`, `advisorId`, `courseCode`, `startDate`, `endDate`. Combined server-side filtering and 20-row pages. |
| `POST /api/slot-change-requests` | `{ term, courseCode, currentSlotId, preferenceNote? }`; server derives component, offering, student and Advisor. |
| `GET /api/slot-change-requests/[id]` | Owner/authorized staff details. Staff receive current meeting/capacity, same-component alternatives with remaining seats and actual overlapping meetings. |
| `PATCH /api/slot-change-requests/[id]` | `{ action: "withdraw" }`, `{ action: "reject", responseNote? }` or `{ action: "approve", approvedSlotId, responseNote? }`. |

Run `npm test`, `npm run lint`, `node node_modules/next/dist/bin/next typegen`, `node node_modules/typescript/bin/tsc --noEmit --incremental false`, then `npm run build`. This Windows sandbox requires elevated execution for Next's configuration/type generation/build and the two Bash audit scripts; that is an environment restriction. The already-declared Playwright dependency was missing in this checkout and has been installed without changing dependency requirements or the checked-in lockfile.

Optional database test: load `.env.local`, set `SCHEDULE_REQUEST_TEST_CONFIRM=isolated-database`, then run `npm run test:schedule-requests:persistence`. Set `SCHEDULE_REQUEST_BROWSER=1` as well to exercise a production `next start` instance using real fixture logins and installed Microsoft Edge at desktop/tablet/mobile widths. The test creates a UUID-named database and deletes only that database after it stops the test server. It never changes source-database users, schedules, passwords or notifications. Browser screenshots go to ignored `.cache/schedule-request-qa/`. Clear the opt-in variables when done.

Integration handoff for requirements 117/119: transitions are persisted by `ScheduleSwapService` and `SlotChangeService`; stable event identities can combine request ID and transition (`open`, `completed`, `withdrawn`, `approved`, `rejected`). Notify only authorized/relevant recipients through the existing publisher. No duplicate feed, email behavior or notification producer was introduced as part of Seif's requirements.

### Sprint 2 shared-file changes

| Existing file | Change |
| --- | --- |
| `src/components/student-schedule/studentScheduleView.tsx` | Mounts the role-appropriate swap panel or slot-change form; existing timetable/course/group preview behavior is retained. |
| `src/utils/navigation.utils.ts`, `src/constants/auth.ts` | Staff/student request links and the advising-student-only history page guard. API authorization remains independent. |
| `src/components/navigation/topNav.tsx`, `.cursor/skills/ui-design-audit/reference.md` | User-approved Coordinator menu at every width; other roles retain the original breakpoint. |
| `src/repositories/scheduleSlotAssignment.repository.ts` | User-approved in-transaction pending-request check and review-ready predicate for processing. |
| `src/repositories/student-directory.repository.ts`, `src/services/student-directory.service.ts` | Deadline-derived expired status and user-approved completed-swap workflow for both participants, including filtered searches. |
| `package.json` | Opt-in persistence command; no dependency requirements/versions or lockfile changes. |
| `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md` | Implementation, transaction/data contracts, verification and ownership handoff. |

6 November audit shared-file additions: `schedule.types.ts`/`schedule.service.ts` add the server-derived editing capability, `scheduleSlotAssignment.service.ts`, `scheduleAssignment.service.ts` and `scheduleTemplate.service.ts` enforce the workbook's write-role split, `app/admin/students/[studentId]/schedule/page.tsx` retains a read-only capacity viewer, and `components/students/studentDirectoryTable.tsx` hides Administrator group-assignment actions. Tests in `scheduleSlotAssignment.test.ts`, `scheduleAssignment.test.ts`, `scheduleTemplate.test.ts` and `studentScheduleReader.test.ts` cover denial before persistence and retained read access across draft/review-ready/processed/reopened schedules. Existing Coordinator success tests remain in place. The browser helper additionally checks every mutation alias, valid template create/update/delete rejection, term/template read access, the shared schedule page and Administrator directory.

New files are limited to the two request models, request DTOs/validators, session-scoped repository, pure rule/error helpers and services/runtime composition, HTTP adapters/routes, the two pages, request hook/UI components, and focused unit/persistence/browser tests. Production uses only the configured MongoDB; the in-memory store exists exclusively under `tests/support`.

## Sprint 1 state (8 October 2026)

The Student Schedule vertical slice now implements:

- Requirement 31: a student can view the complete weekly timetable for the selected/current term.
- Requirement 32: a student can view unique registered courses, canonical credit hours, and the verified total.
- Requirement 33: a student can select a registered course and inspect every assigned lecture, tutorial, and lab meeting.
- Requirement 34: a normal student can view every eligible destination group number and that group's complete weekly lecture, tutorial, and lab timetable.
- Requirement 49: a Normal or Advising Student can download their own processed schedule as a real PDF generated from the current database record.

Requirement 34 is a read-only discovery feature. It does not submit or approve a whole-schedule swap; requirements 35 through 39 own that later workflow. Requirement 49 is also read-only and never changes a schedule, slot capacity, or workflow state.

The reader uses the protected weekly API and real MongoDB collections configured through the root `.env.local`; there is no production mock or in-memory fallback.

For a repeatable requirements 31-34 and 49 evaluation fixture, run `npm run seed:student-schedule` to preview the target records. Apply it only with `SCHEDULE_FIXTURE_CONFIRM=student-schedule` and `--apply`. The idempotent transactional seed uses the existing `demo.student1`, `demo.student2`, and `demo.advisor1` password hashes; it creates three complete catalogue/offering records, published groups 71 and 72, and processed Normal/Advising Student schedules. Group 72 has the same course set at different times, which makes the positive requirement-34 path demonstrable. Re-running repairs these tagged records without duplicating them.

The fixture was applied to the configured database on 9 Oct 2026 for term `68df00000000000000000002` (Winter 2026/2027). Live protected-endpoint verification returned seven meetings, three registered courses, 12 credit hours, eligible destination group 72, a successful Advisor staff view of student `99-91002`, and a `200 application/pdf` processed-schedule download for student `99-91001`. The post-seed integrity audit reported no duplicate business keys or fixture-related dangling references/capacity errors. Four unrelated dangling legacy offering rows predated the fixture and remain deliberately untouched.

On 9 Oct 2026, the configured database had three date-overlapping "current" terms: the real Winter 2026/2027 term and test terms labelled 2028/2029 and 2030/2031 whose dates were incorrectly set in October 2026. `scripts/repair-term-date-conflicts.mjs` transactionally normalized the legacy term values to MongoDB dates and aligned every test term with its academic year without changing IDs or references. The term service now rejects overlapping ranges on create and update. The schedule repository also returns every candidate if legacy corruption ever reappears; it no longer truncates the recovery selector to two terms.

## Routes

On 11 Oct 2026, the advising schedule workspace gained a Back to student button beside Refresh schedule, including loading/error states. The server resolves the signed actor to choose coordinator or advisor student details and preserves the selected term. `StudentScheduleScreen` accepts an optional `backHref`; student self-service pages do not receive this staff button.

On 10 Oct 2026, the coordinator's advising-student row **View schedule** action moved from the removed student panel on `/coordinator/advisors` to `/coordinator/students`. It reuses `getAdvisingScheduleHref` and the previous schedule-status/academic-term visibility conditions, preserving the row's term ID. The action appears only in the coordinator workspace for advising students; the shared administrator directory is unchanged.

- `/student/schedule`: the signed-in student's schedule.
- `/students/<studentId>/schedule`: authorized staff view; students remain restricted to themselves by the service.
- `/admin/students`: Administrator-owned student directory.
- `/admin/students/<studentId>`: Administrator student details and schedule entry point.
- `/admin/students/<studentId>/schedule`: Administrator read-only schedule view.
- `/advising/students/<studentId>/schedule`: staff schedule workspace that reuses the reader.
- `GET /api/schedules/weekly?studentId=<optional>&term=<optional>`: private read API.
- `GET /api/schedules/weekly/pdf?term=<optional>`: private student-only processed-schedule PDF download.
- `GET /api/health/database`: safe database connectivity check.

Without `term`, the repository resolves the term containing today's Cairo calendar date. Zero matches returns 404. If multiple terms overlap, the 409 response includes the candidate term IDs, years and seasons; the page replaces the former retry-only error with an accessible Academic Term dropdown and **View selected term** action. The service never guesses between overlapping terms. All schedule responses use `Cache-Control: private, no-store` and `Vary: Cookie`.

The schedule reader is reachable from the role-appropriate UI rather than only by entering its URL. Normal and Advising Students use the **Schedule** navigation item, which opens `/student/schedule`. Advisor directory rows and Advisor/Coordinator advising-student details expose term-specific **View schedule** actions. Coordinator normal-student details use `/students/<studentId>/schedule`. Administrators use the dedicated `/admin/students` directory, `/admin/students/<studentId>` details, and `/admin/students/<studentId>/schedule` reader. Requirements 32-34 and 49 remain student-only sections/actions inside the shared reader; staff receive the requirement-31 read-only timetable only.

## Architecture and request flow

```text
page
  -> StudentScheduleScreen
  -> useStudentSchedule
  -> GET /api/schedules/weekly
  -> weekly schedule handler
  -> authenticated actor adapter
  -> ScheduleService
  -> ScheduleRepository
       -> users
       -> terms
       -> schedules
       -> courses
       -> schedule_templates
  -> explicit WeeklySchedule DTO
  -> StudentScheduleView
       -> ScheduleHeader
            -> ScheduleDownloadAction -> GET /api/schedules/weekly/pdf
       -> WeeklySchedule -> ScheduleSlotCard
       -> RegisteredCoursesCard -> CourseSlotDetails
       -> EligibleSwapGroupsCard -> WeeklySchedule
```

The routes wire dependencies. Their handlers authenticate, validate HTTP input, and map errors. The service owns authorization and academic business rules. The repository owns MongoDB queries and serialization. Client components receive explicit DTOs and never import Mongoose models. The PDF endpoint calls the same service and repository path again at download time, so a stale browser screen cannot download a schedule that was subsequently reopened.

## Requirement 34 eligibility rule

An eligible destination is selected using all of these conditions:

1. The authenticated account is an active `normalStudent` viewing their own schedule.
2. The current schedule is `processed` and has a current study group.
3. The candidate is a published standard schedule template for the same term.
4. The candidate group differs from the student's current group.
5. The unique candidate course-code set exactly equals the unique registered course-code set in the student's schedule.

Course-set comparison ignores ordering and repeated weekly meetings. One extra course or one missing course makes the candidate ineligible. The service also rejects inconsistent template term/year/season data and duplicate eligible group numbers with a 409 data error; a later swap request selects a group number, so an ambiguous result must not reach the UI.

Each eligible result contains its serialized template ID, group number, major, semester, complete slot list, and calculated days off. Course names come from the same validated catalogue batch used by requirement 32. The response never exposes a Mongoose document.

Advising students and staff do not receive `eligibleSwapGroups`. Requirement 34 is explicitly for normal students. An empty eligible list is a valid result and has a dedicated empty state.

## Access and workflow rules

Every viewer must have an active current account. Advisors must still be in the advising system.

| Viewer | Allowed target | Visible schedule states | Requirement 34 groups | Requirement 49 PDF |
| --- | --- | --- | --- | --- |
| Normal student | Own student ID | `processed` | Included | Own `processed` schedule only |
| Advising student | Own student ID | `processed`, or valid nonempty `readyForStudentReview` | Omitted | Own `processed` schedule only |
| Advisor | Explicit advising student | All stored states | Omitted | Forbidden |
| Coordinator | Explicit advising student | All stored states | Omitted | Forbidden |
| Administrator | Explicit normal/advising student | All stored states | Omitted | Forbidden |

Students cannot select another identity through a URL or query. Staff must provide a target student. Schedule reads and PDF downloads never change assignments, capacity, validation state, or workflow status. A review-ready Advising Student can view the completed schedule under requirement 31 but cannot download it until it is processed, matching requirement 49 exactly.

## Authentication integration

`src/lib/scheduleSession.ts` delegates to the shared requirement 1 helper `getAuthenticatedActor(request)` in `src/lib/auth.ts`. That helper verifies the signed `guc_session` cookie and reloads the current user record. The adapter narrows the current account to the schedule service's trusted contract:

```ts
{
  userId: string;
  role: UserRole;
  accountStatus: AccountStatus;
  studentId?: string;
  inAdvisingSystem?: boolean;
}
```

Absent, invalid, expired, or logged-out sessions return 401 before a schedule query. The development identity header remains owned by the shared auth helper and is disabled in production. Student identity never comes from local storage, unsigned cookies, or an untrusted header in production.

The 8 October fetch confirmed that Login is present on `origin/logIn` at `e9c811c`, not yet on `origin/main`. Its newer implementation preserves the exact `getAuthenticatedActor(request)` and `guc_session` contract used here, while additionally rejecting inactive accounts and sessions issued before a password reset. Student Schedule does not duplicate credential verification or token issuance. Once Login is merged, its proxy allows both student roles under `/student`; the schedule service remains the final ownership and role authority. The local `.env.local` was missing `SESSION_SECRET`; this audit generated a private random value in that git-ignored file so signed sessions can work locally. The value was not printed or committed.

## API contract

`GET /api/schedules/weekly` accepts only:

| Parameter | Meaning |
| --- | --- |
| `studentId` | Optional target university ID. Student roles default to their authenticated ID. |
| `term` | Optional 24-character MongoDB ObjectId. Omission resolves the current term. |

Success is `{ success: true, data: WeeklySchedule }`. The data includes:

| Field | Contents |
| --- | --- |
| `id` | Serialized schedule ID |
| `student` | Student ID, name, and student role |
| `term` | Serialized term ID, academic year, and season |
| `studyGroup` | Current group or `null` |
| `status`, `version` | Schedule workflow state and version |
| `slots` | Every assigned meeting with course, type, day, time, and room |
| `daysOff` | Unused supported teaching days |
| `isStaffView` | Whether the result is a staff view |
| `registeredCourses` | Student-only unique catalogue courses, credit hours, and assigned meetings used by requirement 33 |
| `totalRegisteredCreditHours` | Student-only server-calculated total |
| `eligibleSwapGroups` | Normal-student-only requirement 34 destinations; each has a complete timetable |

Errors are `{ error: string }`:

| Status | Meaning |
| --- | --- |
| 400 | Invalid, unknown, or repeated query parameters |
| 401 | No authenticated viewer |
| 403 | Inactive/unsupported account or forbidden target |
| 404 | Student, term, or visible schedule missing; inconsistent references |
| 409 | Ambiguous current term or incomplete/inconsistent academic/template data |
| 500 | Unexpected failure; client receives a generic message |

`GET /api/schedules/weekly/pdf` accepts the same strict optional `studentId` and `term` query shape, although the service always binds a student viewer to their authenticated student ID. It returns `application/pdf` with an attachment filename containing the student ID, academic year, and season. The response is `private, no-store` and varies by the signed session cookie. The PDF contains student and term identity, group/version/status, registered courses and verified credit total, every weekly meeting, and explicit days off. It returns JSON errors using the status meanings above; staff access is 403 and a visible but non-processed schedule is 404.

## Database contracts

The requirement 34 reader uses the existing documented `schedule_templates` collection. `src/models/ScheduleTemplate.ts` implements its declared fields and registers the Mongoose model as `schedule_templates`, matching the collection/ref convention.

Required template data:

- `academicYear`, `term`, optional `season`
- `faculty`, `major`, `semester`, `studyGroup`
- `isPublished`
- complete embedded `slots` with course code, slot ID, type, day, start/end time, and room

Indexes match `docs/DATABASE.md`:

- unique `{ term, major, semester, studyGroup }`
- lookup `{ academicYear, season, major, semester, studyGroup }`
- publication query `{ term, isPublished }`

The reader queries templates by exact term ObjectId and `isPublished: true`. It performs no collection writes and creates no seed/demo records. The existing `Schedule` model and `schedules` schema were unchanged for requirement 34.

Template deletion (10 Oct 2026): Coordinators and administrators can delete a template from `/coordinator/schedule-templates` through `DELETE /api/schedule-templates/[id]`, which returns `{ success: true, data: { id } }`. Schedules store no template reference, so `ScheduleTemplateRepository.countSchedulesForCohort` treats a template as in use when any `schedules` row in the same term and study group belongs to a normal student whose `users.major` and `users.currentSemester` match the template. In-use templates return 409 ("This template is in use by N student schedules. Reassign those students first."), missing ones 404. The delete removes only the template document; it never touches schedules or slot capacity. The check and delete are not one transaction, so a requirement-30 assignment racing the delete is not blocked.

## File-by-file responsibilities

| File | Responsibility |
| --- | --- |
| `src/types/schedule.types.ts` | Browser DTOs, persistence projections, trusted viewer shape, and repository interface. |
| `src/models/Schedule.ts` | Existing `schedules` collection schema for requirements 31-33; model and collection registration names both equal `schedules`. |
| `src/models/ScheduleTemplate.ts` | Requirement 34 schema for the documented standard templates collection. |
| `src/repositories/schedule.repository.ts` | Projected reads for schedules, users, terms, courses, and published templates. |
| `src/services/schedule.service.ts` | Access rules, workflow visibility, credit validation, exact-set eligibility, template validation, DTO construction, and processed-only download authorization. |
| `src/services/scheduleRuntime.service.ts` | Server-only production composition of `ScheduleService` with `scheduleRepository`; keeps persistence imports out of the route and pure service tests. |
| `src/validators/schedule.validator.ts` | Strict Zod validation for the weekly endpoint query. |
| `src/utils/schedule.utils.ts` | Pure timetable sorting, days off, Cairo date, and exact course-set comparison. |
| `src/lib/scheduleSession.ts` | Narrow adapter from the shared authenticated actor to the schedule viewer. |
| `src/lib/weeklyScheduleHandler.ts` | Request-aware authentication, query validation, private headers, and status mapping. |
| `src/lib/schedulePdfHandler.ts` | Requirement 49 authentication, strict query validation, processed-schedule lookup, PDF response headers, and error mapping. |
| `src/app/api/schedules/weekly/route.ts` | Thin route dependency wiring. |
| `src/app/api/schedules/weekly/pdf/route.ts` | Thin Node-runtime wiring for the requirement 49 PDF endpoint. |
| `src/hooks/useStudentSchedule.ts` | No-store fetching, stale request cancellation, refresh, and focus refresh. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Shared page shell, loading/error states, and successful composition. |
| `src/components/student-schedule/studentScheduleView.tsx` | Read-only requirements 31-34 composition. |
| `src/components/student-schedule/scheduleDownloadAction.tsx` | Student-only no-store PDF request, download state, filename, and accessible error feedback. |
| `src/components/student-schedule/weeklySchedule.tsx` | Reusable accessible six-day table for current and destination schedules. |
| `src/components/student-schedule/scheduleSlotCard.tsx` | One lecture/tutorial/lab meeting card. |
| `src/components/student-schedule/registeredCoursesCard.tsx` | Requirement 32 course and credit summary. |
| `src/components/student-schedule/courseSlotDetails.tsx` | Requirement 33 selected-course lecture, tutorial, and lab details. |
| `src/components/student-schedule/eligibleSwapGroupsCard.tsx` | Requirement 34 group tabs, group metadata, empty state, and full timetable. |
| `src/app/advising/students/[studentId]/schedule/page.tsx` | Staff workspace that renders the actual schedule reader followed by read-only preferences. |
| `tests/scheduleSwapGroups.test.ts` | Focused exact-set and service eligibility tests. |
| `src/utils/schedulePdf.ts` | Token-colored, multipage PDF generation from the validated `WeeklySchedule` DTO. |
| `tests/studentScheduleReader.test.ts` | Access, workflow, timetable, credit, assigned-slot, processed-only download, PDF, and response-contract tests. |

## Exact requirement 34 shared-file changes

This section records every existing shared file changed for requirement 34 and why.

| Shared file | Exact change |
| --- | --- |
| `src/types/schedule.types.ts` | Added the minimal template persistence projection, `EligibleSwapGroup` DTO, optional normal-student `eligibleSwapGroups` response field, and `findPublishedTemplates(termId)` repository contract. Existing requirement 31/32 fields remain compatible. |
| `src/repositories/schedule.repository.ts` | Added a read-only published-template query for the selected term, projected/serialized every documented field needed by the service, and added a server-only guard. Existing schedule/user/term/course queries remain intact. |
| `src/services/scheduleRuntime.service.ts` | Added the server-only class/repository composition expected by the architecture so the weekly route no longer imports persistence directly. |
| `src/services/schedule.service.ts` | After existing authorization and requirement 32 catalogue validation, normal-student reads now load same-term templates, require a processed schedule/current group, enforce exact course-set equality, reject inconsistent or ambiguous records, enrich complete slots, and attach destinations. Staff and advising-student response shapes remain unchanged. |
| `src/utils/schedule.utils.ts` | Added `haveSameCourseCodeSet`, a pure Set-based comparator that ignores order and repeated meetings while rejecting extra/missing codes. |
| `src/lib/scheduleSession.ts` | Replaced the old deny-all placeholder with the shared requirement 1 authenticated actor lookup and a narrow schedule-viewer mapping; added a server-only guard and aligned the filename with the camelCase lib convention. |
| `src/lib/weeklyScheduleHandler.ts` | Passes the current `Request` into the session adapter so the shared cookie verifier can authenticate the call; uses the generic unexpected-error response and the camelCase lib convention. |
| `src/components/student-schedule/studentScheduleView.tsx` | Preserves requirement 33 course selection and slot details, and composes the new destination panel only for a normal-student response. The meeting legend now uses the shared neutral `StatusBadge`. |
| `src/components/student-schedule/weeklySchedule.tsx` | Generalized title, description, accessible region label, heading ID, and heading level so one component renders both the current timetable and every destination timetable without duplicated schedule markup. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Replaced local page/error/button markup with `PageShell`, `PageHeader`, `Alert`, and `SecondaryButton` so the existing screen satisfies the current design audit rules. Data flow is unchanged. |
| `src/components/student-schedule/scheduleHeader.tsx` | Replaced hand-built status/notice styling with shared `PageHeader`, `StatusBadge`, and `Alert`; retained the same schedule facts. |
| `src/components/student-schedule/scheduleSlotCard.tsx` | Uses neutral surfaces and the shared badge primitive while keeping all course/type/time/room content. |
| `src/components/student-schedule/registeredCoursesCard.tsx` | Preserves requirement 33 selectable course rows while aligning the existing card with current radius, spacing, surface, and typography tokens. |
| `src/components/student-schedule/courseSlotDetails.tsx` | Preserves requirement 33 meeting details while replacing stale signature tints, sub-14px text, named spacing, and card radius with current tokens and `StatusBadge`. |
| `src/models/Schedule.ts` | Corrected the Mongoose registration name from `Schedule` to `schedules` and added the server-only guard; the collection, schema fields, and indexes are unchanged. |
| `src/components/navigation/topNav.tsx` | Added the missing student Schedule link so requirements 31-34 are reachable after Login. |
| `src/app/advising/students/[studentId]/schedule/page.tsx` | Replaced the placeholder-only draft area with the real staff schedule reader while retaining the requirement 58 preferences panel. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Accepts optional supplementary content so the advising workspace can compose preferences inside the same `PageShell` without nested page wrappers. |
| `src/models/User.ts` | Removed the duplicate explicit email index; `email: { unique: true }` remains the single unique-index declaration. This eliminates the live Mongoose warning and stays compatible with Login's user fields. |
| `docs/STUDENT-SCHEDULE.md` | Updated the full contract, flow, exact shared-file record, verification, and colleague handoff. |
| `AGENTS.md` | Adds a dated Recent context entry pointing future agents to this document. |

New requirement-specific files are `src/models/ScheduleTemplate.ts`, `src/components/student-schedule/eligibleSwapGroupsCard.tsx`, `tests/scheduleSwapGroups.test.ts`, and `tests/studentScheduleReader.test.ts`.

No changes were made to global CSS, design constants, package.json, or database documents. The weekly route changed only to follow the renamed camelCase lib imports, and the existing `Schedule` model changed only its server guard and registration name. No schedule/template mutation endpoint was added.

## Exact requirement 49 shared-file changes

This section records every existing shared file changed for requirement 49, following the same handoff discipline used by requirement 31.

| Shared file | Exact change |
| --- | --- |
| `src/types/schedule.types.ts` | Updated the file overview to include requirement 49. No DTO field or existing consumer contract changed. |
| `src/services/schedule.service.ts` | Added `getProcessedScheduleForDownload`. It accepts only authenticated Normal or Advising Students, delegates to the existing weekly reader so ownership/current-account/term/catalogue rules are rechecked from MongoDB, and then requires `status === "processed"`. Existing requirements 31-34 behavior is unchanged. |
| `src/components/student-schedule/scheduleHeader.tsx` | Adds the requirement 49 download action only for a non-staff `processed` response. Review-ready schedules and every staff view retain the existing status display without a download control. |
| `tests/studentScheduleReader.test.ts` | Added focused tests for student-only processed access, rejection of review-ready and staff downloads, valid PDF metadata, attachment headers, private caching, binary content, and signed-out 401 behavior. Existing tests were preserved. |
| `docs/STUDENT-SCHEDULE.md` | Added the route, authorization, PDF contents, shared-file record, UI behavior, verification, and database handoff for requirement 49. |
| `AGENTS.md` | Added the dated requirement 49 context entry so future agents can find this implementation report and preserve its contracts. |

New requirement-specific files are `src/utils/schedulePdf.ts`, `src/lib/schedulePdfHandler.ts`, `src/app/api/schedules/weekly/pdf/route.ts`, and `src/components/student-schedule/scheduleDownloadAction.tsx`.

No MongoDB schema, model, repository query, seed record, global style, design constant, dependency, or existing weekly API response was changed for requirement 49. The feature reads the existing `users`, `terms`, `schedules`, and `courses` records through the same repository/service connection used by requirements 31-34. It does not add a mock fallback or write any database document.

## UI behavior and design consistency

The normal-student page shows the current timetable and registered-course summary first. The destination section then presents eligible group-number tabs. Selecting a tab replaces the destination panel with that group's complete timetable and calculated days off. An empty result explains that no other published standard group has the same full subject set.

For either student type, a processed schedule header includes a 44px shared secondary button labelled `Download schedule PDF`. The control shows a preparing state, downloads the protected response with a stable filename, releases the temporary browser object URL, and displays a shared error alert when the server refuses or cannot complete the download. It is absent for review-ready schedules and all staff views.

The current and candidate schedules use the same `WeeklySchedule` component, so slot ordering, day columns, time display, room display, empty days, horizontal scrolling, and accessible labels stay consistent. Destination headings use the correct nested heading level.

Student Schedule now passes the targeted UI design audit with zero findings. It uses shared design tokens and primitives, 14px-or-larger text, flat hairline cards, approved radii, and no hover-only behavior or hardcoded colors. The table remains keyboard-focusable and scrolls horizontally on narrow screens.

## Verification

### Requirement-by-requirement audit result

| Requirement | Result | Evidence and remaining limit |
| --- | --- | --- |
| 31 | Implemented and live-verified | Protected own/staff reader, workflow visibility, all six stored meetings with course names/types/times/rooms, weekly calendar, and days off. The advising workspace now renders this reader rather than a placeholder. |
| 32 | Implemented and live-verified | Three unique catalogue courses, 4 hours each, total 12; the service rejects missing catalogue data and stored/calculated mismatches. |
| 33 | Implemented and API-verified | Each registered course carries only its own persisted lecture/tutorial/lab snapshots; the selectable master-detail UI is covered by build, lint, type checking, and the UI audit. Browser click verification remains manual because browser automation is unavailable. |
| 34 | Code, API contract, empty state, and business rules implemented | Exact-set inclusion/exclusion and complete destination DTOs are covered by focused tests. Live data verifies the correct empty result. Positive live display remains data-blocked because Atlas has no second valid published group template/offering set for the preview term. |
| 49 | Implemented and API/automated-contract verified | Authenticated Normal and Advising Students can download only their own processed schedule as a real PDF. Review-ready schedules and staff are rejected. The running route returned the expected 401 before database access for a signed-out request. An authenticated live download remains blocked in this environment by the Atlas SRV timeout and unavailable browser automation. |

Completed for requirement 49:

- `npm test`: 70 tests passed, including three new requirement 49 tests.
- `npm run lint`: passed.
- Next.js route type generation: passed.
- `tsc --noEmit --incremental false`: passed.
- `npm run build`: passed and registered `/api/schedules/weekly/pdf` as a dynamic route.
- Targeted UI audit before and after implementation: 0 scan findings at the time. The 9 Oct 2026 full audit found and fixed further issues the scan could not see (section title sizes, empty states, header actions).
- Backend audit before and after implementation: completed. The repository-wide pre-existing findings remain; the two added scanner findings are false positives on the thin PDF route because authentication and `try/catch` error mapping live in `schedulePdfHandler`, matching the existing route-handler factory pattern.
- Running development-server check: the PDF endpoint returned 401 with `{"error":"Sign in to download your schedule."}` before attempting a database read.
- Live database health check: the configured Atlas URI could not be reached because DNS returned `querySrv ETIMEOUT`; no database document was changed.

The focused requirement 49 tests prove:

1. A Normal Student can resolve their own processed schedule for download.
2. A review-ready Advising Student cannot download before processing.
3. Staff cannot use the student download service even when specifying a student ID.
4. The generated bytes are a valid PDF with the expected student/year metadata.
5. The endpoint returns a private, non-cacheable PDF attachment with a stable filename.
6. A signed-out request returns 401 before any schedule download.

Completed for requirement 34:

- `npm test`: 21 tests passed, including six persistent requirements 31-33 tests and three focused requirement 34 tests.
- `npm run lint`: passed.
- Next.js route type generation: passed.
- `tsc --noEmit --incremental false`: passed.
- `npm run build`: passed for all routes and pages.
- Targeted UI audit for Student Schedule: 0 scan findings (re-audited 9 Oct 2026).
- Backend audit: completed; it reports repository-wide pre-existing findings. The requirement 34 template model follows the documented model/collection convention, and its repository uses the existing shared connection path. The audit's schedule repository connection warning is a text-scan false positive because this repository calls `getDatabase()` rather than a function literally named `connectToDatabase()`.

The focused tests prove:

1. Exact course-set matching ignores order and repeated meetings.
2. Templates with one extra or missing course are excluded.
3. Only another published exact-match group is returned with catalogue names and its complete timetable.
4. Duplicate eligible group numbers are rejected as inconsistent data.

Live verification on merged `main` reached the configured Atlas database, protected pages, weekly API, and PDF endpoint. Student `00-00001` has an active normal-student account and a processed group 1 schedule with six meetings and three unique courses. The catalogue currently defines CSEN 701, CSEN 703, and CSEN 704 as 5, 4, and 4 credit hours. The audit repaired the schedule's stale derived `totalCreditHours` value from 12 to the canonical total of 13; no course, slot, user, term, or workflow field changed. Authenticated current-term and explicit-term reads now return 200 with three registered courses, 13 total hours, and `eligibleSwapGroups: []`. The protected student and Administrator staff pages return 200, signed-out page access redirects to `/login`, cross-student access returns 403, invalid input returns 400, and the processed PDF returns a valid private attachment.

The merged-main performance pass keeps the same service and response contracts while starting independent student/term reads together and, after schedule authorization, starting catalogue/template reads together. This removes avoidable sequential Atlas round trips without weakening visibility checks or introducing caching of private schedule data. Five warm authenticated reads against the configured Atlas database completed in 222–251 ms locally (225 ms median).

The preview term now contains a published group 2 template backed by six real, unassigned group 2 slots in the three published course offerings. Its unique course-code set exactly matches group 1. The authenticated weekly response returns group 2 with all six meetings and Tuesday/Thursday off, so requirement 34's positive destination path is verified against Atlas. No student assignment or assigned-capacity count changed. Templates must continue to use slot IDs that exist in their corresponding published offerings.

The development preview requires a valid session and its documented live records. Browser automation was unavailable in this Codex environment, so interactive viewport verification still needs a manual pass at desktop and 390px width before demo sign-off.

## Colleague handoff and remaining work

The template/course-offering owner must persist one complete published standard template per term/major/semester/group. Course codes must use the same canonical values as `courses` and `schedules.assignedSlots`. A partial template correctly fails exact matching and will not be offered. The current preview data includes valid published groups 1 and 2 for CS semester 7.

Login is merged into `main` and issues the shared signed `guc_session` cookie consumed by Student Schedule. Keep the shared `getAuthenticatedActor` handoff and do not add a second schedule-specific login mechanism.

Requirement 35 now consumes selected eligible group numbers through `ScheduleSwapService`. It re-evaluates eligibility, capacity integrity, identity, term, workflow status and conflicts on the server; the requirement 34 read result remains display data and never authorizes a future swap by itself.

Before the evaluation demo, recheck the representative users, terms, courses, processed schedules, and published schedule templates in the real database. Keep at least one eligible exact match, extra/missing-course exclusions, a no-match empty state, authentication expiry/logout, and mobile layout in the demo checklist. Do not replace real database reads with a production mock fallback.

## Integrity hardening and database cleanup — 9 Oct 2026

The weekly reader, PDF endpoint, and group-assignment endpoint now require the signed `guc_session` and explicitly reject development identity headers. Live verification confirmed a forged `x-demo-user-email` request returns 401 while signed Normal Student, Advising Student, and Administrator sessions still return 200.

Before returning a processed or review-ready schedule, the service now verifies every assigned slot against the corresponding published offering, including type, day, time, and room. A completed schedule must contain at least one assigned slot for every component type that the course offering defines. This prevents a stale `validationStatus` flag from exposing a partial Advising Student draft. Catalogue metadata is mandatory for staff views too, so corrupt records fail visibly rather than rendering `Course name unavailable`. Requirement 34 applies the same offering-snapshot and component-completeness checks to each destination template.

Group assignment now compares old and new slot identities even when the group number did not change. It releases removed slots, reserves newly added slots, leaves unchanged slots alone, and aborts the transaction if a previous assignment cannot be released or a new seat is unavailable. This closes the capacity-drift case caused by updating a template while retaining its group number.

The guarded Student Schedule seed keeps `users.studyGroup` unset and `schedules.studyGroup` null for Advising Students. The live transactional cleanup removed the invalid `HI`, `TEST`, `CSEN 999`, and `CSEN 666` test offering chains, preserved user accounts, reset the one Normal Student whose only processed schedule depended on invalid catalogue data, cleared numeric study groups from six Advising Student accounts and one Advising Student schedule, and reconciled one drifted slot counter from six to four actual assignments.

Run `npm run audit:db-integrity` for the read-only check. It now validates cross-collection schedule/template slot references, compares every stored `assignedCount` with actual schedule references, reports over-capacity slots, and checks student-type/group consistency. The post-repair audit reported zero dangling references, duplicate business keys, invalid capacity arithmetic, broken slot references, capacity mismatches, or study-group violations. `npm run repair:db-integrity` requires `DB_INTEGRITY_REPAIR_CONFIRM=repair-schedule-integrity`; it performs its cleanup and reconciliation in one MongoDB transaction.

12 Nov 2026 requirement 117: scheduleRequest repository publishes owner open-swap, both-participant completion and owning-student slot decisions within existing transactions. scheduleSlotAssignment publishes ready/processed/reopened with committed schedule-version keys, retaining dynamic server-only imports for test compatibility. Publication failure rolls back the domain change. Feed UI is unchanged. See NOTIFICATIONS.md for verification and prerequisite-aware manual tests.

12 Nov 2026 requirement 119: submission and withdrawal in ScheduleRequestRepository atomically notify the current active assigned Advisor. Service student-touch and repository Advisor revision serialize reassignment/membership changes; failed publication rolls back the request. Existing slot decision/student notifications unchanged. See NOTIFICATIONS.md for tests and manual steps.

## UI QA fixes - 15 November 2026

The user explicitly requested preserving metadata and supporting both persisted selectedCourses formats: course-code strings and objects with courseCode plus existing metadata such as inclusion: bachelorCompanion. src/utils/selectedCourses.ts extracts unique codes for catalogue reads, hours, eligibility and slot lifecycle checks. mergeSelectedCourses retains each remaining object's complete metadata when adding/removing/saving courses or assigning slots. The Mongoose path validates both entry types without a default, so absent selections remain distinguishable. Raw repository reads keep the stored representation; services extract codes rather than sorting objects. Catalogue rename/delete references include both representations. Do not flatten objects or migrate shared records.

Active Advisors and Coordinators can now read terms; term create/update remain Administrator-only. The schedule page supplies the Advisor capability so Coordinators retain draft controls/history without Advisor-only request submission. Logout POST uses the required Request signature accepted by installed Next.js. Node instrumentation uses an explicit runtime branch so Webpack excludes MongoDB from Edge compilation.

Verification: production browser reads with supplied accounts confirm the formerly failing shared draft (64-77001) returns HTTP 200 and displays three selected courses and 12/28/0/16 hour totals. No browser errors or overflow at 1280/900/390px. All 12 selected requirements passed exercised production UI flows against a disposable real MongoDB database, without response workarounds; add/save/reload/remove, approval/rejection/withdrawal, search/filter and duplication were exercised. A save retained a selected-course object's inclusion and extraMetadata exactly. Shared data remained read only. Final automated-check counts are recorded in AGENTS.md.

Final automated verification: 438 passed, 4 opt-in skips, zero failed; lint, TypeScript, Webpack production build and git diff --check passed. Focused UI scan: zero leads. Backend heuristic scan unchanged at 235 leads. Disposable mutation database removed and test servers stopped. No shared MongoDB writes or migration performed.


## Publication integration - 18 November 2026

Merged current main's advising-rules and graduation changes into the financial-reversal feature before publication. The Schedule schema retains bachelorProjectSeason and accepts both string and object selections through one validated mixed path. The advising-rules repository maps builder string entries to eligible-course views and retains object metadata, including request attribution, on rule writes. Both new and upstream navigation links are preserved. The isolated financial-reversal test now reads and writes a mixed schedule through AdvisingRulesRepository before reversal, checking that extra-hours ownership and unrelated metadata survive. Upstream fetch effects clear errors after successful asynchronous reads, and the graduation candidate query captures its search term for safe TypeScript narrowing.


## Timetable orientation and calendar card (23 Nov 2026)

`weeklySchedule.tsx` now puts the days (Saturday–Thursday, with "Day off") as rows down the left and the meeting start times as column headers across the top. Cells, slot cards, day-off shading and scrolling are unchanged. Because this is the one shared timetable, the change applies to the student, staff, swap-group and eligible-group views. The Calendar sync card was removed from `studentScheduleView.tsx` and now lives on `/profile` (see `docs/PROFILE.md`).


## Student page cleanup (27 Nov 2026, branch `template`)

At the user's request: the student `/student/schedule` header shows only term kicker, "My schedule" and name · ID. The workflow status badge and the study group / registered load / days off / version strip are staff-only (students see the four facts on `/profile` under Current schedule; requirement 4 shows status there). "Refresh schedule" is removed for everyone, and "Refresh requests" is removed from `scheduleSwapsPanel.tsx` and `slotChangeWorkspace.tsx`. For students the "Your week at a glance" heading and meeting-type legend are hidden (`WeeklySchedule` `title={null}` keeps a screen-reader heading), and a smaller "Download PDF" button (`DownloadIcon`, accessible name "Download schedule as PDF") sits above the timetable. Staff views keep the "Weekly timetable" heading and legend. Browser-verified as a normal student; PDF still 200.


## Reopen button and back link (27 Nov 2026)

At the user's request the staff schedule header no longer has its own "Reopen schedule" button and reason prompt (`studentScheduleScreen.tsx`). Requirement 82 is still met by the existing Reopen action in the course-slot panel (`courseSlotAssignmentForm.tsx`, shown on the same page once a course is selected). "Back to student" buttons became the shared `PageHeader` back link; the admin schedule page now has one too.

## Three-way group swap backend (7 Dec 2026)

### Student page and menu (7 Dec 2026 follow-up)

Requested tester reset (7 Dec 2026): added `scripts/reset-three-way-swap-testers.ts`, guarded by `THREE_WAY_RESET_CONFIRM=reset-testers`. Restored `99-97001`/`99-97002`/`99-97003` to Groups 1/2/3 and their original published-template timetables in Winter 2027/2028. Removed six tester-owned swap requests, two associated proposals (including the declined overlapping proposal) and 23 related notifications in the same transaction. The helper refuses unrelated counterpart requests/other terms, verifies that the original timetables use exactly the same seat multiset, preserves all other students' schedules/requests, and keeps optimistic schedule versions increasing. Readback confirmed original account/schedule groups and zero remaining tester requests/proposals. Published meeting definitions and seat counters were unchanged. No UI changes. Scoped ESLint passed.

Background-refresh interaction fix (7 Dec 2026): `SwapMatches` now distinguishes initial loading (`loading && !data`) from a background refresh. Confirm/Decline and pagination no longer disable just because the existing matches are refreshing, eliminating the periodic faded/unavailable blink. The ten-second polling and focus refresh remain; saving a response still disables actions, and closed deadlines still block responses. No shared hook or backend change. Verification: scoped ESLint passed; a browser-only pending-match fixture with 1.5-second delayed refresh responses completed three refreshes while a MutationObserver recorded zero disabled transitions on Confirm/Decline. The confirmation remained enabled, and no real swap data was mutated.

Tab order (7 Dec 2026): at the user's request, **Swap requests** is now the left/first tab and **Three-way matches** the right/second tab. Only the two existing JSX elements were reordered; the default selected tab, content, controls and styling remain unchanged. Scoped ESLint passed.

Destination comparison relocation (7 Dec 2026, latest user request): moved the entire Normal Student **Change your schedule** section from `studentScheduleView.tsx` into the **Swap requests** tab of `multiWaySwapWorkspace.tsx`. The Switch groups page now opens this tab by default. It reuses the same unchanged `EligibleSwapGroupsCard` and `WeeklySchedule`: clicking a group tab shows that group's complete timetable, cohort and days off exactly as on the former My Schedule section. Existing request/history controls remain below the preview through the unchanged `ScheduleSwapsPanel`. Three-way confirmations remain in the adjacent **Three-way matches** tab. My Schedule now shows the Normal Student's own timetable/course details/PDF only; Advising Student slot-change controls are preserved. This explicitly supersedes the earlier no-destination-timetable-on-Switch-groups scope.

Verification: authenticated read-only browser checks for all three testers switched both available group tabs and verified the corresponding timetable headings/course content, confirmed the swap/comparison section is absent from My Schedule while its own weekly timetable remains, and observed no browser errors. Screenshots visually reviewed at 1280/390px; no page overflow at 1280/900/390px. All 610 default tests pass (13 opt-in skips); scoped ESLint and diff checks pass. TypeScript still reports only the existing missing `@jest/globals` dependency. Updated the reusable live-browser verifier for the default tab, destination preview clicks and absence on My Schedule. No database mutations or test requests were submitted for this UI move.

My Schedule visibility fix (7 Dec 2026): reproduced HTTP 404 at `/api/schedules/weekly` for all three dedicated testers, while the same reader with their Winter 2027/2028 term returned HTTP 200 and eight valid meetings. The default page was selecting the calendar-current term, where those accounts have no schedule. `src/app/student/schedule/page.tsx` now resolves the signed actor and reads only Normal Students' own processed-schedule terms through the existing protected service. If exactly one term is assigned and no explicit query is supplied, that term is used. Explicit term links and multi-term calendar-current selection remain unchanged. `StudentScheduleScreen` optionally displays the shared academic-term dropdown; `ScheduleHeader` renders those controls alongside the existing PDF action. Advising/staff routes receive no new controls or selection behavior. Switch groups remains a request/confirmation page with no timetable added.

The reported root hydration diff contains only Sapling extension-injected `data-sapling-ai-detect-owner-grammar`/`sapling-installed` attributes. The app does not generate them; disable Sapling for localhost and reload to remove that extension warning. No root hydration suppression, SSR removal, extension-removal scripts or global layout changes were added. Clean-browser verification showed no hydration/runtime errors. Real login checks confirmed all three testers can open `/student/schedule` directly, see Groups 1/2/3, eight meetings and the term/PDF controls. Desktop/mobile visual inspection and 390px overflow checks passed; no database data changed during this read-only verification.

The user subsequently authorized a matching-theme UI. `/student/swaps` is now linked as **Switch groups** immediately below **Transcript** for Normal Students only, with a specific proxy guard and a live server-page session/role check. The page uses existing PageShell/PageHeader/SectionHeading, dropdowns, segmented controls, alerts, status badges, buttons and purple semantic tokens. No shared theme/style primitive was changed. The initial backend-only/API-only scope in the historical notes below is superseded by this addition.

Timetable clarification and naming (7 Dec 2026): the user requested different schedules with the same subjects for the three testers. Live readback confirmed this fixture already has three distinct day/time layouts with identical CSEN 701/702/703/704 course sets, so existing meeting definitions and student data were preserved. Group 1 (`99-97001`) meets Saturday/Sunday/Monday/Tuesday at 08:15–11:30; Group 2 (`99-97002`) meets those days at 12:00–15:30; Group 3 (`99-97003`) meets Sunday/Monday/Wednesday/Thursday at 08:15–11:30. Each has eight meetings. The menu/page/document title now read **Switch groups**, and the description makes full-timetable transfer explicit. The live verifier now asserts identical subject sets and three distinct course/day/time signatures before testing. Real browser/MongoDB rotation again confirmed exact destination timetable transfer, unchanged seat counts and original-subject preservation; cleanup restored Groups 1/2/3 with zero test requests/proposals/notifications. Forty-three focused swap/profile tests and scoped lint passed; desktop/mobile browser checks passed at 1280/900/390px.

The term selector calls protected `GET /api/student/swaps/multi-way/terms`: repository reads only the current student's processed schedules and matching terms; the service rechecks their active Normal Student role and derives inclusive Cairo deadline status; the HTTP adapter rejects query/identity selectors and sends private/no-store responses. The page defaults to the nearest open assigned term, otherwise the latest term, and supports notification `?term=` links. `Three-way matches` displays anonymous group rotations, own move, confirmation count/deadline, Confirm/Decline, waiting/completed/expired states, pagination and a completed schedule link. It refreshes on focus/events and polls every ten seconds while idle. The `Swap requests` tab reuses the existing `ScheduleSwapsPanel` and live schedule reader for destination selection, submission, withdrawal and request history. All decisions retain existing server validation and atomicity.

New proposal notifications link to `/student/swaps?term=<id>`; historical notifications are not migrated. `scripts/support/threeWaySwapBrowser.ts` optionally extends the guarded live/reset verifier via `THREE_WAY_BROWSER_BASE_URL` and an environment-supplied tester password. Browser checks use real login, verify the menu position and request tab, click the first/final Confirm buttons and inspect pending/confirmed/completed layouts at 1280/900/390px. Cleanup still restores all three tester schedules/groups and removes test requests/proposals/notifications. No browser test leaves a completed swap for the user to undo.

UI verification: all 610 default tests pass (13 opt-in skips), including own-term privacy/auth checks and the updated Normal Student navigation expectation. Scoped ESLint and Next.js route type generation pass; TypeScript reports only the existing missing `@jest/globals` dependency in `tests-jest/core.test.ts`, with no new-file errors. Real browser/MongoDB verification passed for the menu order, embedded request panel, first/final Confirm actions, completed state and all transaction invariants. Visually reviewed pending/confirmed/completed/request screenshots at desktop/mobile; no horizontal overflow at 1280/900/390px and no browser errors. Testers were reset to Groups 1/2/3 with zero generated requests/proposals/notifications and the unrelated original request preserved. Token/shared-primitive review found no new hardcoded colors or styling-system changes; Bash audit scripts remain unavailable on this Windows shell.

Live tester verification/reset (7 Dec 2026): added `scripts/verify-three-way-swap-live.ts`, requiring `THREE_WAY_LIVE_CONFIRM=test-and-reset`. Ran it against the dedicated `99-97001`/`99-97002`/`99-97003` accounts in Winter 2027/2028 through the real swap/matching services and MongoDB transactions. Passed automatic 1 → 2 → 3 → 1 proposal creation, all three proposal notifications, repeated-confirmation deduplication, no schedule changes until the third distinct confirmation, complete timetable rotation, completed original requests, completion notifications, unchanged offering seats and idempotent repeated completion.

The script's `finally` cleanup restored the original groups/timetables atomically, advanced schedule versions to preserve optimistic concurrency, and removed only this run's generated requests, proposals (including overlaps) and their notifications. Final readback confirmed Groups 1/2/3, zero dedicated-tester requests/proposals, zero generated notifications, unchanged capacity records and the unrelated student's existing request preserved. Accounts/passwords/academic data remain ready for manual testing. A temporary credential-free recovery snapshot was deleted after verified cleanup. Existing tester activity causes the helper to refuse rather than delete user-created history. UI confirmation controls remain outside this backend-only feature scope.

First/second tester setup (7 Dec 2026): added `scripts/seed-three-way-swap-pair.ts` and applied it at the user's request for Normal Students `99-97001` (Group 1) and `99-97002` (Group 2), alongside existing tester `99-97003` (Group 3). Both new accounts have active CS/MET profiles, semester 7, GPA/standing, academic-history fixture data, and processed Winter 2027/2028 schedules with the same four courses/eight meetings as the third tester. The helper defaults to dry-run and requires `--apply`, `THREE_WAY_PAIR_CONFIRM=add-first-second`, and the password supplied via `THREE_WAY_STUDENT_PASSWORD`; credentials are not recorded in repository context. It refuses account collisions, validates published templates and the third student's schedule, and creates both accounts/schedules with conditional seat reservations in one transaction. Existing users and schedules were compared unchanged; no meetings/templates/deadlines/UI were changed and no requests were submitted. Verification: live dry-run/application, both stored password checks, complete-schedule checks, and exact per-meeting occupancy/capacity readback passed. To test, select Winter 2027/2028 and submit desired groups 1 → 2, 2 → 3, 3 → 1 using these three dedicated testers. Confirmations remain API-only.

Third-student test setup (7 Dec 2026): user requested one new Normal Student for the existing two-student swap fixture. `scripts/seed-three-way-swap-student.ts` defaults to dry-run; applying requires `--apply`, `THREE_WAY_STUDENT_CONFIRM=add-third-student` and a valid `THREE_WAY_STUDENT_PASSWORD` supplied through the environment (never store it here). It refuses existing account/template/meeting collisions and validates both existing students first. Applied successfully for Winter 2027/2028: created student `99-97003`, one processed Group 3 schedule and one published Group 3 CS template (four matching courses, eight meetings). Added seven separate meetings to the published offerings, reused one existing Group 3 lecture, and reserved eight seats atomically. Existing student accounts/schedules, prior meeting definitions and term deadlines were preserved; only the term revision and required offering additions/seat counters changed. No swap requests were submitted. Dry-run, transactional application, stored bcrypt verification, complete-schedule eligibility checks and unchanged-existing-schedule assertions passed. The current Winter 2026/2027 deadline remains closed; select Winter 2027/2028 for this fixture.

User scope: add Sprint 3 Feature 2 without changing existing UI or teammates' feature behavior. No component, style, navigation, or existing database row was changed by implementation. Confirmation is exposed through APIs; there is no new on-screen confirmation control.

New slice: `multiWaySwap` constants/types/validator, `MultiWaySwapProposal`, `multiWaySwap.repository.ts`, `multiWaySwap.service.ts`, `multiWaySwap.utils.ts`, `multiWaySwapApi.ts`, and `/api/student/swaps/multi-way` routes. Existing integration is limited to an optional transaction hook in `ScheduleSwapService` and runtime composition using a dedicated repository subclass. The original schedule-request repository and slot-change service are unchanged. The hook runs after submit, withdrawal and direct completion in their existing transaction, so proposal writes/notifications roll back with the originating action.

- `GET /api/student/swaps/multi-way?term=<ObjectId>&page=1`: own anonymous proposals, including terminal history; term is optional, pages contain 20 items and `hasMore`. DTOs expose only proposal/term IDs, group arrows, own confirmation, confirmation count, status and dates. Other participants' identifiers are never returned.
- `POST /api/student/swaps/multi-way` with `{ "term": "<ObjectId>" }`: optional catch-up matching for open requests created before installation; normal submissions match automatically. Repeated matching does not create duplicate proposals or notifications.
- `POST /api/student/swaps/multi-way/<proposalId>/respond` with `{ "action": "confirm" }` or `{ "action": "decline" }`: owning active Normal Student only, signed cookie and same-origin mutation required. Confirmation retries are idempotent. A decline leaves the three requests open and suppresses re-offering that same directed request cycle; fresh request IDs permit a new offer.

Matching requires three distinct students/groups, one term, exact registered course sets, live processed schedules and a currently open inclusive Cairo swap deadline. Proposals capture each request/schedule ID and schedule version. Every response revalidates accounts, request state, group desire, subject equality, published complete meetings, capacities, deadline and snapshot versions. Stale proposals become expired; GET derives expiration without database writes.

The final distinct confirmation rotates all `assignedSlots` and `studyGroup`, increments all three schedule versions, synchronizes each user's group, completes all three original requests and publishes notifications in one MongoDB transaction. Subjects/credits and per-slot counts remain unchanged because every occupied meeting is transferred once. Term/offering/user revision writes and conditional proposal version/request/schedule updates protect concurrent decisions and direct swaps. Competing proposals are invalidated in the completion transaction. Three-way requests keep requester-specific `matchedGroup` history; they do not assign a fictitious two-way accepter. The standard original-request completion notices remain, alongside the proposal completion notice.

Persistence requires MongoDB replica-set/sharded transaction support. `multi_way_swap_proposals` has a unique directed `cycleKey` (canonicalized across rotations), participant/term/date lookup index and term/status index. Notifications use the existing publisher with durable per-proposal/status event keys, one per recipient. No cron, mock fallback or production seed is introduced.

Verification: 26 focused tests passed across `multiWaySwap.test.ts`, `scheduleSwapRequests.test.ts`, and `scheduleSwapGroups.test.ts`, covering matching/deduplication, anonymity/auth/input/origin checks, distinct confirmations, decline, Cairo deadline, stale requests/accounts/versions/subjects/publication, direct-swap/withdrawal and overlapping-cycle invalidation, proposal-publication failure and full rollback. Real MongoDB verification passed for automatic proposals, all three recipients, concurrent confirmations, injected third-schedule rollback (including request states/notifications), exactly-once rotation, user group synchronization and unchanged seat counts. The guarded `multiWaySwapPersistence.test.ts` creates and removes only its own uniquely named `acl_multi_swap_test_*` database; run with `MULTI_WAY_SWAP_TEST_CONFIRM=isolated-database` and `node --env-file=.env.local --import ./tests/support/serverOnly.mjs --import tsx --test tests/multiWaySwapPersistence.test.ts`. The disposable database was removed; no application database data was changed. Final static-check results are recorded in root Recent context.
