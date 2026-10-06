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

## Recent context

- 7 Oct 2026: Scoped work to requirements 11–14 and 50–53. Advisor notification-status fetch errors now appear in the coordinator UI, and in-memory demo advisor references stay consistent after reassignment/removal. Added coordinator-demo coverage for advisor lookup, required directory fields, search by ID/name/email, combined filters, membership changes, and reassignment history preservation. Real database writes and email delivery remain unverified because Atlas/provider access is unavailable.
- 6 Oct 2026: Added member 6 advisor pages, models, validators, repositories, services, email support, API routes and tests. Screens are connected for direct localhost development access without login, as requested. See Advisor implementation context below for current setup and verification. The configured Atlas connection currently fails; actual email delivery needs provider configuration.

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

## Advisor implementation context

Owner: TODO member 6. Requirements 11–14 and 50–53, 16 marks, Sprint 1.

### Current additions — 6 October 2026

- The coordinator advisor membership action is now visible before lookup; it remains disabled until an existing advisor is found by GUC email, then adds or removes that advisor as appropriate. The instructions explain this flow.
- An opt-in coordinator test workspace is available by setting `ADVISOR_DEMO_MODE=1` in root `.env.local` and restarting `npm.cmd run dev`. It uses the fixed in-memory demo coordinator, advisors, terms, and students in `src/repositories/advisor-demo.repository.ts`; assignment and membership changes last only until the dev server restarts. API access still requires development mode and localhost. Demo requests bypass MongoDB and never send email; `ADVISOR_DEMO_MODE=0` (the `.env.example` default) keeps the existing database-backed workspace.
- `src/models/User.ts`: Mongoose model for the existing `users` collection. Includes account and academic fields, advisor membership, current assignment, timestamped assignment history, and `advisorRevision` (numeric concurrency counter, default 0). Password hashes and reset OTPs are excluded from ordinary queries. Coordinate shared model changes with login/profile owners.
- `src/models/AdvisorEmail.ts`: durable `advisor_emails` outbox collection with `advisorId`, `recipientEmail`, `recipientName`, `added`, `staffId`, delivery `status` (`pending`, `sending`, `sent`), `attempts`, `lockedAt`, `providerId`, `lastError`, timestamps and a status/date index.
- `src/types/advisor.types.ts`: shared advisor/actor, student directory/detail, pagination and academic-term contracts.
- `src/validators/advisor.validator.ts`: GUC staff-email normalization/validation, membership and assignment inputs, student and outbox IDs, bounded pagination and combined directory filters. Schedule/request filtering requires a selected term. Uses the existing constants and canonical student-ID regex.
- `src/repositories/advisor.repository.ts`: existing active workspace-user lookup, advisor email lookup/listing, academic-term options, projected student details with populated advisor history, all-advising-student search/filter/pagination, transactional membership changes with email creation, transactional assignment/reassignment with activity records, and email claiming/status updates. Local workspaces use the first eligible existing user sorted by name and ID; advisor users must also belong to the advising system. No users are generated.
- Membership changes preserve accounts and prior schedules, requests, plans and activity. Student assignments to an advisor outside the advising system remain visible for deliberate coordinator reassignment. Reassignment closes open history entries and appends the new advisor without changing academic or workflow data. Assignment touches the advisor revision to serialize against concurrent membership changes. Mutations require MongoDB transaction support (Atlas or another replica set).
- Student-level assignment and membership activity entries in `schedule_activity` use `scheduleId: null`, advisor references and staff snapshots. Assignment entries include `previousAdvisorId`. Audit consumers must support these student-level records.
- Directory search covers all advising students and treats search text literally. Combined filters intersect results. Pending extra-hours uses `coordinatorDecision: pending`; other request types use `status: pending`. Graduation-plan review uses `status: submitted` and `terms.term`. Schedule/request filters are scoped to the selected term. Workflow status reflects the workflow owner's persisted calculation and is read-only.
- `src/services/advisor.service.ts` and `src/services/advisor.errors.ts`: advisor feature workflows, existing workspace-user selection, coordinator-only mutations/email administration, advisor/coordinator read permissions and controlled errors. Membership changes commit with a durable notification email; missing provider configuration or transient delivery failures leave the notification pending for retry, without blocking membership updates or claiming successful delivery.
- `src/lib/advisor-email.ts`: Resend HTTP email delivery with event-based idempotency headers and a 15-second timeout. Provider acceptance is distinct from inbox delivery; idempotency retention is finite. References: https://resend.com/docs/api-reference/emails/send-email and https://resend.com/changelog/idempotency-keys.
- `src/app/api/advisors/_http.ts`: shared HTTP/error handling for the explicitly requested direct-page development demo. Only runs with NODE_ENV=development through localhost/127.0.0.1/::1; production access is denied. Validates the advisor/coordinator workspace header and mutation origin, obtains a real existing workspace user through the service, and sends uncached JSON. Missing database configuration and Atlas connection failures have clear responses. There are no login pages, session cookies, token signing or authentication implementation.
- API routes: `src/app/api/advisors/route.ts` (GET options/email lookup, PATCH membership); `src/app/api/advising-students/route.ts` (GET directory); `src/app/api/advising-students/[studentId]/route.ts` (GET details, PATCH assignment); `src/app/api/advisors/emails/route.ts` (GET recent notifications); `src/app/api/advisors/emails/[id]/route.ts` (POST retry). Routes validate inputs and call the existing services.
- `src/components/advisors/advisorUi.tsx`: labeled select, response/error helper, readable status labels and secondary-button styling using existing design tokens. API requests identify the local workspace from the page path/query; actual server errors, including unknown advisor/student results, are displayed.
- `src/components/advisors/advisorWorkspace.tsx`: connected advisor-management controls, advisor directory, notification status/retry controls, all-student search, combinable/clearable filters, My assigned students, term selection, pagination, loading/error/empty states and student links. Uses existing TextField/CreateSomethingButton and Tailwind design tokens. Displays the existing account used for the local demo. Coordinator student links preserve workspace context for assignment controls. Membership lookup input is disabled during mutations. Email-status load failures are shown; assignments to advisors outside the system are flagged; workflow dates use Africa/Cairo.
- `src/components/advisors/advisingStudentDetails.tsx`: academic/advising overview, coordinator assignment form, academic course lists/completed attempts and advisor history.
- Pages: `src/app/coordinator/advisors/page.tsx`, `src/app/advisor/students/page.tsx`, and `src/app/advisor/students/[studentId]/page.tsx`.
- `.env.example`: database and advisor email configuration placeholders only. Email support requires `RESEND_API_KEY` and a verified `ADVISOR_EMAIL_FROM` sender. Root `.env.local` (gitignored) contains a copy of the existing legacy local configuration so the root app can find its existing URI. No credentials were printed or added to tracked files.
- `tests/register-typescript.cjs`: test-process loader using the installed TypeScript compiler and project import alias. `tests/advisors.test.cjs`: mocked tests for advisor input rules, roles, all-student visibility, combined filters, history preservation, membership behavior and email handling. `tests/advisor-demo.test.cjs` covers the coordinator's isolated fixture workflow and directory search/filter behavior. A dummy test URI permits importing the existing DB helper without connecting. `tests/advisors-http.test.mjs`: one HTTP test checking all three page shells, enabled with `ADVISOR_TEST_BASE_URL`.
- `tests/advisors-api.test.cjs`: eight tests for production/non-local/cross-origin denial, options, advisor lookup, membership, directory query validation, assignment routing and student not-found responses. `tests/advisors-live-read.test.cjs`: opt-in read-only check of existing workspace accounts, directory search and student details; model auto-create/indexing is disabled. Enable with ADVISOR_TEST_LIVE_READS=1 and the existing environment file. This check does not seed or mutate records.

### Current status and verification

Latest verification on 7 October 2026: 21 advisor/service/API/demo tests passed, repository-wide ESLint, Next.js route type generation and full TypeScript checking passed. The page-shell HTTP test is available against localhost:3000. The network-enabled, read-only Atlas test previously failed with MongooseServerSelectionError (ReplicaSetNoPrimary). Real database mutations and email delivery remain unverified; no records were changed and no emails were sent during the scoped verification.

The pages are connected to backend HTTP routes for direct local development access, as requested. Run `npm.cmd run dev` and open `/advisor/students` or `/coordinator/advisors` through localhost. The selected database account is displayed explicitly as a local demo account. Coordinator detail links enable assignment/reassignment without a login page. This demo access is disabled in production; the team's eventual login implementation remains outside this feature's scope.

The existing Atlas URI could not reach any primary servers during a network-enabled read-only check (MongooseServerSelectionError/ReplicaSetNoPrimary). The user was asked to check cluster availability and Atlas Network Access. Until that connection works, live data and mutations cannot be verified. Actual notification delivery requires the email provider variables; pending events can be retried from the coordinator page after configuration. All eight requirements cannot yet be claimed as fully verified for evaluation.

Passed checks: Next.js route type generation, full TypeScript checking, repository-wide ESLint and 21 advisor/service/API/demo tests. The live read-only Atlas test failed due to the connection issue described above. A temporary development server on port 3100 was used for page checks and then stopped.

Verification commands: `node node_modules/next/dist/bin/next typegen`; `node node_modules/typescript/bin/tsc --noEmit --incremental false`; `npm.cmd run lint`; `node --test tests/advisors.test.cjs tests/advisors-api.test.cjs`. For page HTTP checks, set `ADVISOR_TEST_BASE_URL` to a running development server origin and run `node --test tests/advisors-http.test.mjs`.

Requirements 50–53 permit viewing all advising students; viewing does not grant edit rights. Advisor lookup uses pre-existing GUC identities. `inAdvisingSystem` is separate from `accountStatus`. No dependencies were added, and no live database writes, real emails, commits or pushes were performed during implementation.
