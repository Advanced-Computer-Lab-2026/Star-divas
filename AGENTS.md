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
| `.cursor/skills/ui-design-audit/` | UI consistency audit: `SKILL.md` workflow, `reference.md` rules and shared primitives, `scripts/audit.sh` drift scan. Use it before and after UI work |
| `.cursor/skills/backend-design-audit/` | Backend consistency audit against `docs/ARCHITECTURE.md` and `docs/DATABASE.md`: `SKILL.md` workflow, `reference.md` layer rules, API contract conventions and feature slice map, `scripts/audit.sh` drift scan. Use it before and after backend work |

Before implementing significant application functionality, read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the existing project specification Markdown files. Follow the documented layer boundaries when deciding where new code belongs.

When writing UI components or styles, agents must use `src/constants/design.ts` (or `@/constants`) and the Tailwind CSS tokens from `src/app/globals.css` instead of hardcoding hex colors or styling values.

## After you change the repo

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
  - Academic History falls back to `src/data/mockAcademicHistory.ts`.
  - Advisors runs in-memory with `ADVISOR_DEMO_MODE=1`.
  - Course Offerings falls back to `src/data/mockCourseOfferings.ts`.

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
- Added guarded, idempotent-style seed support in `scripts/seed-academic-history.mjs` for ten advising students, relevant catalogue rows, staff, open/past terms, multi-year and makeup transcripts, preferences, failed/unattended records, and an approved removal. Running it requires both `MONGODB_URI` and `ACADEMIC_SEED_CONFIRM=academic-history`.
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

- 8 Oct 2026: Coordinator Recent membership notifications now shows the three newest loaded events by default, with an accessible Show all notifications/Show less toggle when more than three exist. Expanding shows the remaining events returned by the existing latest-50 endpoint; no records, status, or delivery behavior changed.

- 8 Oct 2026: Schedule-status badges now use the shared WorkflowStatusBadge color/label map in advising lists and Schedule and requests details, matching the coordinator list. Coordinator general profile statuses use the same badges as well. Processed is success green, readyForStudentReview/reopened are info blue, and draft keeps the shared default tone. Status values and behavior are unchanged.

- 8 Oct 2026: Fixed coordinator list/details crashes when an older response lacks `pendingRequestTypes`; both now treat missing request arrays as None using optional access. Current API still supplies arrays. Other new display fields already guard missing values.

- 8 Oct 2026: Removed the reassign instruction from removed-advisor badges in the advisor student list; advisors see Advisor removed, while the coordinator management list retains Advisor removed — reassign. Red styling and coordinator-only assignment controls remain unchanged.

- 8 Oct 2026: Removed the duplicate exact-email advisor result card and standalone membership button at the user's request. Coordinator advisor search now has one partial-name/email results list with full names, membership badges, and per-row Add/Remove controls. Removed the redundant exact-lookup client request/state; the backend email lookup remains available. Membership behavior, feedback, notifications, and passwords are preserved.

- 8 Oct 2026: Advisor search/directory results now show the stored full name prominently on its own line with the email beneath it. Partial name/email search and per-advisor Add/Remove controls are preserved.

- 8 Oct 2026: Shared `DropDown` now sorts every option list by its visible English label, case-insensitively with natural numeric ordering (semester 2 before 10). Empty-value All/Choose options remain first. Sorting copies normalized options so caller arrays and selected values are preserved; this applies across all shared dropdown consumers.

- 8 Oct 2026: Changed the coordinator membership-notification badge from Recorded to Sent at the user's request; its tooltip clarifies Sent to the advisor's profile. This is in-app notification wording only; backend email delivery status remains unchanged.

- 8 Oct 2026: Coordinator recent-notification UI now presents persisted membership events with a Recorded success badge and Cairo timestamp instead of pending email delivery status. The section is named Recent membership notifications. Backend email delivery statuses remain accurate and are not rewritten to sent; in-app recording is distinct from email delivery.

- 8 Oct 2026: At the user's request, removed coordinator-facing email configuration warnings, provider-error details, and Retry email buttons from `AdvisorWorkspace`. Membership success messages now describe only the saved membership change. Recent email status/history, advisor membership notifications, backend outbox, and delivery implementation remain; hiding these controls does not mark emails sent or fulfill actual delivery.

- 8 Oct 2026: Coordinator advisor search now instantly filters the authenticated advisor directory by case-insensitive partial name or email, so a full email is no longer required for results. Each matching row retains its Add/Remove action and feedback. Clearing search restores all rows; complete staff emails still retain automatic exact lookup. Passwords and membership persistence are unchanged.

- 8 Oct 2026: Added Add advisor/Remove advisor actions beside every coordinator advisor-directory row, using the existing membership API and preserving automatic email lookup and its controls. Row buttons show pending/success feedback and immediately reflect the returned membership status. Inactive accounts cannot be added; concurrent actions are disabled. Existing audit history and email behavior remain unchanged.

- 8 Oct 2026: Coordinator advisor email lookup now runs automatically 350ms after a complete valid staff email is typed; removed Find advisor button as requested. Lookup requests are aborted and version-checked on input changes, old results/errors clear immediately, and typing stays available while searching. Add/remove remains explicit and requires a resolved advisor; password and email-delivery behavior is unchanged.

- 8 Oct 2026: Added visible action feedback to advising controls: assignment shows Saving… then Saved plus an Assignment saved success badge (reset when selection changes); advisor lookup shows Finding…/Advisor found; membership shows Adding…/Removing… then Advisor added/removed with a success badge for 2.5 seconds before restoring the inverse action. Success appears only after successful API responses. Existing actions, passwords, and notification delivery are unchanged.

- 8 Oct 2026: Restored and audited requirements 11–12, 14, and 50–53 on `Advisors`: advising APIs now use the actual signed-in actor and MongoDB instead of a local workspace identity; coordinator Open student uses the full shared advising details with assignment/history controls, matching advisor academic details. Normal-student/admin directory profiles remain separate. Workflow fields are calculated from term-scoped schedule/request snapshots, automatic filters remain intact, and coordinator links stay within their portal. See `docs/ARCHITECTURE.md`. Passwords and requirement 13 notification/email behavior were not changed.

- 8 Oct 2026: Advising-student search and dropdown filters now apply immediately without an Apply filters button, resetting pagination on changes. Added a `membershipOnly` mode to shared `AdvisorWorkspace` and restored its advisor email lookup/add/remove section directly on `/coordinator/students` for signed-in coordinators; administrators retain the student directory without coordinator membership controls. `/coordinator/advisors` continues to provide the full management workspace.

- 8 Oct 2026: Added the missing assigned-Advisor dropdown required by requirement 8 to `/coordinator/students`, using the existing `assignedAdvisorId` API filter. Options are captured from the unfiltered authenticated directory and retained while filters change; only advisors assigned to directory students appear.

- 8 Oct 2026: Compared coordinator/advisor lists with requirements 6–8 and 50–52. `/coordinator/advisors` and `/advisor/students` already share `AdvisorWorkspace`; coordinator membership controls remain role-specific. Fixed the coordinator workspace link to `/coordinator/students`, restricted the Local demo identity line to actual demo mode, and aligned shared advising-table columns, advisor email display, filter-grid spacing, and table sizing with the all-students directory. Role-specific required filters and advising pagination remain intact.

- 8 Oct 2026: Workflow status options on `/coordinator/students` now use the shared `workflowStatusLabel` exported from `workflowStatusBadge.tsx`, matching the table's spaced, sentence-case labels. API filter values remain canonical camelCase.

- 8 Oct 2026: Implemented Student Schedule requirement 49 on `feature/student-schedule-req49`. Normal and Advising Students can download only their own processed schedule as a server-generated PDF through `GET /api/schedules/weekly/pdf`; the endpoint reuses the shared signed-session actor, service authorization, repository, and real MongoDB path from requirements 31-34. Review-ready schedules and staff downloads are rejected, responses are private/no-store, and the Student Schedule header shows the shared download control only when allowed. No database schema, record, dependency, global style, or weekly response changed. Exact shared-file changes and verification are in `docs/STUDENT-SCHEDULE.md`.
- 8 Oct 2026: Changed the Blocking step filter on `/coordinator/students` from a text field to the shared `DropDown`, with All blocking steps and the nine actions currently emitted by `src/services/student-workflow.ts`. Existing query filtering and Clear filters behavior are retained. Keep dropdown options aligned if workflow action wording changes.

- 8 Oct 2026: Fixed local login session creation by configuring a random 32-byte `SESSION_SECRET` in git-ignored `.env.local`. Keep this setting alongside `MONGODB_URI`; it signs session cookies and is not a user password. Restart the dev server after configuration changes.

- 8 Oct 2026: Created and verified ten development accounts in the configured MongoDB with `scripts/create-dev-accounts.mjs`: `demo.coordinator@guc.edu.eg`, `demo.advisor1`–`demo.advisor3` at `guc.edu.eg`, and `demo.student1`–`demo.student6` at `student.guc.edu.eg` (IDs `99-91001`–`99-91006`). Advisors start in the advising system; students are unassigned transfer advising students with empty academic records, semester 7, three CS and three DMET. No emails were sent. The script reads `MONGODB_URI` and `AUTH_SEED_PASSWORD`, preserves existing accounts, and verifies new password hashes. Run explicitly with `node --env-file=.env.local scripts/create-dev-accounts.mjs`; passwords are not recorded in repository context.

- 8 Oct 2026: Reinstalled dependencies after Login failed to compile because the local `node_modules` lacked `bcryptjs`; npm refreshed `package-lock.json`. Verified bcrypt import, hashing, and comparison. After pulling dependency changes, run `npm.cmd install` and restart the dev server. The auth seed requires a password of at least eight characters containing a letter and a number; `Nour` does not satisfy it. No account passwords or database records were changed.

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

  Do not reintroduce `hover:` styles, `text-xs`, hand-rolled buttons/alerts/selects, or `sm:px-6` gutters. Run `bash .cursor/skills/ui-design-audit/scripts/audit.sh` (expected: 0 findings) and see `.cursor/skills/ui-design-audit/reference.md` for the rules.

- 7 Oct 2026: Implemented Student Schedule requirement 33 on `feature/student-schedule-req33`. Students can select a registered course and view every assigned lecture, tutorial, and lab meeting with its day, full time range, and room. The private API assembles these details from the existing `schedules.assignedSlots` snapshot; no model, collection, endpoint, live record, workflow state, or capacity value was added or mutated. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md) for the exact shared-file changes, API contract, verification, and colleague handoff.

- 7 Oct 2026: The development Student Schedule preview now reads through the real `ScheduleService` and `ScheduleRepository` instead of using in-page fixtures. Atlas contains one linked fictional user, term, three courses, three published offerings, one group template, and one processed six-meeting schedule. The one-time seed script and JSON input were removed after successful insertion and repeat verification; the preview retains only the stable student/term identifiers it needs. Open `/student/schedule/preview` under `npm.cmd run dev`. The protected schedule endpoint still requires requirement 1 authentication. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md#database-backed-development-preview) for identifiers, boundaries, and verification.

- 7 Oct 2026: Normalized the shared `DropDown` list's multiline class attribute to a single line to prevent server/client hydration whitespace differences on Windows; styling and behavior are unchanged.
- 7 Oct 2026: Added administrator academic-term creation at `/admin/terms` and protected `GET`/`POST /api/terms`, with date validation, unique year/season handling, and UTC date-only persistence. Advising and swap deadline dates are inclusive through the end of the Cairo calendar day; existing preference writes now enforce that rule. See `docs/DATABASE.md` and `docs/ARCHITECTURE.md`.
- 8 Oct 2026: Added administrator updates for the six dates of an academic term on `feature/academic-term-creation`. Academic year and season remain immutable; edits are allowed at any time and retroactive deadline changes take effect immediately. See `docs/DATABASE.md` and `docs/ARCHITECTURE.md`.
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
- 8 Oct 2026: Sign-out and password-reset email hardening on `logIn`.
  - Sign Out (`TopNav`) now does a full page load to `/login` and falls back to `GET /api/auth/logout` if the request fails. `TopNav` also calls `GET /api/auth/me` whenever a page loads or is restored and sends a rejected session (signed out, deactivated, password reset, deleted account) through `/api/auth/logout`, because browsers can show a stored page on Back without asking the server. The root layout sets `dynamic = "force-dynamic"`; do not remove it or make protected pages static.
  - Email: `SMTP_PASS` may be pasted with Gmail's spaces, a failed send returns 503 "We couldn't send the code to your email right now" and logs the cause (`describeMailError`), and in development the reset screen says when SMTP is not configured and the code went to the terminal. `npm run test-email -- you@example.com` checks Gmail delivery on its own. Real delivery still needs `SMTP_USER` and `SMTP_PASS` in `.env.local`; it has not been exercised with real credentials.
  - Tests: `tests/authGuard.test.ts` covers the page guard for all five roles, cross-portal redirects, logout, the session check, and the reset email. Sign Out was also clicked in the browser from each role's home page.
   - Known gap, not fixed here: `/api/course-offerings` (GET, POST, and `[id]`) and `/api/workflow-test` have no session check.
- 8 Oct 2026: Implemented Student Schedule requirement 34. Normal students now receive only other published same-term standard groups whose unique course-code set exactly matches their registered subjects, and can inspect each group's complete weekly timetable. The existing reader consumes the shared requirement 1 authenticated actor. Added the documented `schedule_templates` model/read path, focused tests, design-audit alignment, and a detailed shared-file/handoff record in [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md). No swap mutation or database writes were added.
- 8 Oct 2026: Audited Student Schedule requirements 31–34 after Login reached `main`. An exact Login-shaped signed cookie passed the live schedule endpoint. The audit linked Schedule in student navigation, made the advising Schedule Workspace render the real staff reader beside preferences, removed the preview's session bypass, aligned schedule model registration and file naming with backend rules, removed the duplicate User email-index declaration exposed by live verification, and added persistent requirements 31–33 service tests. Atlas still needs a second compatible published group to demonstrate requirement 34's positive live-data path. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md).
