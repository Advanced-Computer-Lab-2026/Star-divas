# Student Schedule — requirement 31

## Current state (6 October 2026)

Implemented the weekly schedule UI, read API, schedule model/repository/service,
visibility rules, and automated tests. **End-to-end requirement 31 acceptance is
pending requirement 1 authentication and real database integration.** The login
teammate has not implemented authentication yet. Do not mark requirement 31 as
fully complete for grading until that dependency and database verification pass.

Requirements 32, 33, 34, and 49 are not implemented by this change. Reading a
schedule never changes assignments, capacity, validation, or workflow status.

The work is on `feature/student-schedule-req31`. No Git commit, push, or pull
request has been created for this implementation. References below describe the
current working files, not a completed or merged commit.

## Routes and local review

- `/student/schedule`: the signed-in student's current schedule.
- `/students/<studentId>/schedule`: authorized staff view, also safe for a student
  opening their own ID. Student identity is always checked on the server.
- Both support `?term=<MongoDB ObjectId>` for an explicitly selected term.
- `GET /api/schedules/weekly?studentId=<optional>&term=<optional>`: private,
  non-cacheable read API. Students default to their own ID; staff must specify one.
- `/student/schedule/preview`: **development only**, fictional sample timetable;
  does not call MongoDB or bypass authentication on real-data endpoints. Returns
  404 outside `NODE_ENV=development`. Start with `npm.cmd run dev` to review it.

Without a term parameter, the repository finds a term whose inclusive
`termStart`/`termEnd` dates contain today's date in `Africa/Cairo`. It supports
documented `YYYY-MM-DD` strings and Date fields representing calendar dates. It
does not silently choose a previous/future term. Multiple current terms require
an explicit term (409). Missing term/schedule returns 404. A missing login
returns 401; forbidden access returns 403; invalid queries return 400.

The live screen clears stale data during refresh/navigation, aborts obsolete
requests, and rechecks on window focus. There is no real-time schedule push yet.
The calendar groups meetings by their actual start time; row heights do not
represent duration. Every meeting shows both start and end times. Repeated and
overlapping meetings remain visible, including in staff drafts.

## Exact handoff for colleagues

### Login owner (requirement 1)

New integration file: `src/lib/schedule-session.ts`.
Replace **only the body of `getScheduleViewer()`** with your verified session
lookup and a current account lookup. It currently returns null intentionally, so
the real endpoint denies every unauthenticated request. It is not a login system.

Return this server-only contract from `src/types/schedule.types.ts`:

```ts
{
  userId: string;             // verified user's MongoDB ID, serialized
  role: UserRole;             // existing USER_ROLES values
  accountStatus: AccountStatus;
  studentId?: string;         // required for student roles
  inAdvisingSystem?: boolean; // must be true for an advisor
}
```

Return null for an absent, invalid, expired, or logged-out session. Resolve role,
account status and advisor membership from the current account, so deactivation
and removal take effect. Do not read identity from URL parameters, arbitrary
headers, localStorage, or unsigned cookies. The adapter can use your chosen
authentication library without changing the schedule components or service.
Add the real sign-in navigation once the login route exists.

### Offerings/templates and advising schedule writers

New shared model: `src/models/Schedule.ts`, Mongoose model name **Schedule**,
collection **schedules**. Reuse this model rather than registering a second
schema for the same collection. The document follows `docs/DATABASE.md`; this
implementation adds no fields to the documented database design or migrations.

- Unique index: `{ studentId: 1, term: 1 }`.
- Normal students need a `processed` record with their standard group slots.
- Advising `draft` and `reopened` records are hidden from students, regardless of
  a previously true validation flag. Staff can inspect them.
- A student can see `readyForStudentReview` only when
  `validationStatus.isValid === true`, `issues` is empty, and at least one slot
  exists. The writer must certify every required course/meeting and every
  blocking rule under requirements 79–80. The reader does not implement the
  future schedule-validation workflow or accept client-side certification.
- Processed records remain visible. Only the writer finalizes/reopens them.
- Save distinct `slotId` values for multiple weekly meetings of the same type.
  The reader retains every meeting and uses term/course context.
- The existing schema's missing selected-course list remains an open design
  issue for draft creation and requirement 32; it was not silently added here.

### Terms/catalogue/user model owners

`src/repositories/schedule.repository.ts` currently makes read-only, projected
queries to `users`, `terms`, and `courses`. No replacement User/Course/Term models
were created, and no documents in these collections are written.

Required fields: users `studentId`, `fullName`, `role`; terms `academicYear`,
`season`, `termStart`, `termEnd`; courses `code`, `title`. Course titles are fetched
in one batch by exact canonical code. Missing titles display "Course name
unavailable" without dropping meetings. Resolve missing references before grading.

When shared repositories exist, replace these read projections through the
`ScheduleReadRepository` interface. Preserve the client response contract.

### Documentation scope

At the user's direction, the full Student Schedule explanation and colleague
handoff live here. A short dated entry at the end of `AGENTS.md`, under Recent
context, summarizes this work and links here. Its context map is unchanged.
Earlier content edits to `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, and
`docs/TODO.md` were reverted; those files are not part of this documentation
update. Keep detailed feature notes here.

Existing course-offering code, shared UI controls, constants, global CSS,
database connection helper, package.json, and package-lock.json were not edited.
The pre-existing local package-lock.json change is not part of this implementation.

## Component and backend boundaries

```text
student/schedule/page.tsx or students/[studentId]/schedule/page.tsx
  -> StudentScheduleScreen -> useStudentSchedule -> read API
  -> StudentScheduleView
       -> ScheduleHeader
       -> WeeklySchedule -> ScheduleSlotCard

read API -> session adapter + Zod query validator
         -> ScheduleService -> ScheduleRepository -> Schedule / shared collections
```

The HTTP handler factory in `src/lib/weekly-schedule-handler.ts` keeps error/status
mapping and authentication injectable for tests. Business authorization stays in
the service. No Mongoose documents or private user fields are sent to the UI.
The shared database helper is imported only when an authenticated request needs
data; unauthenticated responses and the development preview work without MongoDB.

Design uses existing tokens. The six teaching days and student-ID regex are
reused unchanged from `src/constants`; documentation conflicts remain open.
"Days off" means unused days among the supported Saturday–Thursday teaching days.
Both `draft` and `reopened` are hidden, covering the existing reopening ambiguity.

## File-by-file explanation

All application files in this table were added for requirement 31. Paths are
relative to the repository root.

| File | Responsibility |
| --- | --- |
| `src/types/schedule.types.ts` | Shared TypeScript contracts: trusted viewer identity, student and term summaries, persistence read record, API response, query, and injectable repository interface. Reuses the existing `IScheduleSlot` and enum types. |
| `src/models/Schedule.ts` | Mongoose schema for the existing documented `schedules` collection, assigned-slot subdocuments, defaults, timestamps, and indexes. Reuses an already registered `Schedule` model during reloads. |
| `src/repositories/schedule.repository.ts` | Reads MongoDB, projects only needed fields, serializes IDs, and batches course-name lookup. Contains persistence details, not access decisions. |
| `src/services/schedule.service.ts` | Enforces ownership, staff scope, account status, term selection, record consistency, and student visibility; constructs the weekly response. |
| `src/validators/schedule.validator.ts` | Strict Zod query validation using the shared student-ID format and a 24-character hexadecimal term ID. Rejects unknown query fields. |
| `src/utils/schedule.utils.ts` | Pure helpers for timetable sorting, teaching days off, and today's university date in `Africa/Cairo`. |
| `src/lib/schedule-session.ts` | Authentication integration point. Currently returns `null`; the login owner connects a verified session here. |
| `src/lib/weekly-schedule-handler.ts` | Injectable HTTP handler: resolves identity, validates queries, rejects duplicate parameters, maps service errors to HTTP statuses, and applies private response headers. |
| `src/app/api/schedules/weekly/route.ts` | Thin Node.js route that wires the session adapter, repository, service, and GET handler together. |
| `src/hooks/useStudentSchedule.ts` | Browser fetching, loading/error state, request cancellation, manual refresh, and refresh on window focus. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Live screen controller: navigation, refresh button, loading and error states, and successful view composition. |
| `src/components/student-schedule/studentScheduleView.tsx` | Presentation composition: header, meeting-type legend, and weekly timetable. Does not fetch or authorize. |
| `src/components/student-schedule/scheduleHeader.tsx` | Student identity, academic term/year, workflow status, optional study group, version, days off, and review/draft notices. |
| `src/components/student-schedule/weeklySchedule.tsx` | Accessible six-day table, rows grouped by actual start time, empty states, and horizontal calendar scrolling. |
| `src/components/student-schedule/scheduleSlotCard.tsx` | One meeting's course code/name, lecture/tutorial/lab type, start/end times, and room. |
| `src/app/student/schedule/page.tsx` | Student page entry point and metadata; forwards an optional term to the screen. |
| `src/app/students/[studentId]/schedule/page.tsx` | Student-specific page entry point and metadata; forwards route student ID and optional term. Authorization still happens in the API. |

Development support currently present in the working tree:

| File | Purpose and boundary |
| --- | --- |
| `src/app/student/schedule/preview/page.tsx` | Fictional fixture rendered through the presentation components for visual review. Development only; no session, API, or database access. |
| `tests/register-typescript.mjs` | Test-only loader for TypeScript/TSX and project aliases using installed TypeScript and Node hooks. No new package dependency. |
| `tests/schedule.test.ts` | Automated service, HTTP, model-validation, utility, and rendering checks using injected fixtures. Does not seed or connect to MongoDB. |

### Consistency with course offerings

The implementation follows the existing layer folders (`types`, `models`,
`repositories`, `services`, `validators`, `utils`) and keeps page/route files
small. Component filenames use the existing lower-camel-case convention with
PascalCase component names. The schedule screen composes smaller components as
the offering form composes its slot builder and slot cards.

Database code stays out of browser components. Pure timetable helpers can be
tested without React or MongoDB. The existing `CreateSomethingButton` is reused
for refresh/retry; its implementation is unchanged. Shared enum arrays, styling
tokens, and slot types are reused rather than copied into a second system.

## What happens when a schedule is opened

1. The page forwards the optional target student and term to
   `StudentScheduleScreen`. The page shell itself does not expose schedule data.
2. `useStudentSchedule` requests the read API with `cache: "no-store"`.
3. The handler asks `getScheduleViewer()` for a trusted identity. If it returns
   `null`, the handler responds 401 before querying the database. This is the
   current behavior until the login integration is supplied.
4. The handler validates query fields and rejects duplicate parameters. The
   service then checks the viewer's active status, role, and target ownership.
5. The repository loads the target student. The service checks student-role
   consistency and the staff access scope described below.
6. An explicit term is loaded by ID; otherwise current terms are found using
   Cairo's calendar date. Zero matches produces 404; multiple matches produces
   409 instead of guessing.
7. The schedule is read by student and term. The service checks its student ID,
   student type, term, academic year, and optional season against the resolved
   records, then applies student workflow visibility rules.
8. Unique course codes are resolved in one catalogue query. Every assigned
   meeting is retained, sorted by day/start/end/course/slot, and given a title
   or the missing-title fallback. Days off are calculated from assigned slots.
9. An explicit response object is returned and rendered. Neither fetching nor
   rendering writes assignments, validation flags, workflow status, or capacity.

## Access and workflow rules

Every viewer must have an active account. An advisor must additionally have
`inAdvisingSystem === true` in the trusted account projection.

| Viewer | Allowed target | Visible schedule states |
| --- | --- | --- |
| Normal student | Their own student ID; stored student role must match | `processed` only |
| Advising student | Their own student ID; stored student role must match | `processed`, or a valid nonempty `readyForStudentReview` schedule with no validation issues |
| Advisor | Explicitly selected advising student | All stored workflow states, including drafts and reopened schedules |
| Coordinator | Explicitly selected advising student | All stored workflow states |
| Administrator | Explicitly selected normal or advising student | All stored workflow states |

Other roles are denied. Staff must supply a target student ID. The current
advisor rule permits any advising student; it does not implement an
assigned-advisor-only relationship. Every staff view is read-only here.

Students cannot use the staff-shaped URL or a query parameter to access another
student. Student `draft` and `reopened` schedules stay hidden even if a stale
validation flag is true. `processed` schedules are displayed without rerunning
academic validation; the writing workflow owns finalization and correctness.

## API contract

`GET /api/schedules/weekly` accepts only these optional query parameters:

| Parameter | Meaning |
| --- | --- |
| `studentId` | Target university ID using `FORMAT_PATTERNS.STUDENT_ID`; defaults to the authenticated student's own ID for student roles. |
| `term` | A MongoDB ObjectId string selecting a term explicitly; omission selects the current term by dates. |

Successful JSON is `{ success: true, data: WeeklySchedule }`. The `data` fields are:

| Field | Contents |
| --- | --- |
| `id` | Serialized schedule ID |
| `student` | `studentId`, `fullName`, and student `role` |
| `term` | Serialized `id`, `academicYear`, and `season` |
| `studyGroup` | Group number or `null` |
| `status`, `version` | Stored workflow status and version |
| `slots` | Every meeting's `courseCode`, `courseName`, `slotId`, `type`, `day`, `startTime`, `endTime`, and `room` |
| `daysOff` | Unused teaching days from the shared Saturday–Thursday list |
| `isStaffView` | Whether the trusted viewer is staff rather than a student |

Errors have the form `{ error: string }`:

| Status | Meaning |
| --- | --- |
| 400 | Invalid, unknown, or repeated query parameters, after authentication |
| 401 | No authenticated viewer |
| 403 | Inactive account, removed advisor, unsupported role, missing staff target, or forbidden student access |
| 404 | Student/term/schedule missing, inconsistent schedule references, or a schedule hidden from its student |
| 409 | More than one current term and no explicit term selection |
| 500 | Unexpected failure; details are logged server-side and a generic error is returned |

All handler responses use `Cache-Control: private, no-store` and `Vary: Cookie`.
No passwords, full user documents, internal validation issues, or Mongoose
documents are returned. There are no schedule mutation endpoints in this work.

## Schedule persistence details

The new model implements fields already described by the database specification:

| Field | Validation/default |
| --- | --- |
| `studentId`, `academicYear` | Required; existing shared format patterns |
| `term` | Required ObjectId reference to `terms` |
| `season` | Optional existing term-season enum |
| `studentType` | Required `normalStudent` or `advisingStudent` |
| `studyGroup` | Number at least 1 when present; default `null` |
| `status` | Existing schedule-status enum; default `draft` |
| `version` | Number at least 1; default 1 |
| `reopenReason` | Default `null` |
| `totalCreditHours` | Nonnegative number; default 0 |
| `hasBachelorProject` | Default `false` |
| `validationStatus` | `isValid` defaults to `false`; `issues` defaults to an empty array |
| `assignedSlots` | Empty array by default; each slot requires code, slot ID, type, day, start/end, and room |
| `createdAt`, `updatedAt` | Mongoose timestamps |

Assigned slots use the existing day/type enums and 24-hour `HH:mm` time format.
They have no separate MongoDB subdocument `_id`. Format validation does not
certify chronological order, overlap freedom, course completeness, or all
academic rules; those remain the schedule writer's responsibility.

The model declares a unique student/term index and a supporting
student/academic-year/season index. Index enforcement against the team's live
database has not been verified; existing duplicate records must be resolved by
the database owner before a unique index can be successfully established.
Schema fields for credit totals, bachelor projects, and reopening do not mean
the corresponding write features have been implemented.

## UI behavior and design

The header shows the student, term/year, status, version, optional study group,
and days off. A review-ready schedule is labeled as awaiting review rather than
finalized. Staff draft views show a notice explaining student visibility.

The timetable uses six teaching-day columns, with rows for actual meeting start
times. Multiple meetings sharing a cell remain separate cards. Lecture,
tutorial, and lab colors use the existing peach, yellow, and mint design
tokens. Each card also has a text type label, so color is not the sole signal.
There are no editing, dropping, or slot-swapping actions yet.

The screen uses shared spacing/color tokens and a bounded desktop width. On
small screens only the timetable scrolls horizontally. The table has semantic
headers and a labeled keyboard-focusable scroll region; loading/error states
use status semantics. These checks are not a full accessibility audit.

Changing student/term or refreshing immediately hides the previous result.
Obsolete requests are aborted and ignored; window focus triggers another read.
There is no polling, subscription, or localStorage schedule cache. Changes made
elsewhere therefore appear on refresh or window focus, not through a live push.

The screen distinguishes loading, sign-in required, access denied, unavailable,
and connection/server failure states. Connection/server failures offer retry.
The home link currently points to `/`; a real sign-in link awaits the login
owner's route. Term selection is supported through the URL, not a dropdown.

## Remaining integration and scope

Before requirement 31 can be accepted end to end:

1. The login owner connects the session adapter and supplies the final sign-in
   route. Verify expiry, logout, deactivation, and advisor removal against real
   accounts.
2. The data owners supply matching users, dated terms, catalogue courses, and
   schedules through the team's fixture/writer process. No seed was added here.
3. Verify actual MongoDB reads, reference consistency, the unique index, and
   each allowed/denied role and workflow state with those records.
4. The schedule-writing owners implement their validation/finalization flows.
   The reader relies on their certification for review-ready/processed data.

Open specification issues remain the student-ID format discrepancy, the
definition of teaching days/days off, and selected-course persistence for later
draft-writing work. This implementation retains existing shared constants and
does not resolve those issues by changing colleagues' contracts.

Requirements 32, 33, 34, and 49 remain separate future work. Continue the agreed
one-requirement-per-commit approach after the relevant requirement is approved;
do not bundle those mutations into the requirement 31 reader.

## Verification

```powershell
npm.cmd run lint
node node_modules/next/dist/bin/next typegen
node node_modules/typescript/bin/tsc --noEmit --incremental false
node --import ./tests/register-typescript.mjs --test tests/schedule.test.ts
```

The test-only TypeScript loader uses Node's `registerHooks` (Node 22.15+ or a
newer supported release). Verified locally with Node 25.2.1; the application's
Node runtime requirement is unchanged. No test dependency or lockfile change.

Tests cover ownership, each staff role, hidden/reopened drafts, review validity,
inactive accounts, removed advisors, term ambiguity, Cairo date rollover,
multiple meetings, missing course names, model defaults/index metadata, response
sanitization, caching headers, query validation, and semantic/escaped rendering.
They use an injected repository and do not mutate a live database.

Verification results for this change: 26 tests passed, lint passed, generated
route types and TypeScript passed. Desktop and an exact 390px mobile viewport
were inspected in headless Edge; the mobile page stays within the viewport and
only the calendar scrolls horizontally. The real unauthenticated screen renders
its sign-in state. Production HTTP checks returned 404 for the fictional preview,
401 for the schedule API, and 200 for both page shells.

The production build passed with network access for the existing Google Fonts
imports and a process-only `MONGODB_URI=mongodb://127.0.0.1:27017/req31_build_check`.
That URI only satisfies the pre-existing course-offering module's import-time
configuration check; no MongoDB connection/seed was performed. A normal build
without `MONGODB_URI` still fails in the unchanged shared database helper. Set
your real development URI in `.env.local`; never commit credentials.

Before calling the requirement complete: connect the real session, seed the
documented shared records using the team's fixture process, verify a real
MongoDB read for each role/status, and check the per-student/term unique index.
