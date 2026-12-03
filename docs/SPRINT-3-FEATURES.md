# Sprint 3 Extra Features

Specification for the Sprint 3 extra features of the **GUC Advising — University Schedule Management System** (CSEN 704 / DMET 706, Winter 2026).

- **Sprint 3 deadline:** `10/12/2026 11:59pm`
- **Course requirement:** Five new full-stack features (frontend + backend + MongoDB), demoed during the final presentation, with zero regressions across the 128 Sprint 1–2 requirements.
- **Scope note:** Six candidate features are specified below (five core + one buffer/stretch feature so the team can either ship all six or prioritize five for the final demo).

---

## Summary Table

| # | Feature | Target Roles | Primary Collections | Status |
| ---: | --- | --- | --- | --- |
| 1 | Smart Auto-Schedule Generator | Advisor, Coordinator | `schedules`, `course_offerings`, `users` | Planned |
| 2 | 3-Way Cycle Group Swap Matcher | Normal Student | `schedule_swap_requests`, `multi_way_swap_proposals`, `schedules`, `notifications` | Planned |
| 3 | Interactive Prerequisite Graph & "What-If" GPA / Probation Simulator | Normal Student, Advising Student, Advisor | `courses`, `users`, `gpa_scenarios` | Planned |
| 4 | Advising Office-Hours Booking & Contextual Advising Chat | Advising Student, Advisor | `advisor_availability`, `advising_appointments`, `advising_messages`, `notifications` | Planned |
| 5 | Course-Linked Pomodoro Study Timer & Focus Log | Normal Student, Advising Student | `pomodoro_sessions`, `schedules` | Planned |
| 6 | AI Advising Assistant (Grounded Q&A) | Normal Student, Advising Student, Advisor | `assistant_conversations`, `users`, `courses`, `schedules` | Planned |

---

## Feature Specifications

### 1. Smart Auto-Schedule Generator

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

**Problem:** Requirements 34–39 only support direct 2-way whole-schedule swaps (`A ↔ B`). In practice, many swaps stall in 3-way cycles (`Group 1 → Group 2 → Group 3 → Group 1`).

**Solution:**
- Runs a directed-graph cycle detector over open `schedule_swap_requests` whose participants share the exact same term and registered course-code set.
- When a 3-way cycle (`A → B → C → A`) is detected, creates a `multi_way_swap_proposals` document (preserving participant anonymity), notifies all 3 students, and displays the proposal in their Swap screen.
- Each participant can **Confirm** or **Decline** before the swap deadline.
- Once all 3 confirm, the backend revalidates deadlines, processed schedules, and exact course-set equality, then executes the full 3-way rotation **atomically in a single MongoDB transaction**.

**Persistence & API:**
- Collection: `multi_way_swap_proposals` (`term`, `participants[]`, `confirmations[]`, `status`: `pending` | `completed` | `declined` | `expired`, `createdAt`, `completedAt`).
- `GET /api/student/swaps/multi-way` — Lists active 3-way proposals for the signed-in Normal Student.
- `POST /api/student/swaps/multi-way/[proposalId]/respond` — Records `confirm` or `decline` and triggers the atomic 3-way swap on the final confirmation.

---

### 3. Interactive Prerequisite Graph & "What-If" GPA / Probation Simulator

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

### 5. Course-Linked Pomodoro Study Timer & Focus Log

**Problem:** Once schedules are processed, students have no built-in study-time management linked to their actual registered courses—especially helpful for advising/probation students balancing heavy credit loads.

**Solution:**
- Dedicated focus timer widget/page (`/student/focus`) populated directly from the student's **registered courses** in their active processed schedule.
- Supports customizable focus/break presets (e.g., `25/5`, `50/10`, or custom durations), start/pause/reset controls, and automatic logging when a focus block completes.
- Displays weekly study hours broken down by course, recent session log, and daily focus streak.

**Persistence & API:**
- Collection: `pomodoro_sessions` (`studentId`, `term`, `courseCode`, `durationMinutes`, `breakMinutes`, `completedAt`, `note`).
- `GET / POST / DELETE /api/student/pomodoro` — Lists study sessions + per-course weekly aggregates, logs a completed session, or deletes an entry.

---

### 6. AI Advising Assistant (Grounded Q&A)

**Problem:** Students repeatedly ask advisors routine rule questions (*"Why can't I take CSEN 702?"*, *"How many extra hours can I request and how much will they cost?"*, *"What is blocking my schedule?"*).

**Solution:**
- A read-only slide-over/page chat assistant for Students (scoped strictly to their own record) and Advisors (scoped to the advising student they are currently viewing).
- Powered by a server-side LLM API (e.g., Gemini API via server-only env key in `.env.local`) grounded in a **live MongoDB context snapshot** built from existing services (academic record, GPA/probation, credit-hour allowance, prerequisites, schedule validation blockers, pending requests, and GUC advising rules).
- Includes a **deterministic fallback responder** for core intents (course eligibility, credit-hour limits, extra-hours cost, schedule blockers) so the feature remains functional even if the external LLM API is unavailable or rate-limited during the demo.
- Strictly read-only: never mutates schedules, approvals, or financial records.

**Persistence & API:**
- Collection: `assistant_conversations` (`userId`, `targetStudentId`, `messages[]` with `role`, `content`, `createdAt`, `updatedAt`).
- `GET / POST / DELETE /api/assistant/conversations` — Load persisted conversation history, send a question and receive a grounded answer, or clear chat history.

---

## Implementation Guardrails

- Follow `docs/ARCHITECTURE.md` layer boundaries: `Route Handler → Zod Validator → Service → Repository → Mongoose Model → MongoDB`.
- Use existing design tokens in `src/constants/design.ts` and `src/app/globals.css` (Material 3 purple theme) rather than hardcoded colors.
- Keep all Sprint 3 features isolated in dedicated routes/collections/components so none of the 128 Sprint 1–2 requirements regress.
- Do not add Sprint 3 extra features to the Sprint 2 `README.md` feature list (per `AGENTS.md`).
