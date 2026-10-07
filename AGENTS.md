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

- 6 Oct 2026: Implemented the requirement 31 Student Schedule reader: weekly timetable components and student/staff pages, a private read API, schedule model/repository/service, access and workflow visibility rules, and verification support. Authentication is isolated in `src/lib/schedule-session.ts` and currently denies access until the login owner connects it; real MongoDB integration remains unverified. No schedule-writing requirements were implemented. See [docs/STUDENT-SCHEDULE.md](docs/STUDENT-SCHEDULE.md) for the complete file-by-file explanation, request flow, API/data contracts, UI behavior, verification results, remaining work, and exact colleague handoff.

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

- 7 Oct 2026: Completed advisor requirements 11–14 and 50–53 on the Advisers branch. Advisor lookup, membership changes, notification handling, assignment/reassignment, student search/filtering, and detail pages are implemented. Local demo changes are in-memory only; real database writes and email delivery still require working MongoDB and email-provider configuration.- 7 Oct 2026: UI design-consistency pass across every UI except the placeholder root page; the UIs stay unlinked. Shared primitives were added in `src/components/ui/` (`SecondaryButton`, `IconButton`, `Alert`, `FilterChip`/`ChipGroup`, `StatusBadge`, `EmptyState`) and in `src/components/shared/` (`PageShell`, `PageHeader`, `SectionHeading`, `SignInRequired`), along with the `cx()` helper in `src/utils/classNames.ts` and the `title-lg`/`title-md`/`caption` text tokens (`globals.css`, `TYPOGRAPHY` in `design.ts`). Course Offerings, Academic History, Transcript, Preferences, the advising Schedule workspace, the Advisors/Coordinator workspace, and `TopNav` now use them. Other changes:
  - Advisors no longer has its dark hero, signature-color notices, native selects, or `secondaryButton` class string; `AdvisorSelect` was removed from `advisorUi.tsx`.
  - `TopNav` treats `/advisor` and `/coordinator` as advising portals.
  - `DropDown` ids now come from `useId`, so repeated labels no longer collide.
  - The collapsed create-offering form is `inert`.
  - `CreateSomethingButton` has a single size, and its spinner now spins.

  Do not reintroduce `hover:` styles, `text-xs`, hand-rolled buttons/alerts/selects, or `sm:px-6` gutters. Run `bash .cursor/skills/ui-design-audit/scripts/audit.sh` (expected: 0 findings) and see `.cursor/skills/ui-design-audit/reference.md` for the rules.

- 7 Oct 2026: Normalized the shared `DropDown` list's multiline class attribute to a single line to prevent server/client hydration whitespace differences on Windows; styling and behavior are unchanged.
- 7 Oct 2026: Requirement 6 Coordinator student list (`/coordinator/students`) aligned with the design system: shared `PageHeader`/`SectionHeading`, the standard table pattern, `Alert`/`EmptyState` for loading, empty, and error states, and the student ID shown under the name as in the Advisors table. New `src/components/shared/workflowStatusBadge.tsx` holds the one label/tone map for workflow statuses and is used by both student tables. `formatCairoDateTime` now prints "6 Oct 2026, 12:15" (no seconds). The page has no mock fallback, so it needs MongoDB and a signed-in Coordinator to show data.
- 7 Oct 2026: Added the `backend-design-audit` skill in `.cursor/skills/backend-design-audit/`. Its `reference.md` separates rules taken from `docs/ARCHITECTURE.md` and `docs/DATABASE.md` from repo majority conventions that the docs don't cover: the `{ success: true, data }` envelope, `NextResponse.json`, `details` for validation errors, camelCase `<feature>.<layer>.ts` files, and class + singleton services and repositories. The first scan reported 73 leads and no code was changed.
