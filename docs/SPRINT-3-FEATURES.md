# Sprint 3 Extra Features

Specification for the Sprint 3 extra features of the **GUC Advising — University Schedule Management System** (CSEN 704 / DMET 706, Winter 2026).

- **Sprint 3 deadline:** `10/12/2026 11:59pm`
- **Course requirement:** Five new full-stack features (frontend + backend + MongoDB), demoed during the final presentation, with zero regressions across the 128 Sprint 1–2 requirements.

---

## Summary Table

| # | Feature | Owner | Target Roles | Primary Collections | Status |
| ---: | --- | --- | --- | --- | --- |
| 1 | Smart Auto-Schedule Generator | Ahmed Salah | Advisor, Coordinator | `schedules`, `course_offerings`, `users` | Implemented and verified on feature branch |
| 2 | 3-Way Cycle Group Swap Matcher | Mazen | Normal Student | `schedule_swap_requests`, `multi_way_swap_proposals`, `schedules`, `notifications` | Implemented with student page; browser/transaction verified |
| 3 | Interactive Prerequisite Graph & "What-If" GPA / Probation Simulator | Seif | Normal Student, Advising Student, Advisor | `courses`, `users`, `gpa_scenarios` | Planned |
| 4 | Advising Office-Hours Booking & Contextual Advising Chat | Tawfik & Yahia | Advising Student, Advisor, Coordinator (chat audit) | `advisor_availability`, `advising_appointments`, `advising_messages`, `notifications` | Implemented and verified on feature branch |
| 5 | Verified Public Professor Ratings & Reviews | Omar Khaled | Normal Student, Advising Student, Advisor, Coordinator, Administrator | `professor_reviews`, `course_offerings`, `users` | Planned |

---

## Feature Specifications

### 1. Smart Auto-Schedule Generator

**Owner:** Ahmed Salah

**Problem:** Advisors currently build advising drafts manually—reading each student's ranked preferences (`users.preferences.ranked`) and assigning lecture, tutorial, and lab slots one by one while checking clashes and seat capacities.

**Solution:**
- Adds an **"Auto-Generate Draft"** action inside the advisor schedule builder (`/advising/students/[studentId]/schedule`).
- Runs a backend constraint solver over the student's mandatory and eligible courses, published `course_offerings` (remaining capacity > 0), and `users.preferences.ranked` (`preferDay`, `avoidDay`, `preferTimeRange`, `avoidTimeRange`, `preferGroup`, `dayOff`).
- Returns up to **3 clash-free candidate schedules**, each ranked with a **Preference Match %** and a breakdown of satisfied vs. unsatisfied preferences.
- Lets the Advisor preview any candidate on the weekly timetable and apply it to the student's draft in one click using the existing atomic slot-assignment and capacity-reservation rules.

**Persistence & API:**
- `POST /api/advising/students/[studentId]/schedule/auto-generate` — Computes and returns top 3 ranked clash-free candidates without mutating seat counts.
- `POST /api/advising/students/[studentId]/schedule/auto-apply` — Atomically applies a chosen candidate to the student's draft schedule and records the preference match summary.

---

### 2. 3-Way Cycle Group Swap Matcher

**Owner:** Mazen

Implementation (7 Dec 2026): automatic matching on swap submissions, invalidation on withdrawal/direct swaps, and atomic final confirmation are now available through `/student/swaps`, labelled **Switch groups** directly below Transcript for Normal Students. The user's follow-up explicitly authorized this UI addition. The page uses the existing purple theme/shared components, supports academic-term selection, reuses existing swap-request controls, and shows anonymous match details, confirmation counts, Confirm/Decline and history. New notifications deep-link to the page's term. The three dedicated testers have different day/time layouts with identical subjects; switching transfers the other participant's full timetable. See [Student Schedule](STUDENT-SCHEDULE.md#three-way-group-swap-backend-7-dec-2026) for contracts, invariants and verification.

**Problem:** Requirements 34–39 only support direct 2-way whole-schedule swaps (`A ↔ B`). In practice, many swaps stall in 3-way cycles (`Group 1 → Group 2 → Group 3 → Group 1`).

**Solution:**
- Runs a directed-graph cycle detector over open `schedule_swap_requests` whose participants share the exact same term and registered course-code set.
- When a 3-way cycle (`A → B → C → A`) is detected, creates a `multi_way_swap_proposals` document (preserving participant anonymity), notifies all 3 students, and displays the proposal in their Swap screen.
- Each participant can **Confirm** or **Decline** before the swap deadline.
- **Switch groups → Swap requests** opens with the original destination-group selector and complete weekly timetable preview, moved from My Schedule using the same components/theme. My Schedule retains the student's own timetable and course details; three-way confirmations are in the adjacent **Three-way matches** tab.
- Once all 3 confirm, the backend revalidates deadlines, processed schedules, and exact course-set equality, then executes the full 3-way rotation **atomically in a single MongoDB transaction**.

**Persistence & API:**
- Collection: `multi_way_swap_proposals` (`term`, `participants[]`, `confirmations[]`, `status`: `pending` | `completed` | `declined` | `expired`, `createdAt`, `completedAt`).
- `GET /api/student/swaps/multi-way` — Lists active 3-way proposals for the signed-in Normal Student.
- `GET /api/student/swaps/multi-way/terms` — Lists only the owning Normal Student's processed-schedule terms and swap-window status.
- `POST /api/student/swaps/multi-way/[proposalId]/respond` — Records `confirm` or `decline` and triggers the atomic 3-way swap on the final confirmation.

---

### 3. Interactive Prerequisite Graph & "What-If" GPA / Probation Simulator

Minimal accuracy patch (7 December): prerequisite closure includes cross-major courses; student-record courses remain visible regardless of major, while unrelated DEMO/GPLN fixtures are excluded. Numeric grades above 4 fail; unknown grades do not unlock prerequisites. The label Prerequisites met explicitly excludes offering/season/progression/credit registration checks. Student self-access and Advisor selected-student scoping remain unchanged. No database edits. Verification: five focused tests passed before and after merging latest main; pre-merge TypeScript passed. Only documentation overlap required merge resolution, preserving both histories.

Implemented 7 December 2026. Student entry: navigation drawer → Roadmap & GPA lab (`/student/academic-planner`). Advisor entry: student details → Academic record → Open roadmap & GPA lab (`/advising/students/[studentId]/academic-planner`). Students access themselves; active Advisors access advising students. Scenarios are shared for the student, saved per creator/name, and deletable only by their creator. Latest attempts and repeat replacement follow the transcript GPA convention. Existing 64-10001 data requires no seed. Verification: five focused tests, TypeScript, scoped ESLint, production build, UI audit (0 findings), and production student browser read passed; all B projects 2.05 GPA / 24h next term. Scenario CRUD and Advisor browser acceptance remain unverified end-to-end. Official academic records are unchanged.

**Owner:** Seif

**Problem:** Academic history (Req 54) is a paginated table; students and advisors cannot visually trace how failing or deferring a course blocks downstream semesters, nor simulate how expected grades this term affect GUC probation (`GPA >= 3.70`).

**Solution:**
- **Interactive Prerequisite Dependency Graph:** Visualizes `courses.prerequisites` overlaid with `users.academicRecord` (color-coded: Completed, Current, Eligible Now, Locked, Failed/Mandatory). Selecting any course highlights its upstream prerequisites and every downstream course it unlocks or blocks.
- **"What-If" GPA & Probation Simulator:** Lets students (and advisors viewing an advising student) select hypothetical grades for `current` courses using GUC's inverted GPA scale to preview:
  - Projected cumulative GPA
  - Probation status (`Good Academic Standing` vs. `Probation`)
  - Projected next-term credit-hour allowance (including the 25% probation reduction)
- Users can name and save scenarios to MongoDB and reload or delete them later.

**Persistence & API:**
- Collection: `gpa_scenarios` (`studentId`, `createdByUserId`, `name`, `hypotheticalGrades[]`, `projectedGpa`, `projectedStanding`, `createdAt`).
- `GET /api/students/[studentId]/roadmap` — Returns graph nodes, edges, and course statuses.
- `GET / POST / DELETE /api/students/[studentId]/gpa-scenarios` — CRUD for saved "What-If" scenarios.

---

### 4. Advising Office-Hours Booking & Contextual Advising Chat

**Owner:** Tawfik & Yahia

Implementation, data boundaries, and browser walkthrough: [Advising office hours and chat](ADVISING-OFFICE-HOURS.md).

**Problem:** Students can only view their assigned advisor's name/email (Req 15) and attach static preference/slot-change notes. Scheduling meetings and asking follow-up questions still leaks to external emails or physical office queues.

**Solution:**
- **Office-Hours Scheduler:** Advisors publish recurring or date-specific available advising slots (`advisor_availability`). Assigned advising students book, reschedule, or cancel a slot (`advising_appointments`) with double-booking prevention and in-app notifications.
- **Contextual Advising Chat:** A persistent per-term message thread (`advising_messages`) embedded in the student's advising workspace (accessible to the Advising Student, their assigned Advisor, and Coordinators for audit visibility).

**Persistence & API:**
- Collections: `advisor_availability`, `advising_appointments`, `advising_messages`.
- `GET / POST / DELETE /api/advising/availability` — Advisor manages available slots; assigned students view open slots.
- `GET / POST / PATCH /api/advising/appointments` — Book, reschedule, or cancel advising appointments.
- `GET / POST /api/advising/students/[studentId]/messages` — Read and send term-scoped advising messages.

---

### 5. Verified Public Professor Ratings & Reviews

**Owner:** Omar Khaled

**Problem:** Course offerings list assigned instructors (`course_offerings.instructors`), but students have no way to view peer feedback on teaching clarity, grading fairness, or workload when choosing electives or slot preferences, and there is no structured, spam-resistant review space inside the advising platform.

**Solution:**
- **Public Professor Directory & Profile View:** Accessible to all signed-in roles (e.g., `/professors`). Aggregates professor names and the courses they teach directly from `course_offerings.instructors`, supporting search by professor name or course code, filtering by course or minimum rating, and sorting by highest rated or most reviewed.
- **Professor Summary & Breakdown:** Displays overall average star rating (`1–5`), total review count, **"Would Take Again %"**, sub-score averages (**Teaching Clarity**, **Grading Fairness**, **Workload Balance**), per-course breakdown, and the list of published reviews.
- **Verified Student Submissions:** Normal and Advising Students can submit, edit, or delete their own review for a `(professorName, courseCode)` pair only if `courseCode` appears in their `users.academicRecord.completed` or `users.academicRecord.current` and that professor taught the course in `course_offerings`. Enforces **one review per student per `(professorName, courseCode)`**.
- **Optional Anonymity & Helpful Votes:** Students may choose to display their full name or `"Anonymous GUC Student"` publicly (the backend always stores `studentId` for uniqueness and moderation). Students can toggle a "Helpful" upvote on published reviews.
- **Coordinator / Administrator Moderation:** Coordinators and Administrators can hide or restore inappropriate reviews with a required `moderationReason` while preserving the audit record.
- **Scheduling Integration:** Displays a compact rating badge (e.g., `★ 4.6 (12)`) next to instructor names on Course Offerings (and advising schedule views), linking directly to that professor's profile.

**Persistence & API:**
- Collection: `professor_reviews` (`professorName`, `courseCode`, `academicYear`, `season`, `studentId`, `isAnonymous`, `ratings`: `{ overall, clarity, fairness, workload }`, `wouldTakeAgain`, `comment`, `helpfulBy[]`, `status`: `published` | `hidden`, `moderationReason`, `createdAt`, `updatedAt`). Unique index on `{ studentId: 1, professorName: 1, courseCode: 1 }`.
- `GET /api/professors` — Lists professors derived from `course_offerings` with aggregated rating stats, course list, search, filter, and sort.
- `GET /api/professors/[professorName]` — Returns detailed rating breakdown, courses taught, and published reviews (plus hidden reviews for Coordinators/Administrators).
- `POST /api/professors/[professorName]/reviews` — Creates a verified student review (validates `academicRecord` + offering match and uniqueness).
- `PATCH / DELETE /api/professors/reviews/[reviewId]` — Owning student edits/deletes their review, or toggles helpful vote (`POST /api/professors/reviews/[reviewId]/helpful`).
- `PATCH /api/professors/reviews/[reviewId]/moderate` — Coordinator/Administrator hides or restores a review with a reason.

---

## Implementation Guardrails

- Follow `docs/ARCHITECTURE.md` layer boundaries: `Route Handler → Zod Validator → Service → Repository → Mongoose Model → MongoDB`.
- Use existing design tokens in `src/constants/design.ts` and `src/app/globals.css` (Material 3 purple theme) rather than hardcoded colors.
- Keep all Sprint 3 features isolated in dedicated routes/collections/components so none of the 128 Sprint 1–2 requirements regress.
- Do not add Sprint 3 extra features to the Sprint 2 `README.md` feature list (per `AGENTS.md`).
