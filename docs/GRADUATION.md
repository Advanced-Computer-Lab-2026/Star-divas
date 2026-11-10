# Graduation plans and exit exams

Requirements 103–115, Mazen, implemented on `Advisors` (10 November 2026). This is an additive feature: existing scheduling, academic history, payment, directory, calendar and notification behavior remains in place.

## Pages and workflow

- Advisors: `/advisor/graduation-plans`, `/advisor/graduation-plans/new?studentId=64-12345`, `/advisor/exit-exams`. Student details link into that student's plans. Any active in-system Advisor may start a plan for an advising student; subsequent draft reads, updates, deletion and submission belong exclusively to its creating Advisor.
- Coordinators: `/coordinator/graduation-plans`, `/coordinator/exit-exams`. Staff plan details use `/advising/graduation-plans/[id]`.
- Advising students: `/student/graduation-plan` and `/student/graduation-plan/[id]` expose only their own accepted plans; `/student/exit-exams` shows their own pending/approved/rejected requests and Coordinator responses. Normal students and Administrators have no access to these APIs or pages.

Creating a plan saves a private draft, including an empty or unfinished allocation. A draft may retain offering, prerequisite and credit-limit issues while work is incomplete, but only remaining course codes and known terms in its planning window can be stored, with no duplicate course placements. The editor reports validation issues, unassigned courses and per-term hours; submission requires saving changes first. Delete uses a native confirmation dialog. Submitted and accepted plans cannot be edited or deleted.

The Coordinator can combine status, Advisor and inclusive Cairo submission-date filters with exact student-ID search or case-insensitive literal Advisor-name/GUC-email search. Lists are paginated in the database at 20 records. Advisors see only plans they created, including their own drafts; Coordinators see submitted/accepted plans. Rejection writes `status=privateDraft`, records the note and reviewer in `reviews`, and immediately removes the plan from Coordinator and student reads/counts. It is corrected and resubmitted under the same ID. Therefore there is no separate visible rejected-plan list: rejected work is private until resubmitted. Acceptance is revalidated and makes the immutable recorded roadmap visible to the owning student. Accepted history retains the approved allocation and hour totals even when the live academic record subsequently changes.

## Planning rules and data sources

Reads/writes use `MONGODB_URI` through the normal connection helper; no mock, demo identity or in-memory production fallback was introduced.

- The remaining set is the deduplicated union of `users.academicRecord.remaining`, `failed` and `unattended`. Removing a course from the current schedule does not remove its graduation requirement. Current registrations do not automatically count as passed prerequisites.
- The planning window starts at the nearest configured term whose advising deadline is not before today in Cairo and whose end has not passed. It contains that season and the next two seasons in academic-year order: Winter → Spring → Summer → next Winter. The first term is retained in `horizonStartTerm`. Missing intermediate terms are reported and never skipped; partial drafts can be saved with configured terms, but finalization requires all three. Dates must not overlap and all three must end within one year of the first term's start. A window whose first term has ended cannot be finalized; create a fresh draft.
- Each placement requires a matching catalogue offering season and an actual published `course_offerings` row for the exact term. Both summer rounds and legacy `Summer` catalogue seasons map to the single Summer planning term. Slots/capacity are not reserved by graduation planning.
- Prerequisites must be passed already or allocated to a strictly earlier term. Same-term prerequisites, failed/withdrawn/incomplete attempts, current registrations and an approved-but-not-yet-passed exit exam do not satisfy prerequisite completion.
- Standard hours use requirement 59: 34 in semesters 3–4 (also the ceiling fallback for earlier semesters), 30 in 5–6, 28 in 7, 24 from 8 onward. Semester progression is derived relative to the current/latest started configured term, advances in Winter/Spring and stays unchanged in Summer. Probation (`gpa >= 3.70` or recorded probation standing) applies `ceil(standard * .75)` and never allows an increase.
- Separately approved extra-hours rows must match student and term, have `coordinatorDecision=approved`, valid positive requested hours, and not be refunded/cancelled. The limit uses the largest single approval, never stacks approvals, never exceeds 34, and an over-standard allocation must include the courses covered by the applicable approval. Planning does not approve, pay for or settle extra hours. All term totals are recomputed from catalogue credit hours; the client cannot supply trusted totals or limits.
- Submission and acceptance both re-read academic requirements, offerings, credits and exit approvals inside a transaction. Version and state predicates prevent lost edits, submitting a stale revision, double decisions and deleting submitted work.

## Exit-exam assessment

An Advisor identifies the one remaining failed course and gives a nonempty explanation of why it cannot be repeated in the three-season window. The UI shows its published placements. Exactly one remaining failed course and a valid catalogue entry are checked on the server. The Advisor's explanation is an attestation for Coordinator assessment: a published offering alone does not prove a valid placement exists within the student's entire graduation workload, so the system does not reject an explanation merely because an offering exists. The Coordinator must assess it and record a nonempty response. Approval rechecks the student's single-failed-course eligibility. A pending/approved request for the same student/course/window blocks duplicate submission; a rejection permits a revised request with its previous decision retained.

Only an approved request for the same student, exact failed course and same starting term can replace that course at finalization. The course cannot simultaneously appear in a term. Pending/rejected requests give no exemption. Other remaining courses must all be assigned normally, and any other prerequisite or credit problem still blocks finalization. The approval does not mark the course passed or modify academic history.

## Code and API contracts

`src/components/graduation/` → `src/app/api/{graduation-plans,exit-exam-requests}/` → `src/lib/graduationApi.ts` → schemas in `src/validators/graduation.validator.ts` → `GraduationService` → `MongoGraduationRepository` → the two new models. `graduationRuntime.service.ts` wires the real repository; injectable service/HTTP adapters support focused tests. Pure academic rules live in `src/utils/graduation.utils.ts`; DTOs in `src/types/graduation.types.ts`.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/graduation-plans` | Role-scoped list; `page`, `status`, `studentId`, `advisorId`, `search`, `fromDate`, `toDate` |
| `POST /api/graduation-plans` | Advisor creates private draft: `{ studentId, terms: [{term, courses}], exitExamRequestId }` |
| `GET /api/graduation-plans/context?studentId=...` | Advisor reads live planning context and term/credit/offering options |
| `GET /api/graduation-plans/[id]` | Authorized detail, with live validation for draft/submitted work |
| `PATCH /api/graduation-plans/[id]` | Creator updates draft: `{ version, terms, exitExamRequestId }` |
| `DELETE /api/graduation-plans/[id]` | Creator deletes draft: `{ version }` |
| `POST /api/graduation-plans/[id]/submit` | Creator finalizes saved draft: `{ version }` |
| `POST /api/graduation-plans/[id]/decision` | Coordinator: `{ version, decision: 'accepted'|'rejected', note }` |
| `GET /api/exit-exam-requests` | Own Advisor/student history or Coordinator queue; same list filters with request statuses |
| `POST /api/exit-exam-requests` | Advisor: `{ studentId, courseCode, reason }` |
| `POST /api/exit-exam-requests/[id]/decision` | Coordinator: `{ version, decision: 'approved'|'rejected', note }` |

Signed session only. Every service action rechecks the active database account and Advisor membership. Mutations require the existing Host-aware same-origin check. Strict Zod schemas reject unknown fields, invalid IDs, repeated query parameters, invalid/ordered dates and missing response notes. Success uses `{ success: true, data }`; errors use `{ error, issues? }`, schema failures also include `details`. Responses use `private, no-store` and `Vary: Cookie`. MongoDB must support transactions (replica set or Atlas).

## Shared-file handoff

Only additive graduation links in `src/utils/navigation.utils.ts`, two advising-student page guards in `src/constants/auth.ts`, and one plans link in `src/components/advisors/advisingStudentDetails.tsx`. `src/components/navigation/topNav.tsx` reuses its existing menu sheet at all widths for Advisors and Advising Students, as it already does for Coordinators, because the expanded links do not fit a desktop row. No role permissions on existing APIs or existing data models were changed.

Existing course-rename/delete support already covers `graduation_plans.terms.courses` and `exit_exam_requests.courseCode/courseId`; those paths are preserved. Requirements 117/119/120 notification production remains with its owner: plan/exit IDs, versions, submission timestamps, reviewer IDs and retained review decisions provide stable event keys. This feature does not send mail or alter wallet/schedule records.

## Verification

Focused rules/HTTP tests: `node node_modules/tsx/dist/cli.mjs --test tests/graduation.test.ts`.

Opt-in persistence and browser tests create a random `acl_grad_test_<24 hex>` database on the configured server, prove it is empty, seed only synthetic fixture accounts/courses/terms, and drop only that verified test database in cleanup. The original database name is replaced before connecting. The production test server disables reminders, SMTP and Advisor demo mode. To run in PowerShell after `npm run build`:

```powershell
$env:GRADUATION_TEST_CONFIRM = 'isolated-database'
$env:GRADUATION_BROWSER = '1'
node --env-file=.env.local --import ./tests/support/serverOnly.mjs --import tsx --test tests/graduationPersistence.test.ts
```

Screenshots and axe/responsive results are written to ignored `.cache/graduation-qa/`.

Verified on 10 November 2026:

- Full default suite: **442 passed, 5 skipped, 0 failed**, including 22 new graduation domain/HTTP tests. The fifth skip is this feature's opt-in persistence harness; the four pre-existing skips remain unchanged.
- Opt-in MongoDB/production-browser run: **8 passed, 0 failed** (parent harness plus six persistence subtests and one browser workflow). Covers actual database-backed privacy/counts, creation/update/deletion, stale-write races, competing Coordinator decisions, term/course-specific approved exit substitution, Cairo date/search/Advisor/status queries and 20-row pagination. Uses actual password verification and signed sessions for seven fixture accounts (two Advisors, Coordinator, two Advising Students, Normal Student, Administrator).
- Production browser flow: empty private draft blocked from submission, course allocation/saving/submission, locked mutation APIs, Coordinator rejection returning to privacy, resubmission/acceptance/student access, exit rejection and visible response, subsequent approval and plan substitution, native deletion dialog Escape/deletion, and wrong-role/other-owner denials. Existing directory/history routes were also checked.
- 14 page states × 3 widths (1280, 900, 390) = **42 axe/responsive checks**, with zero detected WCAG A/AA violations and zero page overflow. Desktop and mobile screenshots were visually inspected. Accepted plans explicitly name the course covered by an approved exit exam; its decision link uses the shared secondary-button style so it is distinguishable without relying on color.
- Full ESLint, generated route types/TypeScript, production build and `git diff --check` pass. Focused graduation UI audit reports **0 findings**. Backend scan: 219 baseline leads, 242 after addition; the 23 additions are reviewed heuristic matches for the existing adapter pattern (authentication/validation/error mapping delegated to `graduationHandlers`/`graduationApi`, Zod used only for error mapping outside validators); database/secret modules carry `server-only`. No queries were placed in routes, pages or services.
- All generated test databases, including the empty database left by the first guard assertion, were verified and removed. No source-database records were read for fixtures or changed. The first browser attempt exposed an ambiguous test locator during a shared dropdown's closing animation; the corrected locator targets its labelled listbox and waits for it to close. The successful run uses that corrected test.

Dependencies already declared in `package.json` (including Playwright/axe) were installed locally for verification; no manifest or lockfile changed. On this Windows host use `npm.cmd` if PowerShell blocks `npm.ps1`.
