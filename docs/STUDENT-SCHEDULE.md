# Student Schedule - requirements 31 through 34

## Current state (8 October 2026)

The Student Schedule vertical slice now implements:

- Requirement 31: a student can view the complete weekly timetable for the selected/current term.
- Requirement 32: a student can view unique registered courses, canonical credit hours, and the verified total.
- Requirement 33: a student can select a registered course and inspect every assigned lecture, tutorial, and lab meeting.
- Requirement 34: a normal student can view every eligible destination group number and that group's complete weekly lecture, tutorial, and lab timetable.

Requirement 34 is a read-only discovery feature. It does not submit or approve a whole-schedule swap. Requirement 49 owns that later mutation.

The reader and development preview use the protected weekly API and real MongoDB collections configured through the root `.env.local`; there is no production mock or in-memory fallback. The preview returns 404 in production.

## Routes

- `/student/schedule`: the signed-in student's schedule.
- `/students/<studentId>/schedule`: authorized staff view; students remain restricted to themselves by the service.
- `/advising/students/<studentId>/schedule`: staff schedule workspace that reuses the reader.
- `GET /api/schedules/weekly?studentId=<optional>&term=<optional>`: private read API.
- `/student/schedule/preview`: development-only live-data preview for requirements 31 through 34.
- `GET /api/health/database`: safe database connectivity check.

Without `term`, the repository resolves the term containing today's Cairo calendar date. Zero matches returns 404 and multiple matches return 409, so the service never guesses. All schedule responses use `Cache-Control: private, no-store` and `Vary: Cookie`.

## Database-backed development preview

The development preview preserves requirement 33's real-data verification path for student `00-00001` and term `68df00000000000000000002`. It now renders `StudentScheduleScreen`, which calls the same protected weekly API as the real page. It requires a valid session for that student or an authorized Administrator and returns 404 in production. It no longer constructs a trusted viewer or queries the repository directly.

The existing Atlas preview records contain the linked user, term, catalogue rows, published offerings, one group template, and a processed schedule. Requirement 34 will show destinations there only when another published template in the same term has the exact course-code set and a different group number. This implementation did not add or alter preview records.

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
       -> WeeklySchedule -> ScheduleSlotCard
       -> RegisteredCoursesCard -> CourseSlotDetails
       -> EligibleSwapGroupsCard -> WeeklySchedule
```

The route wires dependencies. The handler validates HTTP input and maps errors. The service owns authorization and academic business rules. The repository owns MongoDB queries and serialization. Client components receive explicit DTOs and never import Mongoose models.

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

| Viewer | Allowed target | Visible schedule states | Requirement 34 groups |
| --- | --- | --- | --- |
| Normal student | Own student ID | `processed` | Included |
| Advising student | Own student ID | `processed`, or valid nonempty `readyForStudentReview` | Omitted |
| Advisor | Explicit advising student | All stored states | Omitted |
| Coordinator | Explicit advising student | All stored states | Omitted |
| Administrator | Explicit normal/advising student | All stored states | Omitted |

Students cannot select another identity through a URL or query. Staff must provide a target student. Schedule reads never change assignments, capacity, validation state, or workflow status.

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

## File-by-file responsibilities

| File | Responsibility |
| --- | --- |
| `src/types/schedule.types.ts` | Browser DTOs, persistence projections, trusted viewer shape, and repository interface. |
| `src/models/Schedule.ts` | Existing `schedules` collection schema for requirements 31-33; model and collection registration names both equal `schedules`. |
| `src/models/ScheduleTemplate.ts` | Requirement 34 schema for the documented standard templates collection. |
| `src/repositories/schedule.repository.ts` | Projected reads for schedules, users, terms, courses, and published templates. |
| `src/services/schedule.service.ts` | Access rules, workflow visibility, credit validation, exact-set eligibility, template validation, and DTO construction. |
| `src/services/scheduleRuntime.service.ts` | Server-only production composition of `ScheduleService` with `scheduleRepository`; keeps persistence imports out of the route and pure service tests. |
| `src/validators/schedule.validator.ts` | Strict Zod validation for the weekly endpoint query. |
| `src/utils/schedule.utils.ts` | Pure timetable sorting, days off, Cairo date, and exact course-set comparison. |
| `src/lib/scheduleSession.ts` | Narrow adapter from the shared authenticated actor to the schedule viewer. |
| `src/lib/weeklyScheduleHandler.ts` | Request-aware authentication, query validation, private headers, and status mapping. |
| `src/app/api/schedules/weekly/route.ts` | Thin route dependency wiring. |
| `src/hooks/useStudentSchedule.ts` | No-store fetching, stale request cancellation, refresh, and focus refresh. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Shared page shell, loading/error states, and successful composition. |
| `src/components/student-schedule/studentScheduleView.tsx` | Read-only requirements 31-34 composition. |
| `src/components/student-schedule/weeklySchedule.tsx` | Reusable accessible six-day table for current and destination schedules. |
| `src/components/student-schedule/scheduleSlotCard.tsx` | One lecture/tutorial/lab meeting card. |
| `src/components/student-schedule/registeredCoursesCard.tsx` | Requirement 32 course and credit summary. |
| `src/components/student-schedule/courseSlotDetails.tsx` | Requirement 33 selected-course lecture, tutorial, and lab details. |
| `src/components/student-schedule/eligibleSwapGroupsCard.tsx` | Requirement 34 group tabs, group metadata, empty state, and full timetable. |
| `src/app/student/schedule/preview/page.tsx` | Development-only preview through the protected weekly API and real MongoDB path. |
| `src/app/advising/students/[studentId]/schedule/page.tsx` | Staff workspace that renders the actual schedule reader followed by read-only preferences. |
| `tests/scheduleSwapGroups.test.ts` | Focused exact-set and service eligibility tests. |
| `tests/studentScheduleReader.test.ts` | Persistent access, workflow, timetable, credit, and assigned-slot tests for requirements 31-33. |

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
| `src/app/student/schedule/preview/page.tsx` | Preserves the live-data preview but routes it through the protected weekly API, removing the direct repository/service import and authentication bypass. Requirement 34 destinations appear when the database contains matching published templates. |
| `src/models/Schedule.ts` | Corrected the Mongoose registration name from `Schedule` to `schedules` and added the server-only guard; the collection, schema fields, and indexes are unchanged. |
| `src/components/navigation/topNav.tsx` | Added the missing student Schedule link so requirements 31-34 are reachable after Login. |
| `src/app/advising/students/[studentId]/schedule/page.tsx` | Replaced the placeholder-only draft area with the real staff schedule reader while retaining the requirement 58 preferences panel. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Accepts optional supplementary content so the advising workspace can compose preferences inside the same `PageShell` without nested page wrappers. |
| `src/models/User.ts` | Removed the duplicate explicit email index; `email: { unique: true }` remains the single unique-index declaration. This eliminates the live Mongoose warning and stays compatible with Login's user fields. |
| `docs/STUDENT-SCHEDULE.md` | Updated the full contract, flow, exact shared-file record, verification, and colleague handoff. |
| `AGENTS.md` | Adds a dated Recent context entry pointing future agents to this document. |

New requirement-specific files are `src/models/ScheduleTemplate.ts`, `src/components/student-schedule/eligibleSwapGroupsCard.tsx`, `tests/scheduleSwapGroups.test.ts`, and `tests/studentScheduleReader.test.ts`.

No changes were made to global CSS, design constants, package.json, or database documents. The weekly route changed only to follow the renamed camelCase lib imports, and the existing `Schedule` model changed only its server guard and registration name. No schedule/template mutation endpoint was added.

## UI behavior and design consistency

The normal-student page shows the current timetable and registered-course summary first. The destination section then presents eligible group-number tabs. Selecting a tab replaces the destination panel with that group's complete timetable and calculated days off. An empty result explains that no other published standard group has the same full subject set.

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

Completed for requirement 34:

- `npm test`: 21 tests passed, including six persistent requirements 31-33 tests and three focused requirement 34 tests.
- `npm run lint`: passed.
- Next.js route type generation: passed.
- `tsc --noEmit --incremental false`: passed.
- `npm run build`: passed for all routes and pages.
- Targeted UI audit for Student Schedule: 0 findings.
- Backend audit: completed; it reports repository-wide pre-existing findings. The requirement 34 template model follows the documented model/collection convention, and its repository uses the existing shared connection path. The audit's schedule repository connection warning is a text-scan false positive because this repository calls `getDatabase()` rather than a function literally named `connectToDatabase()`.

The focused tests prove:

1. Exact course-set matching ignores order and repeated meetings.
2. Templates with one extra or missing course are excluded.
3. Only another published exact-match group is returned with catalogue names and its complete timetable.
4. Duplicate eligible group numbers are rejected as inconsistent data.

Read-only live verification reached the configured Atlas database and the protected API. Student `00-00001` has an active normal-student account, a processed group 1 schedule with six meetings, three unique courses, a stored and calculated 12-credit-hour total, and Tuesday/Thursday off. A cookie signed with the Login branch's payload shape (`userId`, `expiresAt`, `issuedAt`, and `role`) returned 200 with all requirement 31-33 fields and `eligibleSwapGroups: []`; no-session returned 401 and an invalid authenticated term returned 400. The database currently has only one published group 1 template for that term, so the requirement 34 no-match state is verified live but its positive destination display cannot be demonstrated until the offering/template owner adds another valid published group with the same exact course set. No database document was written during this audit.

The development preview requires a valid session and its documented live records. Browser automation was unavailable in this Codex environment, so interactive viewport verification still needs a manual pass at desktop and 390px width before demo sign-off.

## Colleague handoff and remaining work

The template/course-offering owner must persist one complete published standard template per term/major/semester/group. Course codes must use the same canonical values as `courses` and `schedules.assignedSlots`. A partial template correctly fails exact matching and will not be offered.

The Login owner must merge `origin/logIn` into main and continue issuing the shared signed `guc_session` cookie. Its current actor contract is compatible; do not add a second schedule-specific login mechanism. Resolve the predictable `TopNav`, `User`, auth helper, documentation, and package conflicts by preserving both feature sets rather than merging the old Login branch tip wholesale.

The requirement 49 owner should consume the returned `templateId` and `studyGroup` through a validated mutation service. It must re-evaluate eligibility, capacity, identity, term, workflow status, and conflicts on the server at submission time; the requirement 34 read result is display data, not authorization for a future swap.

Before the evaluation demo, seed or create representative users, terms, courses, processed schedules, and published schedule templates in the real database. Verify at least one eligible exact match, extra/missing-course exclusions, no-match empty state, authentication expiry/logout, and mobile layout. Do not replace the empty real database with a production mock fallback.
