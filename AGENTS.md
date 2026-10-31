# University Schedule Management System

`AGENTS.md` is the root context file. Read this first. It points at the other context files; open one of those only when the task needs that slice of context.

Agent context for CSEN 704 / DMET 706 (GUC, Winter 2026). Course rules below were taken from the course information sheet. That PDF is not in the repo.

## Context map

| File | Use it for |
| --- | --- |
| `AGENTS.md` | Course rules, stack, sprints, git constraints, and where every other context file lives |
| `docs/TODO.md` | This team's member split: who owns which requirements and how many marks |
| `docs/REQUIREMENTS.md` | All functional and non-functional requirements, the MET and DMET curriculum, and the evaluation database seed list |
| `docs/DATABASE.md` | MongoDB collections. So far: `courses`, `users`, `terms`, `course_offerings`, `schedule_templates`, `schedules`, `schedule_swap_requests`, `slot_change_requests`, `mandatory_course_removal_requests`, `extra_hours_requests`, `financial_records`, `graduation_plans`, `exit_exam_requests`, `notifications`, `schedule_activity` |
| `README.md` | How to run the project. Graded in Sprint 2; keep it in the required template |
| `docs/ARCHITECTURE.md` | Application architecture, installed stack, layer boundaries, folder placement, and verification |
| `docs/DESIGN.md` | UI design system: color, type, and the exact spacing used on the schedule screen. Use `src/constants/design.ts` and `src/app/globals.css` rather than hardcoding colors |
| `docs/STUDENT-SCHEDULE.md` | Student Schedule implementation, API/data contracts, verification, shared-file changes, and colleague handoff for requirements 31 onward |
| `docs/PROFILE.md` | Own profile and assigned advisor (requirements 4 and 15), API/privacy contracts, shared navigation/session changes, setup and verification |
| `docs/NOTIFICATIONS.md` | Own notification feed and mark-read (requirement 5), persistence, publisher integration, and verification |
| `docs/WALLET.md` | Advising-student wallet reader (requirement 89), financial-record interpretation, payment-writer handoff, and verification |
| `docs/PROFILE-VERIFICATION.md` | Combined Profile/Notifications/Wallet final test results, guarded local persistence command, money fix, inherited test failures and teammate handoffs |
| `.cursor/skills/ui-design-audit/` | UI consistency audit: `SKILL.md` workflow, `reference.md` rules and shared primitives, `scripts/audit.sh` drift scan. Use it before and after UI work |
| `.cursor/skills/requirement-qa-swarm/` | End-to-end QA of `docs/TODO.md` requirements: one Haiku 5.5 tester per member in parallel, each with its own `next start` server and Playwright browser, across all roles. `SKILL.md` workflow, `reference.md` brief/prompt/report templates, `scripts/setup-qa-tools.sh` |
| `.cursor/skills/backend-design-audit/` | Backend consistency audit against `docs/ARCHITECTURE.md` and `docs/DATABASE.md`: `SKILL.md` workflow, `reference.md` layer rules, API contract conventions and feature slice map, `scripts/audit.sh` drift scan. Use it before and after backend work |

Before implementing significant application functionality, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the existing project specification Markdown files. Follow the documented layer boundaries when deciding where new code belongs.

When writing UI components or styles, agents must use `src/constants/design.ts` (or `@/constants`) and the Tailwind CSS tokens from `src/app/globals.css` instead of hardcoding hex colors or styling values.

## After you change the repo

User instruction (11 Oct 2026): Record every repository change and its verification in this root `AGENTS.md` under Recent context, in addition to updating the relevant area context file. Do not record credentials or secret environment values.

When an agent changes the repository, it updates context in the same change, before it stops:

1. If the change is about one specific area (a feature, a member's requirements, setup), update that area's context file from the map above.
2. If no specific file fits, add a short note to `AGENTS.md` under Recent context: what changed, which files, and anything the next agent must not undo.
3. If a new context file is created, add a row to the context map in this file so later agents can find it.

Do not leave the code ahead of the context. A later agent should be able to read `AGENTS.md`, follow one link, and know the current state.

## What we are building

A centralized web app for GUC advising. Students, advisors, coordinators, and administrators set student schedules and replace the paper work advisors and coordinators usually do.

Each sprint must ship a fully working front end, back end, and database with every requirement assigned to that sprint.

## Stack

- Frontend: Next.js 16.3.8 (App Router), React / React DOM 19.2.8, TypeScript ^5 (installed 5.9.3), Tailwind CSS / @tailwindcss/postcss ^4 (installed 4.3.3).
- Backend: Next.js Route Handlers on Node.js; MongoDB with Mongoose ^9.10.3 (installed 9.10.3).
- Validation: Zod ^4.6.5 (installed 4.6.5).
- Tooling: npm with package-lock.json; ESLint ^9 (installed 9.39.5), eslint-config-next 16.3.8; React Compiler enabled with babel-plugin-react-compiler 1.0.0.
- Versions checked against package.json and installed packages on 1 Oct 2026. Node.js and npm are not pinned; the MongoDB server version is unspecified.
- Before writing Next.js code, read the docs shipped with this install at `node_modules/next/dist/docs/`. They match Next.js 16.3.8.

## Sprints

| Sprint | Length | Deadline | What is due |
| --- | --- | --- | --- |
| 1 | 2 weeks | 10/10/2026 11:59pm | Sprint 1 requirements, working on `main` |
| 2 | 4 weeks | 21/11/2026 11:59pm | Remaining requirements, UI/UX grade, `README.md` |
| 3 | 1 week | 10/12/2026 11:59pm | Five extra features only. Presentation files are not uploaded on this deadline |

Rules that change scope:

- Working ahead is allowed. Later-sprint requirements do not earn extra points if finished early.
- At most five Sprint 1 requirements may be pushed to Sprint 2.
- Unfinished Sprint 1 work still has to be done in Sprint 2. Later requirements depend on it.
- Functional requirements are all or nothing. Full credit only if front end, back end, and database all reflect the change. No partial credit. Not implemented means zero.
- UI/UX is graded in Sprint 2 only, by the assigned product manager, and is subjective. Book Feedback Week with that product manager.

## Evaluation constraints

- Evaluated the week after the deadline, on one laptop, from one branch. Prefer `main`. Do not stitch the demo from several branches.
- The team pulls the repo at the start of the evaluation. GitHub timestamps are the submission record.
- No code or database edits during the evaluation.
- Every team member must attend. A no-show sprint is a zero unless Dr. Mervat accepts proof of an emergency.
- The Scrum Master books the appointment when the product manager opens slots.

Complaint emails (Scrum Master to the product manager, before the deadline or the whole team shares one grade):

| Sprint | Complaints deadline |
| --- | --- |
| 1 | 6/10/2026 11:59pm |
| 2 | 16/11/2026 11:59pm |
| 3 | 04/12/2026 11:59pm |

## Before submission (open items)

Not implemented yet. Do these before a sprint deadline so the evaluation demo runs on real data:

- **Read the database from `.env.local`.** Every feature must read and write the real MongoDB through `MONGODB_URI` in the root `.env.local` (loaded by Next.js, git-ignored), not mock data, in-memory demo repositories, or demo identity headers. Today, features fall back to mock or demo data when the database is missing or empty:
  - Academic History, Transcript and Preferences read only live data (the mock file, dev fallbacks and the `x-demo-user-email` header login were removed on 10 Oct 2026; every API authenticates from the signed session cookie only).
  - Advisors runs in-memory with `ADVISOR_DEMO_MODE=1`.
  - Course Offerings reads only live data now. Its mock fallback and unused `src/data/mockCourseOfferings.ts` file were removed on 9 Oct 2026.

  `/coordinator/students` cannot load without a session.
- **Seed the evaluation database from the same file.** `scripts/seed-academic-history.mjs` does not load `.env.local` itself; run it with `node --env-file=.env.local …` or make the script load it.
- **Check before the demo** that each requirement works end to end with the real URI. Requirements are all or nothing across front end, back end, and database.

## Git rules agents must follow

- Feature branches, not person branches. Frequent commits. Merge a few days before the deadline.
- Use merge pull requests. Do not rebase. Do not force-push. Do not run `git switch -C` (capital C replaces an existing branch).
- Flow: sync `main` → branch → work → commit → push → PR → review → merge → pull `main`.
- A working version must stay on `main`.
- Each member needs at least three meaningful commits per sprint. One-line, punctuation-only, or copy-paste commits do not count. Product managers can test a member individually if commits look empty.
- Weekly reports go on a `REPORTS` branch, using the CMS scrum meeting template. Commit hashes in the reports are checked against GitHub.

Report dates from the course sheet (report 2 is printed as 8 September 2026, which is before report 1; keep the sheet date until the team confirms it):

| Report | Sprint | Date |
| --- | --- | --- |
| 1 | 1 | Thursday 1 October 2026 |
| 2 | 1 | Thursday 8 September 2026 |
| 3 | 2 | Thursday 5 November 2026 |
| 4 | 2 | Thursday 11 November 2026 |
| 5 | 2 | Thursday 19 November 2026 |
| 6 | 3 | Thursday 3 December 2026 |
| 7 | 3 | Thursday 10 December 2026 |

## README.md (Sprint 2, 10 marks)

Short or incomplete files score zero. Required sections and marks: format is Markdown not txt/PDF (0.25), title (0.5), motivation (0.5), build status including known issues (1), code style / naming (0.5), screenshots or a video, at least 5 screenshots (1.5), tech used (0.5), feature list without the Sprint 3 extras (1), at least 5 code snippets (1), installation (0.5), at least 5 API routes (1), at least 5 tests via Postman or Jest (1), how to contribute (0.25), credits including videos used (0.25), license (0.25).

## Sprint 3 extra features (presentation, 5%)

Implement five new features and demo them. Any three members can be picked on the spot to present, so everyone must be able to explain the features and the app.

Presentation grading is subjective. Per the sheet: feature value 5, business value 10, creativity 5, demo and storytelling 10, slides 5, attire 5, delivery and handoff 5, time (5 min setup, 10 min present, 5 min questions) 5. Feature functionality is 10 marks (2 each) and counts inside the 70% project grade, not the 5%.

## Also required

AI chatlogs are a completion check inside the 70%. Submit them for credit. They are not graded for correctness.

Bonuses, both subjective and decided by the product manager: 2% for the Scrum Master, 3% for an exceptional project for the whole team.

## Academic History implementation report (6 Oct 2026)

Requirements 54–58 and 61 are implemented as a full vertical slice:

- **Requirement 54 — Academic history:** `/student/academic-history` and `/advising/students/[studentId]/academic-history` show the assigned Advisor, major, GPA, completed hours, current semester, completed courses with grades, current courses, and remaining courses enriched with catalogue credit hours, prerequisites, and offering seasons. Current, completed, and remaining courses use section tabs and server-side pagination with ten records per page, so large histories do not create unbounded pages. Student access is self-only; Advisors and Coordinators can read advising students.
- **Requirements 55–56 — Transcript and PDF:** Transcript UI lives on dedicated `/student/transcript` and `/advising/students/[studentId]/transcript` pages. Academic-year selection groups results into Winter, Spring, Summer, first makeup, and second makeup. `GET /api/students/[studentId]/transcript` returns the selected or latest attended year, while the protected Node route at `/transcript/pdf` generates a real downloadable PDF with `pdf-lib` from the same transcript DTO.
- **Requirement 57 — Scheduling preferences:** `/student/preferences` supports preferred/avoided days, preferred/avoided time ranges, preferred groups, desired days off, optional notes, adding/removing entries, and keyboard-accessible priority ordering. Zod and the Mongoose model enforce valid values and unique continuous priorities. Only the owning Advising Student can write, and writes at or after `terms.advisingDeadline` are rejected.
- **Requirement 58 — Staff preference view:** Advisors and Coordinators receive a read-only, priority-ordered view with the note, last update, and empty state. The panel appears on advising details and `/advising/students/[studentId]/schedule`, ready to remain beside the full draft editor when later schedule-building requirements land. Preferences are scoped to their academic term and never override academic rules.
- **Requirement 61 — Mandatory candidates:** Staff views union failed and unattended courses, preserve both reasons when applicable, enrich the catalogue data, and exclude only approved mandatory-course removals for the applicable advising term.

Implementation structure:

- Added shared Mongoose models for `users`, `courses`, `terms`, and `mandatory_course_removal_requests`; the User model retains shared profile, advisor-history, workflow, wallet, academic-record, and term-scoped preference fields.
- Added repositories, Zod schemas, typed DTOs, pure academic-history utilities, `AcademicHistoryService`, and four protected student API surfaces for history, transcripts, PDF downloads, and preferences.
- Added a signed HMAC session-token verifier for the Login feature to use when issuing the `guc_session` cookie. Development demo identity headers and mock fallbacks are disabled in production. `/api/auth/logout` clears the cookie securely.
- Made `TopNav` role/path-aware for Admin, Student, and Advising pages, with a full-screen mobile sheet and no dead Academic History links.
- Added guarded, idempotent-style seed support in `scripts/seed-academic-history.mjs` for ten advising students, staff, open/past terms, multi-year and makeup transcripts, preferences, failed/unattended records, and an approved removal. It requires the canonical course rows to be imported first and never overwrites catalogue records. Running it requires both `MONGODB_URI` and `ACADEMIC_SEED_CONFIRM=academic-history`.
- Updated `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `.env.example`, package scripts, and dependencies. `plan.md` was deliberately not retained in the repository.
- All Academic History UI follows `docs/DESIGN.md`: shared CSS/design tokens, Haas/system typography, 40px section rhythm, 1280px maximum width, flat hairline cards, minimum touch targets, responsive layouts, active states without hover-only behavior, and role-appropriate navigation.

Verification completed:

- `npm test`: 12 focused tests covering transcript grouping, server-side course pagination, mandatory-course deduplication and removal scoping, all preference kinds, ranking validation, PDF generation/metadata, student ownership, deadlines, unknown terms, and cross-term preference isolation.
- `npm run lint`: passed.
- Next.js route type generation and `tsc --noEmit --incremental false`: passed.
- `npm run build`: passed, including every new dynamic page and Route Handler.
- `npm audit --omit=dev`: zero runtime vulnerabilities.
- Browser smoke tests passed for student history, student preferences, staff history/mandatory candidates, and the staff schedule preference workspace.

External integration note: the Login requirement still owns credential verification and issuing the signed session cookie, while later draft-schedule requirements own the full course/slot editor. Academic History provides the secure session integration seam and reusable staff preference panel for those features.

## Recent context

- 31 Oct 2026: Implemented Requirement 82 ("Advisor / Coordinator: reopen a processed advising schedule and provide a reason") across backend, frontend, and database (assigned to Ahmed Salah, area 8. Offerings and templates):
  - Backend:
    - Added DTO types `ReopenScheduleInput` and `ReopenScheduleResult` in [src/types/scheduleSlot.types.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/types/scheduleSlot.types.ts).
    - Added Zod validation schema `reopenScheduleSchema` in [src/validators/scheduleSlot.validator.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/validators/scheduleSlot.validator.ts) validating student ID, term ID, and non-empty `reason`.
    - Added `commitReopenSchedule` method to `ScheduleSlotAssignmentRepository` in [src/repositories/scheduleSlotAssignment.repository.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/repositories/scheduleSlotAssignment.repository.ts) executing an atomic transaction that sets `Schedule.status` to `"reopened"`, records `reopenReason`, resets `validationStatus` to `{ isValid: false, issues: [] }`, increments `version`, updates `User.workflowStatus` to `"reopened"`, and records an audit log in `schedule_activity`.
    - Added `reopenSchedule` to `ScheduleSlotAssignmentService` in [src/services/scheduleSlotAssignment.service.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/services/scheduleSlotAssignment.service.ts) enforcing staff authorization, target advising student status, term advising deadline check, mandatory trimmed non-empty reason, and validating that the schedule is currently in `"processed"` status.
    - Added Route Handlers: `POST /api/schedules/advising/reopen` and `POST /api/schedules/reopen`.
  - Frontend:
    - Upgraded [src/components/student-schedule/studentScheduleScreen.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/student-schedule/studentScheduleScreen.tsx) with a "Reopen schedule" action and accessible inline prompt card to collect the mandatory reopening reason with Cancel and Confirm buttons.
    - Upgraded [src/components/course-offerings/courseSlotAssignmentForm.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/courseSlotAssignmentForm.tsx) with an inline Schedule Readiness "Reopen schedule" action and reason prompt.
    - Synchronized instant schedule status refreshes via `schedule-updated` event dispatch and alert feedback.
    - When a schedule is reopened, student access to `/student/schedule` is strictly hidden via `ScheduleUnavailableError` until the schedule is completed and re-marked ready for review.
  - Verification:
    - 9 new tests added (5 unit tests, 4 API tests) in [tests/scheduleSlotAssignment.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignment.test.ts) and [tests/scheduleSlotAssignmentApi.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignmentApi.test.ts).
    - Full test suite: 340 tests passing (`npm test`).
    - Linter: `npm run lint` clean (0 errors, 0 warnings).
    - Production build: `npm run build` passed with 0 TypeScript/routing errors (38/38 pages generated).
    - Browser E2E: [scripts/verify-req82-browser.mjs](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/scripts/verify-req82-browser.mjs) passed across all test phases (advisor assigns and processes schedule -> student sees processed schedule -> advisor reopens schedule with reason -> DB verification confirms `reopened`, reason recorded, and validation status reset -> student visits schedule and confirms it is strictly hidden -> student direct API call returns 403 Forbidden).

- 31 Oct 2026: Implemented Requirement 81 ("Advisor / Coordinator: process a valid advising schedule") across backend, frontend, and database (assigned to Ahmed Salah, area 8. Offerings and templates):
  - Backend:
    - Added DTO types `ProcessScheduleInput` and `ProcessScheduleResult` in [src/types/scheduleSlot.types.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/types/scheduleSlot.types.ts).
    - Added Zod validation schema `processScheduleSchema` in [src/validators/scheduleSlot.validator.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/validators/scheduleSlot.validator.ts) validating student ID and term ID.
    - Added `findBlockingRequests` and `commitProcessSchedule` methods to `ScheduleSlotAssignmentRepository` in [src/repositories/scheduleSlotAssignment.repository.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/repositories/scheduleSlotAssignment.repository.ts) executing an atomic transaction that marks `Schedule.status` as `"processed"`, sets `validationStatus` to `{ isValid: true, issues: [] }`, increments `version`, recalculates canonical `totalCreditHours`, and updates `User.workflowStatus` to `"processed"`.
    - Added `processSchedule` to `ScheduleSlotAssignmentService` in [src/services/scheduleSlotAssignment.service.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/services/scheduleSlotAssignment.service.ts) enforcing staff authorization, target advising student status, term advising deadline check, non-empty schedule slots, component completeness (every published lecture/tutorial/lab slot type must be assigned), absence of duplicate component slots, timetable clash detection, and blocking if any slot-change request is pending or if extra-hours approvals/payment choices remain unresolved.
    - Added Route Handlers: `POST /api/schedules/advising/process` and `POST /api/schedules/process`.
  - Frontend:
    - Upgraded [src/components/student-schedule/studentScheduleScreen.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/student-schedule/studentScheduleScreen.tsx) with a "Process schedule" action in the schedule header for staff viewing advising students with schedules in `readyForStudentReview` status.
    - Upgraded [src/components/course-offerings/courseSlotAssignmentForm.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/courseSlotAssignmentForm.tsx) with an inline Schedule Readiness panel showing the "Process schedule" action when the schedule is in `readyForStudentReview`.
    - Enabled official schedule PDF download for advising students once their schedule reaches `processed` status via existing `ScheduleDownloadAction`.
  - Verification:
    - 9 new tests added (5 unit tests, 4 API tests) in [tests/scheduleSlotAssignment.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignment.test.ts) and [tests/scheduleSlotAssignmentApi.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignmentApi.test.ts).
    - Full test suite: 331 tests passing (`npm test`).
    - Linter: `npm run lint` clean (0 errors, 0 warnings).
    - Production build: `npm run build` passed with 0 TypeScript/routing errors (36/36 pages generated).
    - Browser E2E: [scripts/verify-req81-browser.mjs](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/scripts/verify-req81-browser.mjs) passed across all 5 test suites (blocking on pending slot-change requests, successful processing by advisor, database verification confirms `processed` on both `schedules` and `users`, advising student logs in and can view their timetable with "Processed" badge and download PDF button, and 403 Forbidden is enforced for direct student API calls).

- 31 Oct 2026: Implemented Requirement 80 ("Advisor / Coordinator: mark a completed and valid advising schedule as Ready for Student Review") across backend, frontend, and database (assigned to Ahmed Salah, area 8. Offerings and templates):
  - Backend:
    - Added DTO types `MarkReadyForReviewInput` and `MarkReadyForReviewResult` in [src/types/scheduleSlot.types.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/types/scheduleSlot.types.ts).
    - Added Zod validation schema `markReadyForReviewSchema` in [src/validators/scheduleSlot.validator.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/validators/scheduleSlot.validator.ts) validating student ID and term ID.
    - Added `commitMarkReadyForReview` method to `ScheduleSlotAssignmentRepository` in [src/repositories/scheduleSlotAssignment.repository.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/repositories/scheduleSlotAssignment.repository.ts) executing an atomic transaction that marks `Schedule.status` as `"readyForStudentReview"`, updates `validationStatus` to `{ isValid: true, issues: [] }`, increments `version`, recalculates canonical `totalCreditHours`, and updates `User.workflowStatus` to `"readyForStudentReview"`.
    - Added `markReadyForReview` to `ScheduleSlotAssignmentService` in [src/services/scheduleSlotAssignment.service.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/services/scheduleSlotAssignment.service.ts) enforcing staff authorization, target advising student status, term advising deadline check, non-empty schedule slots, component completeness (every published lecture/tutorial/lab slot type must be assigned), absence of duplicate component slots, and timetable clash detection.
    - Added Route Handlers: `POST /api/schedules/advising/ready-for-review` and `POST /api/schedules/ready-for-review`.
  - Frontend:
    - Upgraded [src/components/student-schedule/studentScheduleScreen.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/student-schedule/studentScheduleScreen.tsx) with a "Mark ready for student review" action in the schedule header for staff viewing advising students with draft schedules.
    - Upgraded [src/components/course-offerings/courseSlotAssignmentForm.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/courseSlotAssignmentForm.tsx) with an inline Schedule Readiness panel showing current schedule status and a direct "Mark ready for student review" action.
    - Synchronized instant schedule status refreshes via `schedule-updated` event dispatch and alert feedback.
  - Verification:
    - 11 new tests added (7 unit tests, 4 API tests) in [tests/scheduleSlotAssignment.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignment.test.ts) and [tests/scheduleSlotAssignmentApi.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignmentApi.test.ts).
    - Full test suite: 322 tests passing (`npm test`).
    - Linter: `npm run lint` clean (0 errors, 0 warnings).
    - Production build: `npm run build` passed with 0 TypeScript/routing errors (34/34 pages generated).
    - Browser E2E: [scripts/verify-req80-browser.mjs](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/scripts/verify-req80-browser.mjs) passed across all suites (draft schedule hidden from advising student, advisor assigns slots and marks ready for review, database verification confirms `readyForStudentReview` on both `schedules` and `users`, advising student logs in and can view their timetable in read-only mode, and 403 Forbidden is enforced for direct student API calls).

- 31 Oct 2026: Implemented Requirement 78 ("Remove a student's assigned lecture, tutorial or lab slot, updating remaining capacity atomically") across backend and frontend for Advisor and Coordinator roles (with Administrator support):
  - Backend:
    - Added DTO types `RemoveAssignedSlotInput` and `RemoveAssignedSlotResult` in [src/types/scheduleSlot.types.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/types/scheduleSlot.types.ts).
    - Added Zod validation schema `removeAssignedSlotSchema` in [src/validators/scheduleSlot.validator.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/validators/scheduleSlot.validator.ts) validating student ID, term ID, course code, and slot ID.
    - Added `commitRemoveSlot` method to `ScheduleSlotAssignmentRepository` in [src/repositories/scheduleSlotAssignment.repository.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/repositories/scheduleSlotAssignment.repository.ts) executing an atomic transaction that releases capacity in `course_offerings` (`$inc: { "slots.$[slot].remainingCapacity": 1 }`), removes the slot from `schedules.assignedSlots`, and recalculates canonical `totalCreditHours` from `courses`.
    - Added `removeAssignedSlot` to `ScheduleSlotAssignmentService` in [src/services/scheduleSlotAssignment.service.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/services/scheduleSlotAssignment.service.ts) enforcing staff authorization, target advising student status, term advising deadline check, and verifying the slot exists in the student's schedule.
    - Added Route Handlers: `POST /api/schedules/advising/remove-slot` and `POST /api/schedules/remove-slot`.
  - Frontend:
    - Upgraded [src/components/course-offerings/courseSlotAssignmentForm.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/courseSlotAssignmentForm.tsx) with a per-slot "Remove" action.
    - Included inline confirmation prompt ("Remove this slot? The seat will be released immediately.") with Cancel and Confirm removal buttons adhering to `docs/DESIGN.md` tokens and minimum touch targets.
    - Synchronized instant schedule refreshes via `schedule-updated` event dispatch.
  - Verification:
    - 7 new tests added (4 unit tests, 3 API tests) in [tests/scheduleSlotAssignment.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignment.test.ts) and [tests/scheduleSlotAssignmentApi.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignmentApi.test.ts).
    - Full test suite: 311 tests passing (`npm test`).
    - Linter: `npm run lint` clean (0 errors, 0 warnings).
    - Production build: `npm run build` passed with 0 TypeScript/routing errors.
    - Browser E2E: [scripts/verify-req78-browser.mjs](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/scripts/verify-req78-browser.mjs) passed across all user roles (Advisor, Coordinator, Administrator, Advising Student).

- 31 Oct 2026: Implemented Requirement 77 ("Change a student's assigned lecture, tutorial or lab slot, preventing clashes and ensuring seat availability") across backend and frontend for Advisor and Coordinator roles (with Administrator support):
  - Backend:
    - Added DTO types `ChangeAssignedSlotInput` and `ChangeAssignedSlotResult` in [src/types/scheduleSlot.types.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/types/scheduleSlot.types.ts).
    - Added Zod validation schema `changeAssignedSlotSchema` in [src/validators/scheduleSlot.validator.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/validators/scheduleSlot.validator.ts) validating student ID, term ID, course code, old slot ID, and different new slot ID.
    - Added `commitChangeSlot` method to `ScheduleSlotAssignmentRepository` in [src/repositories/scheduleSlotAssignment.repository.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/repositories/scheduleSlotAssignment.repository.ts) executing an atomic transaction that releases capacity on the old slot (`$inc: { "slots.$[slot].remainingCapacity": 1 }`), claims capacity on the new slot (`$inc: { "slots.$[slot].remainingCapacity": -1 }`, gated on `remainingCapacity: { $gt: 0 }`), and updates the student schedule document.
    - Added `changeAssignedSlot` to `ScheduleSlotAssignmentService` in [src/services/scheduleSlotAssignment.service.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/services/scheduleSlotAssignment.service.ts) enforcing staff authorization, target advising student verification, term advising deadline check, slot component type match, seat availability, and timetable clash detection against the student's other enrolled courses (excluding the old slot).
    - Added Route Handlers: `POST /api/schedules/advising/change-slot` and `POST /api/schedules/change-slot`.
  - Frontend:
    - Upgraded [src/components/course-offerings/courseSlotAssignmentForm.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/courseSlotAssignmentForm.tsx) to provide interactive inline slot changes for already scheduled courses.
    - Added per-slot "Change slot" actions displaying available alternative slots with live seat capacities, clash warnings against other scheduled courses, accessible radio groups, and an atomic "Confirm slot change" action.
    - Synchronized instant schedule refreshes via `schedule-updated` event dispatch.
  - Verification:
    - 11 new tests added (6 unit tests, 5 API tests) in [tests/scheduleSlotAssignment.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignment.test.ts) and [tests/scheduleSlotAssignmentApi.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignmentApi.test.ts).
    - Full test suite: 304 tests passing (`npm test`).
    - Linter: `npm run lint` clean (0 errors, 0 warnings).
    - Production build: `npm run build` passed with 0 TypeScript/routing errors.
    - Browser E2E: [scripts/verify-req77-browser.mjs](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/scripts/verify-req77-browser.mjs) passed across all user roles (Advisor, Coordinator, Administrator, Advising Student).

- 31 Oct 2026: Implemented Requirement 76 ("Assign a student's lecture, tutorial, and lab slots for a selected course, preventing clashes and ensuring seat availability") across backend and frontend for Advisor and Coordinator roles (with Administrator support):
  - Backend:
    - Added DTO types `AssignCourseSlotsInput`, `AssignCourseSlotsResult`, `AssignedSlotDTO` in [src/types/scheduleSlot.types.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/types/scheduleSlot.types.ts).
    - Added Zod validation schema `assignCourseSlotsSchema` in [src/validators/scheduleSlot.validator.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/validators/scheduleSlot.validator.ts) validating student ID, term ID, course code, and non-empty slot ID array.
    - Added `ScheduleSlotAssignmentRepository` in [src/repositories/scheduleSlotAssignment.repository.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/repositories/scheduleSlotAssignment.repository.ts) with transactional atomic slot assignment `commitAssignSlots`, reserving remaining capacity via MongoDB atomic decrement (`$inc: { "slots.$.remainingCapacity": -1 }`) gated on available capacity (`$gt: 0`), and upserting the student schedule with draft status and audit trails.
    - Added `ScheduleSlotAssignmentService` in [src/services/scheduleSlotAssignment.service.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/services/scheduleSlotAssignment.service.ts) enforcing: authorized staff roles (Advisor, Coordinator, Administrator); active target advising-student check; advising deadline check (`isDeadlinePassed`); course component completeness (exactly one slot per required lecture, tutorial, lab); slot uniqueness; duplicate course assignment prevention; internal slot-to-slot clash detection; and clash detection with student's existing schedule (`isTimeOverlapping`).
    - Added Route Handlers: `POST /api/schedules/advising/assign-slots` and `POST /api/schedules/assign-slots`.
    - Fixed slot type case sensitivity in `slotSnapshotMatches` across `src/services/schedule.service.ts` and `src/repositories/schedule.repository.ts` to allow case-insensitive comparisons between offering slot types and schedule enum representations.
  - Frontend:
    - Built [src/components/course-offerings/courseSlotAssignmentForm.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/courseSlotAssignmentForm.tsx) adhering to `docs/DESIGN.md`: Haas typography, flat hairline card styling, accessible radiogroups with keyboard navigation, component-by-component selection (lecture, tutorial, lab), live remaining capacity indicators, disabled full slots, inline clash warnings against already-scheduled courses, already-assigned course banner, minimum 44px touch targets, and atomic assign action button.
    - Integrated slot assignment form into [src/components/course-offerings/courseSlotsViewer.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/courseSlotsViewer.tsx) and [src/components/course-offerings/staffCourseSlotsPanel.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/staffCourseSlotsPanel.tsx) when viewing an advising student schedule.
    - Enhanced [src/hooks/useStudentSchedule.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/hooks/useStudentSchedule.ts) to listen to `schedule-updated` events for instantaneous timetable refresh without page reload.
  - Verification:
    - 29 focused tests added: 21 unit tests in [tests/scheduleSlotAssignment.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignment.test.ts) and 8 API tests in [tests/scheduleSlotAssignmentApi.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/scheduleSlotAssignmentApi.test.ts) covering role permissions, missing components, full slots, timetable clashes, deadline expiry, and already-assigned courses.
    - Full test suite passed: 293 tests passing (`npm test`).
    - Code quality: `npm run lint` clean (0 errors, 0 warnings). Next.js production build (`npm run build`) succeeded with 0 TypeScript/routing errors.
    - Comprehensive Playwright browser E2E test ([scripts/verify-req76-browser.mjs](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/scripts/verify-req76-browser.mjs)) executed and passed across 5 roles: Advisor (`advisor@guc.edu.eg`), Coordinator (`coordinator@guc.edu.eg`), Administrator (`administrator@guc.edu.eg`), Advising Student (`advisingstudent2@student.guc.edu.eg`), and Normal Student (`normalstudent@student.guc.edu.eg`).

- 31 Oct 2026: Refined course switching in Requirement 75 to full smooth fade-out and fade-in transitions across `CourseSlotsViewer` (`src/components/course-offerings/courseSlotsViewer.tsx`), `StaffCourseSlotsPanel` (`src/components/course-offerings/staffCourseSlotsPanel.tsx`), and Coordinator course offerings page (`src/app/coordinator/course-offerings/page.tsx`):
  - Added true cross-fade sequencing: when switching to a different course, the current course smoothly fades out (`opacity-0 -translate-y-1 duration-200 ease-in`), the data swaps while invisible, and the newly selected course smoothly fades in (`opacity-100 translate-y-0 duration-300 ease-out`).
  - Combined with the CSS grid collapse/expand pattern from `src/app/admin/course-offerings/page.tsx:L472-L475` for smooth opening/closing of the slots panel.
  - Verification: `npm run lint` clean (0 errors, 0 warnings), all 260 unit/integration tests passed (`npm test`), and `npm run build` passed with code 0.

- 24 Oct 2026: Generated a launch brag video and social media assets using `/brag` and Hyperframes:
  - Plan and Storyboard (`brag-output/brag-plan.md`): Defined the creative angle ("Advising Day at GUC — Zero paper. Zero line-ups. 100% verified"), 4-beat storyboard (The Chaos of Advising, Instant Weekly Timetable Grid, Live Offering Capacities & Group Swaps, Official Verification & PDF Export), 18s duration, color tokens from `src/constants/design.ts`, and audio direction.
  - Composition Brief (`brag-output/composition-brief.md`): Structured the Hyperframes contract mapping to GUC schedule requirements (Reqs 31-34, 49, 75), typography floor, and beat/cue syncing (`happy-beats-business-moves-vol-1-by-ende-dot-app.mp3`).
  - Composition Project (`brag-output/composition/`): Built an 18-second 1920x1080 HTML/GSAP composition with real UI representations of weekly schedule matrices, live offering capacity bars, destination group discovery, and verified schedule cards. Copied music and UI SFX into `assets/`.
  - Share Copy (`brag-output/share-copy.txt`): Authored one-line share caption for launch posting.
  - Verification: `npx hyperframes check` passed with 0 errors (58/58 WCAG AA contrast checks passed); rendered `brag-output/brag.mp4` (18.0s, 30fps H.264); extracted settled poster frame `brag.jpg` and baked it as frame 0 of `brag.mp4`.

- 20 Oct 2026: Implemented Requirement 75 ("select a chosen course and view its available lecture, tutorial and lab slots with remaining capacities") across backend and frontend for Coordinator and Administrator roles (assigned to Ahmed Salah, area 8. Offerings and templates).
  - Backend: Added `CourseSlotCapacityDetail` and `CourseSlotsCapacityResponse` DTO types in [src/types/courseOffering.types.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/types/courseOffering.types.ts), query validators (`getCourseSlotsCapacityQuerySchema`, `courseSlotsParamSchema`, `courseSlotsFilterQuerySchema`) in [src/validators/courseOffering.validator.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/validators/courseOffering.validator.ts), `findCourseByCode` in [src/repositories/courseOffering.repository.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/repositories/courseOffering.repository.ts), and `getCourseSlotsWithRemainingCapacity` in [src/services/courseOffering.service.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/services/courseOffering.service.ts) supporting Administrator, Coordinator, and Advisor roles, computed remaining seats, utilization percentage, slot type categorizations, and slot type/availability filtering. Added Route Handlers: `GET /api/course-offerings/[id]/slots` and `GET /api/course-offerings/slots`.
  - Frontend: Built [src/components/course-offerings/courseSlotsViewer.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/courseSlotsViewer.tsx) strictly conforming to `docs/DESIGN.md` and UI design audit guidelines (flat hairline cards, badge tokens, progress bar, `FilterChip` and `ChipGroup`, minimum touch targets, no bold weights, font sizing >= 14px floor). Created [src/components/course-offerings/staffCourseSlotsPanel.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/staffCourseSlotsPanel.tsx) with course and term selectors. Built dedicated coordinator page at `/coordinator/course-offerings` ([src/app/coordinator/course-offerings/page.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/app/coordinator/course-offerings/page.tsx)) and added "Course offerings" to coordinator top nav in [src/utils/navigation.utils.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/utils/navigation.utils.ts). Upgraded [src/components/course-offerings/offeringSummaryCard.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/offeringSummaryCard.tsx) to render real-time remaining capacities and filter chips for administrators. Integrated `StaffCourseSlotsPanel` into student schedule workspaces ([src/app/admin/students/[studentId]/schedule/page.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/app/admin/students/[studentId]/schedule/page.tsx) and [src/app/advising/students/[studentId]/schedule/page.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/app/advising/students/[studentId]/schedule/page.tsx)).
  - Verification: 16 focused backend unit and API tests ([tests/courseSlotsCapacity.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/courseSlotsCapacity.test.ts) and [tests/courseSlotsApi.test.ts](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/tests/courseSlotsApi.test.ts)) covering arithmetic, edge cases, draft restrictions, filtering, unauthenticated/unauthorized access; 260 total tests passing (`npm test`); `npm run lint` clean (0 errors, 0 warnings); `npm run build` successful (code 0); and automated Playwright browser E2E tests verified for both Coordinator (`ahmed.coord@guc.edu.eg`) and Administrator (`ahmed@guc.edu.eg`).

- 17 Oct 2026: Formulated and recorded the Sprint 2 requirements distribution in `docs/TODO.md` with team member names assigned to their areas across both Sprint 1 and Sprint 2 tables (Nouran, Omar Shereef, Yahia, Seif, Tawfik, Mazen, Omar Khaled, Ahmed Salah). Mapped all 82 Sprint 2 requirements (220 marks) across the eight members preserving domain continuity, direct feature dependencies from Sprint 1, and balanced workloads (totals 39–49 marks per member across both sprints). Verified 100% coverage (82/82 requirements, 220/220 marks, 0 omissions, 0 duplicates).

- 11 Oct 2026: Added Back to student to the headers of staff Transcript and Academic history views, including loading/error states. The two `src/app/advising/students/[studentId]` pages resolve the signed actor and pass a coordinator/advisor details URL through optional `backHref` props in `src/components/academic-history/transcriptView.tsx` and `academicHistoryView.tsx`. Student self-service pages remain unchanged. Updated `docs/PROFILE.md`; targeted lint, TypeScript and diff checks passed.

- 11 Oct 2026: Added Back to student beside Refresh schedule in the advising schedule workspace. `src/app/advising/students/[studentId]/schedule/page.tsx` resolves the signed actor and passes the coordinator/advisor details URL with selected term to the optional `backHref` in `src/components/student-schedule/studentScheduleScreen.tsx`. The action is also available in loading/error states; student self-service remains unchanged. Updated `docs/STUDENT-SCHEDULE.md`. Targeted lint, TypeScript and diff checks passed.

- 11 Oct 2026: Added Academic history and Transcript buttons to the top PageHeader actions in `src/components/advisors/advisingStudentDetails.tsx`, beside the existing View schedule and Back to students buttons. These replace the student-specific global navigation links removed earlier and appear for loaded advising-student details in Advisor/Coordinator workspaces; administrator access remains unchanged. Existing schedule visibility and selected-term link logic remain intact. Updated `docs/PROFILE.md`. Targeted lint and diff checks passed; TypeScript remains blocked by existing generated `.next/dev/types/routes.d.ts` syntax errors at lines 130 and 161.

- 11 Oct 2026 (this session): Removed automatic student-specific Academic history, Transcript and Schedule workspace links from global navigation in `src/utils/navigation.utils.ts`. Opening an advising student's pages now preserves the signed-in role's navigation on desktop and mobile. Updated `tests/profile.test.ts`, `docs/PROFILE.md` and `.cursor/skills/ui-design-audit/reference.md`. All 26 profile/navigation tests and targeted lint passed; TypeScript was blocked by syntax errors in generated `.next/dev/types/routes.d.ts`, not reported as passing.

- 10 Oct 2026 (this session): Simplified coordinator advisor management in `src/components/advisors/advisorWorkspace.tsx`: removed the duplicate advising-student search/filter/results panel from `/coordinator/advisors` and skipped its student-directory request, retaining requirement 52 on `/advisor/students` and requirement 8 on `/coordinator/students`. Added a Student directory link; assignment/reassignment remains in coordinator student details. Removed the three-advisor display limit and Show all/Show less toggle, so every matching advisor is visible immediately. Added the advising-student View schedule row action to `src/app/coordinator/students/page.tsx` using the existing `getAdvisingScheduleHref`, schedule-status/term visibility conditions and selected term ID. Updated `docs/ARCHITECTURE.md` and `docs/STUDENT-SCHEDULE.md`. Targeted lint, TypeScript and diff checks passed for these UI changes; no database records changed.

- 10 Oct 2026 (this session): Connected advisor addition/removal emails to existing Gmail SMTP settings instead of Resend. `src/lib/mailer.ts` provides shared `sendSmtpEmail`; `src/lib/advisor-email.ts` reuses it and returns the SMTP message ID to the existing durable membership-email flow. Updated `.env.example`, `docs/ARCHITECTURE.md` and added `tests/advisorEmail.test.ts`. All 15 focused email/auth tests, targeted lint and TypeScript passed. SMTP failures leave membership committed and email pending; SMTP cannot guarantee exactly-once delivery if recording success fails. Existing pending messages were not bulk-dispatched.

- 10 Oct 2026 (this session, authorized delivery test): Sent a simulated advisor-addition email to the user's student inbox using a temporary script and the real SMTP transport. Initial attempts failed with EAUTH; a secret-safe configuration check found literal angle brackets around both SMTP settings. After the user corrected their local settings, Gmail accepted the test message. Inbox receipt was not independently verified. Temporary scripts were deleted; the recipient was not added to permanent code, environment configuration, the database or advisor membership, and no account role changed. Never copy app passwords or other secrets into repository context.

- 10 Oct 2026: Updated `sendPasswordResetOtpEmail` in `src/lib/mailer.ts` and `scripts/test-email.mjs` to send `from: sender` rather than `from: "GUC Advising" <${sender}>`. Microsoft 365 Exchange Online Protection on `@student.guc.edu.eg` flags external `@gmail.com` accounts using the institutional `"GUC Advising"` display name as brand spoofing/phishing and rejects them with `550 Too many invalid recipients`. Using the plain sender address allows legitimate Gmail SMTP dispatch to reach student inboxes. 215 tests, lint, and production build pass.

- 9 Oct 2026: Completed the Student Schedule requirements 31-34/49 hardening and live database cleanup. Weekly/PDF/assignment APIs now require the signed session and reject `x-demo-user-email`; completed schedules and requirement-34 templates are checked against current published offering snapshots and required lecture/tutorial/lab component types. Same-group template changes now move capacity only for changed slots and fail atomically if an old assignment cannot be released. The transactional `scripts/repair-database-integrity.mjs` removed four invalid test offerings plus their dependent invalid templates/schedule, preserved the affected account while clearing its stale assignment state, cleared numeric groups from all Advising Students, and reconciled slot counts from actual schedules. The expanded audit now reports broken schedule/template slots, counter drift, over-capacity data, and role/group violations; its post-repair report is fully clean. The unused Course Offerings mock file and stale development-only Student Schedule preview route were deleted; use the real protected role pages. See `docs/STUDENT-SCHEDULE.md` and `docs/DATABASE.md`.

- 9 Oct 2026: Repaired the configured term data after the schedule reader found three simultaneous current terms. `scripts/repair-term-date-conflicts.mjs` preserved all IDs/references, normalized legacy string dates to MongoDB Dates, and aligned the 2027/2028, 2028/2029 and 2030/2031 test terms with their labelled years. Winter 2026/2027 is now the sole current term. Term create/update now rejects overlapping ranges and dates outside the labelled consecutive academic years, and the schedule ambiguity response returns all candidates rather than only two. Live current-term role/API checks passed; 179 tests, lint, typegen, TypeScript and production build pass. Four unrelated dangling legacy offerings remain documented and were not destructively changed.

- 9 Oct 2026: Added and applied `scripts/seed-student-schedule.mjs`, an explicit-confirmation, idempotent transactional database fixture for requirements 31-34 and 49. It preserves the existing demo account password hashes, configures `demo.student1` as a Normal Student and `demo.student2` as an assigned Advising Student, and supplies a complete term/catalogue/offering/template/schedule chain with published groups 71 and 72. Live API verification passed for the student reader, Advisor reader, positive eligible-group result, and PDF; the post-seed audit added no integrity defects. See `docs/STUDENT-SCHEDULE.md`; do not replace it with unguarded or non-transactional seed writes.

- 9 Oct 2026: Completed the role-page placement for Student Schedule requirements 31-34 and 49. Students use `/student/schedule`; Advisor directory rows and Advisor/Coordinator details link directly to `/advising/students/[studentId]/schedule` with the applicable term. Administrators now have a dedicated `/admin/students` directory, `/admin/students/[studentId]` details, and `/admin/students/[studentId]/schedule` read-only view. When database dates make multiple terms current, the weekly API returns the candidates and every schedule screen presents an Academic Term selector instead of the former retry-only 409 error. Staff still receive requirement 31 only; requirements 32-34 and 49 remain student-only. See `docs/STUDENT-SCHEDULE.md`.

- 9 Oct 2026: Sprint 1 acceptance fixes added the missing requirement-128 administrator CSV catalogue import (`/api/courses/import`) with complete prevalidation and transactional upsert, secured all course-offering and instructor routes behind active-administrator service authorization, added canonical course/term reference validation, made requirement-30 seat movement plus schedule/user updates one transaction with conditional capacity reservation, removed the duplicate permissive StudentWorkflow models, aligned Mongoose registration names, and added notification/wallet acceptance tests plus a reusable read-only database integrity audit. The configured `financial_records` indexes were provisioned while that collection was empty. Four pre-existing course offerings still have dangling course references; one (`CSEN 999`) records two assignments, so no destructive database repair was attempted without owner confirmation. See `docs/ARCHITECTURE.md` and `docs/DATABASE.md`; do not restore unauthenticated offering routes or the old non-atomic assignment writes.
- 9 Oct 2026: Improved Requirement 128's missing-prerequisite diagnostics to retain original CSV line numbers when blank rows occur; added a regression test. The administrator UI, protected endpoint, full-batch validation, and transaction upsert already existed on `main`.

- 9 Oct 2026: Added requirement 89 at `/student/wallet` and `GET /api/wallet/me`: advising-student-only balance and paginated transaction history with strict session ownership. Reuses `users.walletBalance` and introduces the documented FinancialRecord model/read repository; no financial mutations, seed, schema migration or shared index creation were run. The UI uses the confirmed coral/cream layout. Missing amounts are never replaced by invented zeroes. See `docs/WALLET.md` for the explicit wallet-movement contract and required payment-owner integration. TypeScript/targeted lint are the only execution checks in this stage; functional, browser/database and production verification remain deferred at the user's request. Do not start another feature without the user's instruction.

- 9 Oct 2026: Added requirement 5 at `/notifications`, with a signed-session recipient feed, cursor pagination, category/read filters, unread count and owner-scoped idempotent mark-read. Added the documented notifications model/indexes and a server-only publisher with stable event-key deduplication; existing advisor membership/email flows are unchanged. Navigation includes Notifications for all roles and the UI follows the confirmed coral/cream style. Route types, TypeScript and targeted lint passed; functional tests, browser/Atlas verification and production build are deferred to the final stage at the user's explicit request. Do not report requirement 5 as end-to-end verified. See `docs/NOTIFICATIONS.md`; next implementation is requirement 89 (read-only wallet).

- 9 Oct 2026: Fixed a non-interactive login when visiting the dev server through a LAN IP. `next.config.ts` now reads an explicit comma-separated `DEV_ALLOWED_ORIGINS` list from the local environment; `.env.example` and `docs/ARCHITECTURE.md` explain setup. The installed Next.js blocked LAN development resources while localhost worked. Keep the setting opt-in, do not commit local environment values, and do not use a wildcard to work around the restriction.

- 9 Oct 2026: Implemented requirements 4 and 15 at `/profile` and `GET /api/profile/me` for all five roles. The read-only slice uses real sessions and narrow projections of existing users/current-term schedules; it never accepts a target user ID or demo identity. Added role-based My profile navigation, accessible mobile navigation, strict malformed-session handling, and 26 focused tests. No collection/schema or shared database records changed. See `docs/PROFILE.md` for exact contracts, integration ownership, and verification (158 main-suite passes; ten inherited legacy advisor-test failures also reproduced on unchanged `30daccb`). Notifications and Wallet remain subsequent stages.

- 9 Oct 2026: Repaired missing optional WASM dependency entries in `package-lock.json` after a clean `npm ci` rejected the lockfile on `30daccb`. No `package.json` requirements or existing locked package versions changed. Verified a clean `npm ci --ignore-scripts`, tests, lint, and production build; retain these entries for reproducible installs.

- 8 Oct 2026: On `/admin/course-offerings`, the header "Student directory" link now uses `secondaryButtonClasses({ size: "md" })` so it matches the 48px "Create course offering" CTA, and the CTA's animated wrapper is `flex` to remove inline line-box offset. Keep both header actions at the `md` size.

- 8 Oct 2026: Widened the `/coordinator/students` page container beyond the shared 1280px default and allowed table headings/dates to wrap so the account-status column fits without desktop horizontal scrolling. Narrow-screen tables retain their scroll container.
- 8 Oct 2026: Fixed the account-status confirmation dialog's width. Its `calc()` Tailwind arbitrary value lacked spaces and resolved to a 32px dialog; the corrected viewport-relative width is capped at 36rem and retains 16px mobile gutters.
- 8 Oct 2026: Added an administrator-only Student directory link to both desktop and mobile navigation. It now routes to the dedicated `/admin/students` page (moved from the original shared `/coordinator/students` URL on 9 Oct 2026).
- 8 Oct 2026: Implemented Requirement 10 for student accounts. Administrator account controls are available in the student directory, now exposed at `/admin/students`, and the Admin dashboard links there; Coordinators retain read-only account-status visibility at `/coordinator/students`. The account-status API updates only a Normal Student or Advising Student account status and clears reset OTP state on deactivation, preserving existing student academic/scheduling/audit data. See `docs/DATABASE.md` and `docs/ARCHITECTURE.md`.
- 8 Oct 2026: Implemented Student Schedule requirement 49 on `feature/student-schedule-req49`. Normal and Advising Students can download only their own processed schedule as a server-generated PDF through `GET /api/schedules/weekly/pdf`; the endpoint reuses the shared signed-session actor, service authorization, repository, and real MongoDB path from requirements 31-34. Review-ready schedules and staff downloads are rejected, responses are private/no-store, and the Student Schedule header shows the shared download control only when allowed. No database schema, record, dependency, global style, or weekly response changed. Exact shared-file changes and verification are in `docs/STUDENT-SCHEDULE.md`.
- 8 Oct 2026: Changed the Blocking step filter on `/coordinator/students` from a text field to the shared `DropDown`, with All blocking steps and the nine actions currently emitted by `src/services/student-workflow.ts`. Existing query filtering and Clear filters behavior are retained. Keep dropdown options aligned if workflow action wording changes.

- 8 Oct 2026: Fixed local login session creation by configuring a random 32-byte `SESSION_SECRET` in git-ignored `.env.local`. Keep this setting alongside `MONGODB_URI`; it signs session cookies and is not a user password. Restart the dev server after configuration changes.

- 8 Oct 2026: Created and verified ten development accounts in the configured MongoDB with `scripts/create-dev-accounts.mjs`: `demo.coordinator@guc.edu.eg`, `demo.advisor1`–`demo.advisor3` at `guc.edu.eg`, and `demo.student1`–`demo.student6` at `student.guc.edu.eg` (IDs `99-91001`–`99-91006`). Advisors start in the advising system; students are unassigned transfer advising students with empty academic records, semester 7, three CS and three DMET. No emails were sent. The script reads `MONGODB_URI` and `AUTH_SEED_PASSWORD`, preserves existing accounts, and verifies new password hashes. Run explicitly with `node --env-file=.env.local scripts/create-dev-accounts.mjs`; passwords are not recorded in repository context.

- 8 Oct 2026: Reinstalled dependencies after Login failed to compile because the local `node_modules` lacked `bcryptjs`; npm refreshed `package-lock.json`. Verified bcrypt import, hashing, and comparison. After pulling dependency changes, run `npm.cmd install` and restart the dev server. The auth seed requires a password of at least eight characters containing a letter and a number; `Nour` does not satisfy it. No account passwords or database records were changed.

- 8 Oct 2026: Implemented Instructor Name Auto-Complete dropdown for Course Offerings:
  - Repository (`src/repositories/courseOffering.repository.ts`): Added `getDistinctInstructors()` aggregating unique instructor names across all `course_offerings` in MongoDB Atlas.
  - Route Handler (`src/app/api/instructors/route.ts`): Created `GET /api/instructors` returning distinct previously-assigned instructor names combined with standard GUC academic staff.
  - UI Component (`src/components/course-offerings/createOfferingCard.tsx`): Added auto-complete suggestions dropdown with `knownInstructors` prop, click outside listener, keyboard navigation (ArrowUp, ArrowDown, Enter, Escape), "Previously assigned" badges, automatic tag deduplication, and custom text input fallback so administrators do not have to retype frequent faculty names repeatedly.
  - Page Integration (`src/app/admin/course-offerings/page.tsx`): Wired asynchronous instructor fetching into the admin Course Offerings page and passed `knownInstructors` to create and edit card instances.
  - Verification: Clean ESLint (`npm run lint`), zero TypeScript errors (`tsc --noEmit`), and 100 passing unit tests (`npm test`).

- 8 Oct 2026: UI Polish and Requirements 22, 23, 25-27 enhancements:
  - Animation: Replaced abrupt max-height transitions on the slot builder in `CreateOfferingCard` with the smooth CSS Grid accordion animation pattern (`grid-rows-[1fr]` to `grid-rows-[0fr]`, `overflow-hidden`, opacity transition) matching `src/app/admin/course-offerings/page.tsx:L407-L410`.
  - Auto-scroll to errors: Added single-shot auto-scroll behavior strictly upon clicking submit/save targeting the first error element across `CreateOfferingCard` (field errors and API errors), `SlotBuilderCard` (validation errors), and `page.tsx` (`deleteOfferingError`), smoothly bringing the error into view without re-scrolling while the user types.
  - Color-coded slot labels: Created reusable `SlotTypeBadge` (`src/components/shared/slotTypeBadge.tsx`) utilizing design system tokens: `lecture` (`signature-peach`), `tutorial` (`signature-yellow`), and `lab` (`signature-mint`) with leading status dots, harmonized across `SlotItemCard`, `SlotBuilderCard`, `OfferingSummaryCard`, `OfferingDetailsCard`, and `CreateTemplateCard`.
  - Capacity specification clarity: Confirmed that per Requirements 22, 23, and 25 and the MongoDB schema, capacity is assigned at the slot/group level (`maxCapacity` on each lecture, tutorial, and lab slot) rather than on the course offering root, with overall offering capacity automatically aggregated by the system.
  - Course Catalogue Fetching: Added `findAll()` to `CourseRepository`, implemented `GET /api/courses` (`src/app/api/courses/route.ts`) with MongoDB Atlas querying and curriculum fallback, and wired fetched courses into `/admin/course-offerings` to populate the `Course Code` selector with a searchable DropDown showing code and course title, auto-binding MongoDB `courseId`.
  - Verification: 100 passing unit tests, clean ESLint (`npm run lint`), zero TypeScript errors (`tsc --noEmit`), and successful `npm run build`.

- 8 Oct 2026: Implemented Requirement 30 (Coordinator assign or reassign normal students to a standard schedule group, creating processed schedule from published template):
  - Layer 1 (`src/types/schedule.types.ts`): Added `AssignStudentGroupInput` and `AssignStudentGroupResult` interfaces.
  - Layer 3 (`src/validators/scheduleAssignment.validator.ts`): Added `assignStudentGroupSchema` with Zod validation for studentId, termId, and studyGroup.
  - Layer 4 (`src/repositories/scheduleAssignment.repository.ts`, `src/repositories/student-directory.repository.ts`, `src/services/student-directory.service.ts`): Created assignment repository supporting atomic slot capacity increment/decrement on `CourseOffering`, schedule upsert with `status: "processed"`, and student user `studyGroup`/`workflowStatus` updates. Added `studyGroup` projection to student directory repository and service.
  - Layer 5 (`src/services/scheduleAssignment.service.ts`): Implemented `ScheduleAssignmentService` enforcing: coordinator/administrator actor authorization; normalStudent role verification (rejecting advising students); cohort verification; strict published template validation (rejecting draft templates per Req 30); offering slot capacity verification; atomic re-assignment decrementing previous slots and incrementing target group slots; and canonical catalogue credit-hours summation.
  - Layer 6 (`src/app/api/schedules/assign-group/route.ts`): Added protected `POST` endpoint with standardized error mappings (400, 401, 403, 404, 409, 422, 500).
  - Layer 7 UI (`src/app/coordinator/students/page.tsx`, `src/components/coordinator/assignScheduleModal.tsx`, `src/components/schedule-templates/templateStudentAssigner.tsx`, `src/components/schedule-templates/templateListCard.tsx`):
    - Entry Point 1 on `/coordinator/students`: Added "Study group" and "Actions" columns with "Assign group" / "Reassign group" buttons for normal students, opening `AssignScheduleModal` with term selector, available published cohort templates, slot preview, and instant table update.
    - Entry Point 2 on `/coordinator/schedule-templates`: In expanded template rows, rendered `TemplateStudentAssigner` with searchable student filtering (by ID, name, email) for eligible cohort students, current group status badge, and one-click assignment to the template's group. Enforces draft warning when template is not published.
  - Verification: Added 14 unit tests in `tests/scheduleAssignment.test.ts` (suite total: 100 passing tests), clean ESLint, zero TypeScript errors (`tsc --noEmit`), and successful `npm run build`.

- 8 Oct 2026: Implemented Requirement 29 (Coordinator update a standard schedule template for normal students by major, semester, and study group):
  - Layer 1 (`src/types/scheduleTemplate.types.ts`): Added `UpdateScheduleTemplateInput` interface supporting partial updates for `major`, `semester`, `studyGroup`, `isPublished`, and `slots`.
  - Layer 3 (`src/validators/scheduleTemplate.validator.ts`): Added `templateIdParamSchema` (24-hex ObjectId) and `updateScheduleTemplateSchema` (refining that at least one field is provided, validating slot array, time formats, cohort boundaries).
  - Layer 4 (`src/repositories/scheduleTemplate.repository.ts`): Added `update(id, updateData)` via `findByIdAndUpdate` with schema validators and `existsOther(termId, major, semester, studyGroup, excludeId)` to verify cohort uniqueness across other templates.
  - Layer 5 (`src/services/scheduleTemplate.service.ts`): Added `updateScheduleTemplate(id, input, actor)` and `getTemplateDetails(id, actor)`. Extracted pure `validateSlots(termId, slots)` enforcing time order, timetable clash detection (`isTimeOverlapping`), and membership in published offerings for that term. Enforces authorization, existence (404), and uniqueness (409 Conflict).
  - Layer 6 (`src/app/api/schedule-templates/[id]/route.ts`): Implemented `GET` and `PATCH` Route Handlers with actor session verification and standardized error mappings.
  - Layer 7 (`src/components/schedule-templates/`, `src/app/coordinator/schedule-templates/`): Added `mode="edit"`, `templateId`, and `initialData` support to `CreateTemplateCard` with dynamic labels ("Save changes"), disabled term selector, and `onTemplateUpdated` callback. Added "Edit template" button (`SecondaryButton size="sm"`) to `TemplateListCard` rows. Wired edit lifecycle in `/coordinator/schedule-templates/page.tsx` with smooth expand/collapse transition, pre-filling template data, and scroll to top.
  - Verification: Added 15 focused tests in `tests/scheduleTemplate.test.ts` (suite total: 86 passing tests), passed ESLint, `tsc --noEmit`, and `npm run build`.

- 8 Oct 2026: Implemented Requirement 28 (Coordinator create a standard schedule template for normal students by major, semester, and study group):
  - Layer 1 (`src/types/scheduleTemplate.types.ts`): Created `IScheduleTemplate`, `CreateScheduleTemplateInput`, `ScheduleTemplateDetail`, and `ScheduleTemplateSummary`, reusing `IScheduleSlot` from `src/types/slot.types.ts`.
  - Layer 2 (`src/models/ScheduleTemplate.ts`): Implemented Mongoose model for collection `schedule_templates` matching `docs/DATABASE.md` specifications with compound unique index `{ term: 1, major: 1, semester: 1, studyGroup: 1 }`.
  - Layer 3 (`src/validators/scheduleTemplate.validator.ts`): Implemented Zod schemas `createScheduleTemplateSchema`, `scheduleSlotSchema`, and `getScheduleTemplatesQuerySchema`.
  - Layer 4 (`src/repositories/scheduleTemplate.repository.ts`): Implemented repository with `create`, `findById`, `findByGroup`, `exists`, `findByTerm`, and `findAll` (supporting querying all terms or specific term).
  - Layer 5 (`src/services/scheduleTemplate.service.ts`): Implemented `ScheduleTemplateService` enforcing coordinator/administrator authorization via signed session actor, term verification and auto-population of `academicYear`/`season`, uniqueness enforcement (409 Conflict), slot time ordering, internal timetable collision detection across weekly slots on the same day (`isTimeOverlapping`), and verified membership of slots in published course offerings for that term.
  - Layer 6 (`src/app/api/schedule-templates/route.ts`): Implemented `POST` and `GET` Route Handlers returning `{ success: true, data }` envelopes and standard HTTP error mapping (400, 401, 403, 409, 422, 500), supporting optional/all term query.
  - Layer 7 (`src/components/schedule-templates/`, `src/app/coordinator/schedule-templates/`): Implemented `CreateTemplateCard` with interactive published offerings slot browser, live conflict warnings, switch publication toggle, and `TemplateListCard` with expandable timetable views. Decoupled creation term from template list viewing term: added independent filters for Academic Term ("All terms" and per-term), Semester (Semesters 1–10), and Study Group (All groups and per-group). When viewing all terms, templates are grouped by term with clean hairline separators (`border-t border-hairline`) between terms. Added header "Create schedule template" button in `PageHeader.actions` with animated collapsible container matching `/admin/course-offerings`, a "Cancel" button, and automated form reset lifecycle on creation and reopening so the form never remains greyed out or shows stale success messages. All UI strictly adheres to `docs/DESIGN.md` (no hover styles, 40px rhythm, standard design tokens, shared primitives).
  - Verification: Added 11 focused unit tests in `tests/scheduleTemplate.test.ts` (all 71 tests in suite pass), passed ESLint, Next.js route typegen, TypeScript compiler, and `npm run build`.

- 8 Oct 2026: Connected Course Offerings creation/editing and filtering to database Academic Terms: In `/admin/course-offerings` ([src/app/admin/course-offerings/page.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/app/admin/course-offerings/page.tsx)) and `CreateOfferingCard` ([src/components/course-offerings/createOfferingCard.tsx](file:///c:/Users/Dell/Documents/GUC/Semester%207/ACL/Star-divas/src/components/course-offerings/createOfferingCard.tsx)), academic terms are fetched directly from `/api/terms` from the DB. In the create/edit card, "Academic Term" is positioned first as the primary selector; selecting an academic term auto-populates the corresponding "Academic Year" and "Term Season" and locks them to read-only/disabled with helper text indicating they are auto-populated from the selected term. If no custom terms are fetched, graceful fallback to default terms is maintained.

- 8 Oct 2026: Replaced dedicated right-panel offering details with in-place expandable cards: Removed the split two-column layout and permanent right panel on `/admin/course-offerings`. Upgraded `OfferingSummaryCard` into an accordion component that smoothly expands in place to show detailed metadata (instructors, cohorts, capacity, and timetable slots) and management actions (Edit and Delete offering) upon selection, eliminating visual clutter.

- 8 Oct 2026: Implemented Requirement 26 (Delete course offering and slots) & UI consistency alignment: Added `delete(id)` in repository, `deleteCourseOffering(id)` and `deleteSlot(offeringId, slotId)` in service enforcing business rules (blocking deletion when assigned students exist `assignedCount > 0` via `OfferingDeletionBlockedError`, and requiring at least one slot per offering), and `DELETE /api/course-offerings/[id]`. Unified UI button styles and colors between course offerings and slots: styled slot "x" delete buttons and offering delete buttons in subtle red (`border-error-border/40 bg-error-surface/60 text-error active:bg-error-surface`), unified "Edit" actions across offerings and slots using `SecondaryButton size="sm"`, aligned the Published/Draft `StatusBadge` size (`size="md"`, `h-11`) to match the exact height of the adjacent "Edit offering" button, and replaced browser `window.confirm()` in `CreateOfferingCard` with the inline "Confirm delete" / "Cancel" pattern matching `OfferingDetailsCard`. Added 7 unit tests (total 37 passing tests).

- 8 Oct 2026: Implemented Requirements 25 & 27 (Course Offering Update and Publish/Unpublish status management): Added `UpdateSlotInput`, `UpdateCourseOfferingInput`, `updateCourseOfferingSchema`, repository updates, service validation (enforcing slot capacity >= assignedCount, timetable/room collisions, time ordering, and blocking unpublishing when `assignedCount > 0` via `OfferingUnpublishBlockedError`), and `PATCH /api/course-offerings/[id]`. Removed the hardcoded dummy "Spring 2026" term (`6701a2b3c4d5e6f7a8b9c0d2`) and its non-persisted dummy ID records that caused "Invalid Offering ID" errors; defaulted active term to Winter 2026 (`6701a2b3c4d5e6f7a8b9c0d1`). Streamlined publication toggling into the Edit form per UX requirements and eliminated standalone unpublish toggles on `OfferingDetailsCard`. Verified with 30 passing unit tests and clean linting/typechecking.

- 6 Oct 2026: Implemented the requirement 31 Student Schedule reader: weekly timetable components and student/staff pages, a private read API, schedule model/repository/service, access and workflow visibility rules, and verification support. Authentication was initially isolated behind a deny-all adapter; the later requirement 34 work connected it to the shared actor lookup. No schedule-writing requirements were implemented. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md) for the current file-by-file explanation, request flow, API/data contracts, UI behavior, verification results, and handoff.

- 7 Oct 2026: Connected the Student Schedule backend to the configured Atlas database through the shared `src/lib/db.ts` helper and added `GET /api/health/database`. The initial read-only verification reached `aclmongodb`, confirmed all documented collections, and found zero Student Schedule records; the later preview seed entry below supersedes that empty-data state. Authentication still returns 401 before protected schedule reads until requirement 1 is integrated. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md) for the connection contract, API behavior, verification, and remaining data/authentication handoff.

- 7 Oct 2026: Implemented Student Schedule requirement 32 on top of the requirement 31 reader. Student responses now include unique registered courses, canonical catalogue credit hours, and a server-calculated total that must match `schedules.totalCreditHours`; incomplete or inconsistent academic data returns 409. Added the registered-course UI and preserved staff draft behavior. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md) for every shared-file change and the exact data-owner handoff.

- 7 Oct 2026: Fixed a local hydration warning from newline differences in shared `TopNav` class attributes by making navigation class strings single-line; this preserves the existing styles. Confirmed the coordinator advisor page still renders on localhost.
- 29 Sep 2026: Root context file is `AGENTS.md` (renamed from the project summary). Context map and the post-change update rule were added. No application code yet.
- 29 Sep 2026: `documents/` was removed. `courseInfo.pdf` and `report1.xlsx` are gone; their useful content already lives in this file. The requirements workbook is now `docs/REQUIREMENTS.md` (functional, non-functional, curriculum, evaluation seed data). Do not look for `documents/` or the xlsx.
- 29 Sep 2026: Context docs live under `docs/`. `TODO.md` and `REQUIREMENTS.md` moved there from the repo root. `docs/DATABASE.md` describes the MongoDB database. The only collection so far is `courses`.
- 29 Sep 2026: `users` was added to `docs/DATABASE.md`. Student IDs are `xx-xxxxx` (example `64-12345`). Collections so far: `courses`, `users`.
- 29 Sep 2026: `terms` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`.
- 30 Sep 2026: `courseOfferings` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`.
- 30 Sep 2026: `scheduleTemplates` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`.
- 30 Sep 2026: `schedules` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`.
- 30 Sep 2026: `scheduleSwapRequests` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`.
- 30 Sep 2026: `slotChangeRequests` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`, `slotChangeRequests`.
- 30 Sep 2026: `mandatoryCourseRemovalRequests` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`, `slotChangeRequests`, `mandatoryCourseRemovalRequests`.
- 30 Sep 2026: `extraHoursRequests` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`, `slotChangeRequests`, `mandatoryCourseRemovalRequests`, `extraHoursRequests`.
- 30 Sep 2026: `financialRecords` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`, `slotChangeRequests`, `mandatoryCourseRemovalRequests`, `extraHoursRequests`, `financialRecords`.
- 30 Sep 2026: `graduationPlans` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`, `slotChangeRequests`, `mandatoryCourseRemovalRequests`, `extraHoursRequests`, `financialRecords`, `graduationPlans`.
- 30 Sep 2026: `exitExamRequests` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`, `slotChangeRequests`, `mandatoryCourseRemovalRequests`, `extraHoursRequests`, `financialRecords`, `graduationPlans`, `exitExamRequests`.
- 30 Sep 2026: `notifications` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`, `slotChangeRequests`, `mandatoryCourseRemovalRequests`, `extraHoursRequests`, `financialRecords`, `graduationPlans`, `exitExamRequests`, `notifications`.
- 30 Sep 2026: `scheduleActivity` was added to `docs/DATABASE.md`. Collections so far: `courses`, `users`, `terms`, `courseOfferings`, `scheduleTemplates`, `schedules`, `scheduleSwapRequests`, `slotChangeRequests`, `mandatoryCourseRemovalRequests`, `extraHoursRequests`, `financialRecords`, `graduationPlans`, `exitExamRequests`, `notifications`, `scheduleActivity`.
- 30 Sep 2026: Standardized Enums and Formats section added to `docs/DATABASE.md`, defining canonical values and patterns for all user roles, workflow statuses, advising reasons, financial types, request lifecycles, and notification categories.
- 3 Oct 2026: Database connection helper `src/lib/db.ts` created using Mongoose. Implements connection caching across Next.js re-evaluations (`global.mongooseCache`) and configures Node DNS fallback (`dns.setServers(['8.8.8.8', '8.8.4.4'])`) to reliably resolve MongoDB Atlas SRV connection strings on local/campus networks.
- 3 Oct 2026: Updated `docs/DATABASE.md` collection names to snake_case (`course_offerings`, `schedule_templates`, `schedule_swap_requests`, `slot_change_requests`, `mandatory_course_removal_requests`, `extra_hours_requests`, `financial_records`, `graduation_plans`, `exit_exam_requests`, `schedule_activity`) while keeping all document fields in camelCase.
- 3 Oct 2026: Implemented standardized enums and formats in `src/constants/` (`users.ts`, `academic.ts`, `workflows.ts`, `financial.ts`, `notifications.ts`, `index.ts`) using the `as const` array pattern with inferred TypeScript union types. Updated `src/constants/README.md` with guidelines and examples across models, validators, services, and components.
- 3 Oct 2026: Updated `course_offerings` in `docs/DATABASE.md` to include `term` referencing `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `'terms'`) alongside `academicYear` per requirement 22.
- 3 Oct 2026: Standardized cross-collection references across `docs/DATABASE.md` with explicit `mongoose.Schema.Types.ObjectId` fields and refs: `term` in `schedule_templates`, `schedules`, `schedule_swap_requests`, `slot_change_requests`, `mandatory_course_removal_requests`, `extra_hours_requests`, `exit_exam_requests`, `graduation_plans.terms`, and `financial_records`; `advisorId` / `staffId` / `resolvedBy` / `reversedBy` referencing `users._id`; `courseId` in `course_offerings`; `courseOfferingId` in `slot_change_requests`; `requesterScheduleId` and `matchedScheduleId` in `schedule_swap_requests`; `financialRecordId` in `extra_hours_requests`; `exitExamRequestId` in `graduation_plans`; and `scheduleId` in `schedule_activity`.
- 3 Oct 2026: Added explicit `courseId` references (`mongoose.Schema.Types.ObjectId`, ref: `'courses'`) to `exit_exam_requests`, `mandatory_course_removal_requests`, `extra_hours_requests.courses`, and `slot_change_requests`. Removed Category 1 redundant fields (`courses.majors`, `schedule_swap_requests.expiresAt`, `slot_change_requests.componentType`, `graduation_plans.coveredByExitExam`).
- 4 Oct 2026: `sd-website/ARCHITECTURE.md` moved to `docs/ARCHITECTURE.md`. `sd-website/AGENTS.md` and `sd-website/CLAUDE.md` were removed on purpose. Next.js docs for agents live at `node_modules/next/dist/docs/`, pointed to from this file.
- 4 Oct 2026: The Next.js app moved from `sd-website/` to the repository root (`package.json`, `src/`, `public/`, and the Next config). `next.config.ts` sets `agentRules: false` so `next dev` does not rewrite this file. Do not recreate `sd-website/`. The root `README.md` stays the course README.
- 4 Oct 2026: Implemented backend and API for Requirements 22 & 23 (Course Offerings and Slots) in the new root structure. Created `src/types/courseOffering.types.ts`, `src/types/slot.types.ts`, `src/models/CourseOffering.ts` (with subdocuments and pre-save capacity hook), `src/repositories/courseOffering.repository.ts`, `src/services/courseOffering.service.ts` (time ordering, duplicate slot checks, auto-generated slot IDs, offering uniqueness), `src/validators/courseOffering.validator.ts` (Zod schemas), and Next.js Route Handlers (`src/app/api/course-offerings/route.ts` and `src/app/api/course-offerings/[id]/route.ts`). Verified with lint, typegen, TypeScript compiler, and live MongoDB Atlas integration tests.
- 5 Oct 2026: `docs/DESIGN.md` is the UI design system, which outlines the overall design sentiment of the platform.
- 5 Oct 2026: Standardized global color theme and design tokens from `docs/DESIGN.md` in `src/app/globals.css` (Tailwind v4 `@theme` mappings, CSS variables, removed automatic dark mode inversion) and TypeScript constants in `src/constants/design.ts` (COLORS, ROUNDED, SPACING exported via `src/constants/index.ts`). Mandated that agents must use `src/constants/design.ts` (or `@/constants`) and Tailwind tokens instead of using hardcoded colors.
- 5 Oct 2026: Generated visual UI mockups saved to `docs/` (`docs/admin-course-offerings-ui.jpg`, `docs/design-tokens-palette.jpg`, `docs/schedule-screen-ui.jpg`) to serve as design reference for Requirements 22 & 23 and design token usage.
- 5 Oct 2026: Implemented reusable primary creation CTA `CreateSomethingButton` in `src/components/ui/createSomethingButton.tsx` adhering to `button-primary` design tokens (near-black `#181d26`, 12px rounded corners, active press state, loading spinner, and leading icon).
- 5 Oct 2026: Implemented reusable form UI primitives in `src/components/ui/`: `TextField` (text-input specification, hairline border, info-border focus, error state) and `DropDown` (custom animated select, hidden placeholder, keyboard navigation, surface-strong hover states).
- 5 Oct 2026: Implemented `SlotBuilderCard` and `SlotItemCard` in `src/components/course-offerings/` for Requirement 22 course offering and slot configuration, featuring slot type badges (`signaturePeach`, `signatureYellow`, `signatureMint`), GUC standard time slot presets, room inputs, and capacity counters.
- 5 Oct 2026: Extracted shared slot validation and collision detection into `src/utils/slot.utils.ts` (`timeToMinutes`, `isTimeOverlapping`, `validateTimeFormat`, `checkSlotCollisions`). Integrated into both `SlotBuilderCard` (client-side form validation and interactive editing) and `CourseOfferingService` (server-side creation validation) to ensure consistent business rules without leaking backend dependencies into client bundles.
- 5 Oct 2026: Implemented `CreateOfferingCard` in `src/components/course-offerings/createOfferingCard.tsx` covering all Requirement 22 requirements: term & academic year selection, catalogue course lookup, publication status switch, assigned faculty tags, eligible cohort groups (major/semester), embedded slot schedule builder, and submission validation with default `fetch` to `POST /api/course-offerings`.
- 5 Oct 2026: Hardened error handling in course offering routes (`src/app/api/course-offerings/route.ts` and `[id]/route.ts`) to prevent information leakage: unexpected 500 exceptions now log to `console.error` server-side and return generic `"Internal server error"`, while `CreateOfferingCard` sanitizes server errors and cleanly formats validation messages.
- 5 Oct 2026: Wired `CreateOfferingCard` into `src/app/admin/course-offerings/page.tsx` with conditional toggle state (`isCreating`) referencing `docs/admin-course-offerings-ui.jpg`, featuring jitter-free CSS grid-rows collapse/expand transitions and button opacity transforms on open and cancel. Fixed connection caching in `src/lib/db.ts` to clear rejected promises on connection failure.
- 6 Oct 2026: Aligned Course Offerings page and UI primitives strictly with `docs/DESIGN.md`: updated `CreateSomethingButton` to 16px font, 16×24px padding (`px-6 py-4`), 12px radius (`rounded-lg`), min 48px touch target; eliminated all `hover:` classes across UI components per the global no-hover policy; configured Haas Grotesk with documented system fallbacks in `src/app/globals.css` and removed unused Geist imports from `src/app/layout.tsx`; promoted all 12px `text-xs` typography to 14px `text-sm` (body/caption) and button text to 16px `text-base`; scaled down heavy `font-semibold` / `font-bold` weights to `font-normal` / `font-medium` (400-500); replaced reserved `rounded-xs` (2px) on slot badges and presets with `rounded-sm` (6px); removed small decorative signature color accents on slot badges in favor of neutral surfaces; added dedicated semantic error tokens (`--error`, `--error-border`, `--error-surface`) in `globals.css` and `src/constants/design.ts`, replacing incorrect usage of `signature-coral`; added documented 64px `TopNav` in `src/components/navigation/topNav.tsx` integrated in `layout.tsx`; adjusted vertical section spacing in course offerings page to the 40px `py-section` token; removed unsupported card shadows (`shadow-xs` / `shadow-sm`) in favor of flat cards and hairline borders; updated boilerplate page metadata in `layout.tsx` and created `src/app/admin/course-offerings/layout.tsx`.
- 6 Oct 2026: Implemented UI for Requirement 23 on `/admin/course-offerings` referencing `docs/admin-course-offerings-ui.jpg` and `docs/DESIGN.md`. Added academic term filter dropdown with dummy terms in `src/data/mockCourseOfferings.ts` and publication status filter pills; split layout into two side-by-side sections (`OfferingSummaryCard` on the left displaying course code, instructors, cohorts, and capacity with radio selection indicator; `OfferingDetailsCard` on the right displaying full offering details, professors, term, cohorts, capacity metrics, and timetable slots table); connected live fetching to `GET /api/course-offerings?term=...` with automatic fallback to mock data; wired creation callback to update list and select newly created offerings.
- 6 Oct 2026: Implemented Academic History Requirements 54–58 and 61 across frontend, backend, database models, PDF generation, authorization, term-scoped preferences and removals, seed data, and tests. Transcript was subsequently moved to dedicated student/staff pages, and course history gained section tabs plus server-side pagination. See the detailed implementation report above.

- 7 Oct 2026: Completed advisor requirements 11–14 and 50–53 on the Advisers branch. Advisor lookup, membership changes, notification handling, assignment/reassignment, student search/filtering, and detail pages are implemented. Local demo changes are in-memory only; real database writes and email delivery still require working MongoDB and email-provider configuration.

- 7 Oct 2026: UI design-consistency pass across every UI except the placeholder root page; the UIs stay unlinked. Shared primitives were added in `src/components/ui/` (`SecondaryButton`, `IconButton`, `Alert`, `FilterChip`/`ChipGroup`, `StatusBadge`, `EmptyState`) and in `src/components/shared/` (`PageShell`, `PageHeader`, `SectionHeading`, `SignInRequired`), along with the `cx()` helper in `src/utils/classNames.ts` and the `title-lg`/`title-md`/`caption` text tokens (`globals.css`, `TYPOGRAPHY` in `design.ts`). Course Offerings, Academic History, Transcript, Preferences, the advising Schedule workspace, the Advisors/Coordinator workspace, and `TopNav` now use them. Other changes:
  - Advisors no longer has its dark hero, signature-color notices, native selects, or `secondaryButton` class string; `AdvisorSelect` was removed from `advisorUi.tsx`.
  - `TopNav` treats `/advisor` and `/coordinator` as advising portals.
  - `DropDown` ids now come from `useId`, so repeated labels no longer collide.
  - The collapsed create-offering form is `inert`.
  - `CreateSomethingButton` has a single size, and its spinner now spins.

  Do not reintroduce `hover:` utility styles, `text-xs`, hand-rolled buttons/alerts/selects, or `sm:px-6` gutters. The admin course catalogue is the scoped exception for a token-based hover treatment on interactive table rows in `globals.css`. Run `bash .cursor/skills/ui-design-audit/scripts/audit.sh` (expected: 0 findings) and see `.cursor/skills/ui-design-audit/reference.md` for the rules.

- 7 Oct 2026: Implemented Student Schedule requirement 33 on `feature/student-schedule-req33`. Students can select a registered course and view every assigned lecture, tutorial, and lab meeting with its day, full time range, and room. The private API assembles these details from the existing `schedules.assignedSlots` snapshot; no model, collection, endpoint, live record, workflow state, or capacity value was added or mutated. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md) for the exact shared-file changes, API contract, verification, and colleague handoff.

- 7 Oct 2026: The former development Student Schedule preview was moved onto the real `ScheduleService` and `ScheduleRepository`. The redundant preview route was removed on 9 Oct 2026 after protected student, staff, administrator, API, PDF, and seeded-fixture paths were verified. Use the role-owned schedule pages documented in [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md).

- 7 Oct 2026: Normalized the shared `DropDown` list's multiline class attribute to a single line to prevent server/client hydration whitespace differences on Windows; styling and behavior are unchanged.
- 7 Oct 2026: Added administrator academic-term creation at `/admin/terms` and protected `GET`/`POST /api/terms`, with date validation, unique year/season handling, and UTC date-only persistence. Advising and swap deadline dates are inclusive through the end of the Cairo calendar day; existing preference writes now enforce that rule. See `docs/DATABASE.md` and `docs/ARCHITECTURE.md`.
- 8 Oct 2026: Added administrator updates for the six dates of an academic term on `feature/academic-term-creation`. Academic year and season remain immutable; edits are allowed at any time and retroactive deadline changes take effect immediately. See `docs/DATABASE.md` and `docs/ARCHITECTURE.md`.
- 8 Oct 2026: Implemented requirements 18–21 on `feature/course-catalogue-crud` from the updated `main`. Administrator course catalogue CRUD is available at `/admin/courses` and `/api/courses`. Code renames update all structured active and historical references transactionally; course deletion is blocked while referenced. Credit hours are calculated from lecture, tutorial, and lab contact hours; administrators select at least one offering season. Verification: 55 tests, lint, route type generation, TypeScript checking, production build, focused UI audit, and browser CRUD smoke tests passed. See `docs/DATABASE.md` and `docs/ARCHITECTURE.md`.
- 8 Oct 2026: Interim `/admin/courses` refresh changed the card grid into a compact row list with recommended-semester range filters and a details dialog. Superseded by the table and single-semester filter recorded below.
- 8 Oct 2026: Updated `/admin/courses` to a structured course table with code/name, type, recommended majors, and credits; semester filtering now selects one exact recommended semester. Interactive rows have a scoped token-based hover affordance and retain keyboard focus/activation. This is the one documented exception to the global no-hover policy; see `docs/DESIGN.md`, the UI audit reference, and `docs/ARCHITECTURE.md`.
- 8 Oct 2026: The course catalogue table is sorted by each course's earliest recommended semester in ascending order, with course code as the deterministic tie-breaker. This ordering remains applied after search and semester filtering.
- 8 Oct 2026: Connected the Academic Terms page and API to the merged signed-session auth flow: same-origin requests explicitly send session credentials, term lists are not cached, and expired sessions are cleared through the auth logout route. Added route-level tests for signed administrator access and coordinator denial.
- 8 Oct 2026: Redesigned `/admin/terms` as an existing-terms list with separate Create and Edit native-dialog forms. The shared form retains the authenticated POST/PATCH behavior; modal backdrops use the semantic `overlay` token and dialogs reset by mounting per action. See `.cursor/skills/ui-design-audit/reference.md` for the modal and overlay conventions.
- 7 Oct 2026: Requirement 6 Coordinator student list (`/coordinator/students`) aligned with the design system: shared `PageHeader`/`SectionHeading`, the standard table pattern, `Alert`/`EmptyState` for loading, empty, and error states, and the student ID shown under the name as in the Advisors table. New `src/components/shared/workflowStatusBadge.tsx` holds the one label/tone map for workflow statuses and is used by both student tables. `formatCairoDateTime` now prints "6 Oct 2026, 12:15" (no seconds). The page has no mock fallback, so it needs MongoDB and a signed-in Coordinator to show data.
- 8 Oct 2026: Implemented Requirements 25 & 27 (Update & Publish/Unpublish Course Offerings):
  - Layer 1 (`src/types/courseOffering.types.ts`): Added `UpdateSlotInput` and `UpdateCourseOfferingInput`.
  - Layer 2 (`src/validators/courseOffering.validator.ts`): Added `updateSlotSchema` and `updateCourseOfferingSchema` with Zod validation.
  - Layer 3 (`src/repositories/courseOffering.repository.ts`): Added `update(id, data)` triggering Mongoose pre-save slot capacity recalculations.
  - Layer 4 (`src/services/courseOffering.service.ts`): Implemented `updateCourseOffering(id, input)` enforcing slot time orders, timetable/room collision checks, slot capacity floor >= assignedCount (Req 25), preserving assigned slots, and blocking unpublishing when `assignedCount > 0` via `OfferingUnpublishBlockedError` (Req 27).
  - Layer 5 (`src/app/api/course-offerings/[id]/route.ts`): Implemented `PATCH` endpoint handling 400 validation, 404 not found, 409 conflict, and 500 server errors.
  - Layer 6 (`src/components/course-offerings/` & `src/app/admin/course-offerings/page.tsx`): Added "Edit offering" and "Publish" / "Unpublish" toggle buttons on `OfferingDetailsCard`, edit mode and live capacity minimums on `CreateOfferingCard` and `SlotBuilderCard`, locked assigned-slot indicators on `SlotItemCard`, and smooth animated edit panel and status feedback on the admin page.
  - Tests & Verification: Added comprehensive test suite in `tests/courseOfferings.test.ts` (all 30 tests passing), passed ESLint, Next.js route typegen, TypeScript compiler, and `npm run build`.
- 8 Oct 2026: Implemented Login requirements 1–3 on the `logIn` branch.
  - API: `POST /api/auth/login`, `POST /api/auth/logout` (plus `GET`, which clears a dead cookie and redirects to `/login`), `GET /api/auth/me`, `POST /api/auth/password-reset/request`, and `POST /api/auth/password-reset/confirm`, backed by `src/services/auth.service.ts`, `src/validators/auth.validator.ts`, `src/lib/authApi.ts`, `src/lib/mailer.ts` (Nodemailer over Gmail SMTP; without `SMTP_USER`/`SMTP_PASS` development prints the code to the server console), and new `userRepository` reset methods.
  - Sessions: token signing moved to `src/lib/session.ts`; tokens now carry `issuedAt` and `role`, last 8 hours, and `getActorFromSessionToken` rejects inactive accounts and sessions older than `users.passwordChangedAt`.
  - Pages: `/login`, `/forgot-password` (`src/components/auth/`), and `/` now redirects each role to its home from `ROLE_HOME_PATHS` in `src/constants/auth.ts` (normal students see a welcome page until their schedule pages merge). `TopNav` is hidden on the auth pages and Sign Out returns to `/login`.
  - `src/proxy.ts` now requires a session for every page, so pages can no longer be opened signed-out in development. Run `npm run seed:auth` (needs `AUTH_SEED_CONFIRM=auth` and `AUTH_SEED_PASSWORD` in `.env.local`) to give placeholder-hash accounts a real password; `seed-academic-history.mjs` no longer overwrites existing password hashes.
  - Not done here: the Advisors API (`src/app/api/advisors/_http.ts`) still uses its local workspace actor instead of the session, and student pages keep their development demo-student fallback. New role pages should be added to `PROTECTED_PATH_ROLES` and `ROLE_HOME_PATHS`.
  - Verified with `npm test` (10 auth tests), lint, `tsc`, the UI audit, and a browser check of the guard redirect and both auth screens. Login against the live database was not exercised by the agent.
- 8 Oct 2026: Auth screens (`/login`, `/forgot-password`) are a split layout: form on the left, `src/components/auth/authSlides.tsx` on the right (a `signature-forest` panel with a timetable preview and four auto-advancing serif phrases accented in `signature-mustard`, hidden below `lg`). Auth headings use Tailwind's `font-serif`; `TextField` gained an optional `trailing` slot, used for the Show/Hide password toggle. Auth API errors use plain wording; a `MongooseServerSelectionError` returns 503 "We can't reach the university records right now" instead of a generic 500. Note `max-w-md` resolves to 16px in this Tailwind theme, so use explicit `max-w-[...]` widths.
- 7 Oct 2026: Added the `backend-design-audit` skill in `.cursor/skills/backend-design-audit/`. Its `reference.md` separates rules taken from `docs/ARCHITECTURE.md` and `docs/DATABASE.md` from repo majority conventions that the docs don't cover: the `{ success: true, data }` envelope, `NextResponse.json`, `details` for validation errors, camelCase `<feature>.<layer>.ts` files, and class + singleton services and repositories. The first scan reported 73 leads and no code was changed.
- 8 Oct 2026: Merged Login into `main` and connected the Student Schedule login handoff. Requirement 34 subsequently moved the adapter to `src/lib/scheduleSession.ts`; `getScheduleViewer(request)` now uses the shared `getAuthenticatedActor(request)`, which validates the signed `guc_session` and re-reads the account. Normal students land on `/student/schedule`, `/students/*` is limited to advisors, coordinators, and administrators in `PROTECTED_PATH_ROLES`, and auth routes map `DatabaseConnectionError` to the 503 message.
- 8 Oct 2026: Added `npm run create-user` (`scripts/create-user.mjs`), an interactive developer tool that inserts one account into `users` with a bcrypt password, the role-matching GUC email domain, and the student fields for student roles. It is not a sign-up feature; the app still has none. It was syntax-checked only and has not been run against the database.
- 8 Oct 2026: Imported 65 uniquely coded MET/DMET curriculum courses into the configured MongoDB from `src/data/metDmetCurriculum.ts` using the guarded `npm run import:curriculum` batch loader. It validates all rows before a transaction, upserts by unique course code, and verifies saved values. Credit hours equal the contact-hour sum; unspecified offering seasons remain empty. Language courses have tutorial-only hours, all seasons, sequential prerequisites, and a semesters-1–4 recommendation range. Fixed the academic-history demo seed so it no longer overwrites catalogue hours/placements with fabricated values, and aligned the academic-history mock catalogue metadata while removing fake elective course codes. The sheet’s DMET 502 total conflict is reported; its stored total is calculated as 6 from the contact-hour components. Requirement 128’s administrator CSV upload was still separate and unimplemented at this point; the 9 Oct acceptance entry above supersedes that state. See `docs/REQUIREMENTS.md`, `docs/DATABASE.md`, and `docs/ARCHITECTURE.md`.
- 8 Oct 2026: Fixed Atlas course updates by enumerating collection names with an empty listCollections filter and filtering locally, avoiding Atlas's unsupported `$in` handling for the `name` filter. Catalogue credit hours now equal lecture + tutorial + lab hours, are calculated in the form, validated by the API, and enforced by the model. Reimported and verified all 65 curriculum courses with calculated credit hours.
- 8 Oct 2026: Sign-out and password-reset email hardening on `logIn`.
  - Sign Out (`TopNav`) now does a full page load to `/login` and falls back to `GET /api/auth/logout` if the request fails. `TopNav` also calls `GET /api/auth/me` whenever a page loads or is restored and sends a rejected session (signed out, deactivated, password reset, deleted account) through `/api/auth/logout`, because browsers can show a stored page on Back without asking the server. The root layout sets `dynamic = "force-dynamic"`; do not remove it or make protected pages static.
  - Email: `SMTP_PASS` may be pasted with Gmail's spaces, a failed send returns 503 "We couldn't send the code to your email right now" and logs the cause (`describeMailError`), and in development the reset screen says when SMTP is not configured and the code went to the terminal. `npm run test-email -- you@example.com` checks Gmail delivery on its own. Real delivery still needs `SMTP_USER` and `SMTP_PASS` in `.env.local`; it has not been exercised with real credentials.
  - Tests: `tests/authGuard.test.ts` covers the page guard for all five roles, cross-portal redirects, logout, the session check, and the reset email. Sign Out was also clicked in the browser from each role's home page.
   - Known gap, not fixed here: `/api/course-offerings` (GET, POST, and `[id]`) and `/api/workflow-test` have no session check.
- 8 Oct 2026: Implemented Student Schedule requirement 34. Normal students now receive only other published same-term standard groups whose unique course-code set exactly matches their registered subjects, and can inspect each group's complete weekly timetable. The existing reader consumes the shared requirement 1 authenticated actor. Added the documented `schedule_templates` model/read path, focused tests, design-audit alignment, and a detailed shared-file/handoff record in [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md). No swap mutation or database writes were added.
- 8 Oct 2026: Audited Student Schedule requirements 31–34 after Login reached `main`. An exact Login-shaped signed cookie passed the live schedule endpoint. The audit linked Schedule in student navigation, made the advising Schedule Workspace render the real staff reader beside preferences, removed the preview's session bypass, aligned schedule model registration and file naming with backend rules, removed the duplicate User email-index declaration exposed by live verification, and added persistent requirements 31–33 service tests. Atlas still needs a second compatible published group to demonstrate requirement 34's positive live-data path. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md).
## Advisor and Coordinator updates — 8 Oct 2026

Updated requirements 11–14 and 50–53:

- Coordinator advisor search automatically matches partial names or GUC emails and displays the advisor’s full name.
- Each result has an Add advisor or Remove advisor button with loading and success feedback.
- Removed advisors appear in red in student lists and details, with an “Advisor removed” badge. Previous activity and assignments are preserved.
- Coordinators can assign/reassign advisors from student details while preserving assignment history, schedules, requests, and plans.
- Advisors can view and search all advising students, including those assigned to other advisors.
- Combined filters apply automatically and can be cleared. “My assigned students” uses the signed-in advisor.
- Advising APIs now use the authenticated user and real MongoDB instead of a local workspace identity.
- Advisor and coordinator student details share the same view; assignment controls remain coordinator-only.
- Student tables display academic term, schedule status, pending requests, workflow status, blocking step, and last update.
- Student details show one Schedule and requests card per academic term, newest first, containing that term’s schedule/workflow statuses, pending requests, blocking step, and last update.
- Filters default to the current academic term, with another term selectable.
- Schedule and workflow statuses share consistent badge colors.
- Dropdown options are alphabetical; numeric options retain natural order.
- Desktop student tables fit all columns across the page; smaller screens retain horizontal scrolling.

### Requirement 13 exception

- Added advisor-profile membership notifications for being added or removed.
- Coordinator notification history shows the latest three notifications, with expand/collapse controls.
- The “Sent” badge refers to the in-app notification appearing in the advisor’s profile.
- Actual email delivery remains unverified; in-app notifications alone do not fulfill the original email requirement.

### Development data and setup

- Created one coordinator, three advisors, and six advising-student test accounts.
- Added nine linked test schedules across two terms and three pending-request examples: mandatory removal, slot change, and extra hours.
- Test schedules use the clearly fictional DEMO 701 course and linked offerings.
- Installed missing dependencies and configured SESSION_SECRET locally.
- Subsequent feature changes did not modify passwords or password-reset behavior.

### Verification

- Latest full automated run: 74 tests passed.
- TypeScript and relevant ESLint checks passed.
- Real MongoDB term, schedule-status, and pending-request filtering was verified.
- Production build passed before the latest UI additions.
- Final browser walkthrough and live preservation checks after removal/reassignment remain outstanding.

Implementation details are documented in docs/ARCHITECTURE.md and docs/DATABASE.md.

## Profile final verification — 9 October 2026

- Completed the user-authorized final testing stage for requirements 4, 15, 5 and 89. Added notification/wallet tests and guarded local-MongoDB persistence tests. Default suite: 187 pass / 1 opt-in skip; persistence: 6 pass; production HTTP: 205 assertions pass; lint/build and browser flows pass. The separate legacy advisor suite still has its 10 pre-existing failures.
- Fixed material sub-piastre amounts being accepted at very large values in normalizeWalletAmount; regression tests cover the boundary. Notification updates use returnDocument: "after" instead of deprecated new: true.
- Team Atlas connectivity now succeeds; preflight was read-only. All mutations, index tests and fictional login fixtures used isolated local MongoDB. Do not present temporary preview credentials as real team logins or seed the shared DB to fill empty feeds/wallets.
- Read docs/PROFILE-VERIFICATION.md for reproduction and integration handoffs. Event producers, atomic financial writers/index provisioning and the final evaluation-data walkthrough remain with their owners. No new feature was started; changes remain uncommitted for the user's review.

## Notification delivery fix — 9 October 2026

- User testing exposed a real cross-account integration gap: coordinator membership/assignment events were absent from notifications. The initial feed/publisher verification did not exercise this path. New events now publish in the existing advisor transaction, keyed by membership/audit event ID; student/new/previous advisor recipients are mapped in advisingNotification.utils.ts. A publication failure rolls back the domain change and every notification.
- Notifications now refresh every 10 seconds while visible and on focus/reconnect, preserving filters/read state and rejecting stale pre-mutation responses. Shared sameOrigin.ts makes advising mutations work with real browser/LAN Host headers while rejecting foreign/cross-site origins.
- Verified 189 default tests (2 opt-in skips), 10 replica-set persistence tests, production build/lint, and live browser auto-reception from coordinator API actions. Test databases were isolated; shared Atlas inspection was read-only. Existing historical events were not backfilled. See docs/NOTIFICATIONS.md before retesting or extending producers. No new feature or commit was started.
- 9 Oct 2026: Second UI design-consistency pass on `fix/ui-design-audit-findings`, covering every UI including Login, Profile, Notifications and Wallet. Changes:
  - Primitives no longer have hover styles; danger buttons are solid tokens. `TextField` ids come from `useId` and its errors are linked to the input. New primitives: `ui/passwordToggle` and `ui/selectableTile`.
  - `shared/slotTypeBadge` is now a neutral `StatusBadge` everywhere. `@/utils/format.utils` (`formatCairoDateTime`, `formatCairoDate`, `humanizeLabel`, `formatSeason`) is the one place for dates and enum labels.
  - Login keeps its split layout, but the dark forest panel, serif type and mustard accents were replaced by a light `surface-soft` panel; the carousel has 44px dots, a Pause control, and no autoplay under reduced motion.
  - The Assign group dialog is a native `<dialog>`. `/coordinator/students` is titled "Students", has client-side pagination, no longer embeds advisor membership (that lives on `/coordinator/advisors`), and its table scrolls instead of crushing at 1280px.
  - The Course Offerings and Schedule Templates mock and fake-term fallbacks were removed. Academic History pages show a role-aware message to non-advising students, start in a loading state, and show the demo notice only when mock data is actually used. `ReadOnlyPreferences` now lives in `staffPreferencesPanel.tsx`.
  - `TopNav` keeps the viewer's own links when a student's context links are added, and Sign out has a pending state.
  - Saturday is a valid slot day (`docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN.md`).

  The `ui-design-audit` skill now prefers fast, cheap subagents (Haiku 5.5 for audits), recognises full signature cards, and flags off-token text sizes and serif type. `bash .cursor/skills/ui-design-audit/scripts/audit.sh` should report 0.
- 9 Oct 2026: Final Haiku 5.5 audit follow-up on `fix/ui-design-audit-findings`:
  - New primitive `ui/disclosureButton` (expandable card headers), and `SectionHeading` gained `level="h3"`.
  - The transcript shows an empty state when a student has no completed courses.
  - The admin catalogue and terms errors have Retry, blocked deletes explain why in visible text, and term date labels share `src/components/admin/termDateFields.ts`.
  - The Assign group dialog has loading and Retry states. Student-type labels come from `src/components/students/studentTypeLabels.ts`.
  - The schedule template offerings panel shows loading and errors honestly. `useStudentSchedule` keeps the last data during background refetches (`isRefreshing`), so window focus no longer blanks the timetable.
  - Nav, portal, role and tab-title copy is sentence case.

  The scan reports 0. Lint, typecheck, 158 tests and the build pass.
- 10 Oct 2026: QA fixes on `fix/qa-issues-oct-10`:
  - **Security:** the transcript API spread Mongoose subdocuments, which leaked the whole user record (including `passwordHash`) and crashed the transcript PDF on `padEnd`. Completed attempts are now copied field by field in `academicHistory.utils.ts`.
  - **Demo data:** all demo and mock data is gone; incomplete records show a clear message instead.
  - **Login:** the panel is a cream surface with a colorful week card whose next class is a coral meeting card. Pause/Play was removed.
  - **Student directory:** `/admin/students` and `/coordinator/students` share `src/components/students/studentDirectoryTable.tsx`, a 7-column table that fits 1280px without scrolling. `advisorWorkspace.tsx` still uses the `student-directory-table` wrap-anywhere CSS.
  - **Course catalogue:** `FACULTIES` gained DMET. Course offering seasons are `COURSE_OFFERING_SEASONS` (Winter, Spring, Summer round 1, Summer round 2); the model still accepts the legacy `Summer` and shows it as both rounds. Term seasons are unchanged.
  - **Shared `DropDown`:** gained a `searchable` panel; Course code uses it.
  - **Terms:** dates are `DD/MM/YYYY` text fields.
  - **Offerings:** Edit and Delete moved to the bottom of the expanded card, and "Collapse details" was removed.
  - **Schedule templates:** they can be deleted (`DELETE /api/schedule-templates/[id]`), which is blocked while in use.
- 11 Oct 2026: QA report fixes on `fix/qa-report-findings`:
  - **Sign-out** revokes sessions server-side (`users.sessionsRevokedAt`; tokens issued at or before it are rejected, so signing out ends the user's sessions on every device). Forgot-password validates in the browser.
  - **Removed advisors** (`inAdvisingSystem !== true`) are denied by the advisor, academic-history and schedule services, but can still sign in and see profile and notifications.
  - **The `/coordinator` prefix is coordinator-only**; administrators use `/admin/students`, whose advising-student details reuse the advising view read-only.
  - **Coordinators can read published course offerings** (template builder); drafts and all offering writes stay admin-only.
  - **Course, term, offering and assign-group routes** now authorize before validating the body.
  - **Same-group reassignment with unchanged slots** returns 409.
  - **CSV import errors** are plain English.
  - **Offering and template pages** default to the current term (`pickDefaultTerm` in `src/utils/termDates.ts`).
  - **Preferences responses** include `termLabel`; a preferred group's course code is optional.
  - **The staff preferences panel** shows even when the student has no schedule.
  - **Profile** shows "Student type".
