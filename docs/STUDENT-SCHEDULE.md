# Student Schedule — requirements 31–32

## Current state (7 October 2026)

Implemented the weekly schedule UI, registered-course and credit-hour summary,
read API, schedule model/repository/service, visibility rules, and live MongoDB connection. The configured Atlas database was
successfully reached and contains all documented collections. The `users`,
`terms`, `courses`, and `schedules` collections are currently empty, so a real
schedule cannot be returned until the team's data is added.

**End-to-end requirements 31–32 acceptance is still pending requirement 1
authentication and representative database records.** The login teammate has
not implemented authentication yet. The protected schedule endpoint therefore
returns 401 before querying MongoDB, as intended.

Requirements 33, 34, and 49 are not implemented by this change. Reading a
schedule never changes assignments, capacity, validation, or workflow status.

The requirement 31 reader is committed as `00b4731`. Requirement 32 extends the
same protected response and presentation flow on `feature/student-schedule-req32`.
The database connection cleanup and health API described here predate requirement
32 and remain current working changes that have not been committed or pushed.
Every Student Schedule source file listed below now starts with a short file-level
overview comment so its responsibility is visible before reading its implementation.

## Routes and local review

- `/student/schedule`: the signed-in student's current schedule.
- `/students/<studentId>/schedule`: authorized staff view, also safe for a student
  opening their own ID. Student identity is always checked on the server.
- Both support `?term=<MongoDB ObjectId>` for an explicitly selected term.
- `GET /api/schedules/weekly?studentId=<optional>&term=<optional>`: private,
  non-cacheable read API. Students default to their own ID; staff must specify one.
- `GET /api/health/database`: performs a real MongoDB ping and returns only
  `connected` or a generic 503 response. It never returns the URI, database name,
  collection names, credentials, or server error details.
- The health route is optional development and operations support. Requirements
  31 and 32 do not require it, and the schedule feature does not call or depend
  on it. It exists only to distinguish a database connection problem from empty
  schedule data while setup and integration are still in progress.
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
`season`, `termStart`, `termEnd`; courses `code`, `title`, `creditHours`. Courses
are fetched in one batch by exact canonical code. Staff draft views keep the
requirement 31 fallback title when catalogue data is incomplete. A student view
returns 409 instead of displaying a misleading requirement 32 summary when a
registered course, title, or positive numeric `creditHours` value is missing.
Resolve missing references before grading.

The schedule writer must persist `schedules.totalCreditHours` as the sum of the
unique registered courses' canonical catalogue values. The reader independently
calculates the total and rejects a mismatch. Multiple lecture, tutorial, or lab
meetings for one course count once. Contact hours are never substituted for
credit hours.

When shared repositories exist, replace these read projections through the
`ScheduleReadRepository` interface. Preserve the client response contract.

### Database connection

The shared `src/lib/db.ts` reads `MONGODB_URI` at connection time, caches the
Mongoose connection and in-progress promise across Next.js development reloads,
and clears rejected connections so a later request can retry. It exports:

- `connectToDatabase()` for repositories using Mongoose models;
- `getDatabase()` for repositories using projected native collection reads;
- `pingDatabase()` for the health endpoint.

Missing configuration and connection failure have named server-side errors.
Neither error includes the URI. The helper no longer throws merely because a
module was imported during a build; configuration is checked when database work
is actually requested. The existing Google DNS fallback for Atlas SRV lookup is
preserved.

The `.env.local` file is correctly located at the repository root. It is ignored
by Git and must stay there; never move it into `src` or commit the connection URI.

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
The shared database helper connects only when a repository or health check calls
it. Unauthenticated schedule responses and the development preview do not open a
MongoDB connection.

Design uses existing tokens. The six teaching days and student-ID regex are
reused unchanged from `src/constants`; documentation conflicts remain open.
"Days off" means unused days among the supported Saturday–Thursday teaching days.
Both `draft` and `reopened` are hidden, covering the existing reopening ambiguity.

## File-by-file explanation

The table covers both requirements. Paths are relative to the repository root.

| File | Responsibility |
| --- | --- |
| `src/types/schedule.types.ts` | Shared TypeScript contracts: trusted viewer identity, student, term, catalogue-course and registered-course summaries, persistence read record, API response, query, and injectable repository interface. Reuses the existing `IScheduleSlot` and enum types. |
| `src/models/Schedule.ts` | Mongoose schema for the existing documented `schedules` collection, assigned-slot subdocuments, defaults, timestamps, and indexes. Reuses an already registered `Schedule` model during reloads. |
| `src/repositories/schedule.repository.ts` | Reads MongoDB, projects only needed fields, serializes IDs, and batches course title/credit-hour lookup. Contains persistence details, not access decisions. |
| `src/lib/db.ts` | Shared lazy Mongoose connection cache plus native database access and a safe ping function. This file is also used by Course Offerings. |
| `src/services/schedule.service.ts` | Enforces ownership, staff scope, account status, term selection, record consistency, and student visibility; deduplicates registered course codes, validates catalogue credit hours and the stored total, and constructs the weekly response. |
| `src/validators/schedule.validator.ts` | Strict Zod query validation using the shared student-ID format and a 24-character hexadecimal term ID. Rejects unknown query fields. |
| `src/utils/schedule.utils.ts` | Pure helpers for timetable sorting, teaching days off, and today's university date in `Africa/Cairo`. |
| `src/lib/schedule-session.ts` | Authentication integration point. Currently returns `null`; the login owner connects a verified session here. |
| `src/lib/weekly-schedule-handler.ts` | Injectable HTTP handler: resolves identity, validates queries, rejects duplicate parameters, maps service errors to HTTP statuses, and applies private response headers. |
| `src/app/api/schedules/weekly/route.ts` | Thin Node.js route that wires the session adapter, repository, service, and GET handler together. |
| `src/lib/database-health-handler.ts` | Testable health handler that maps a successful ping to 200 and any unavailable database to a generic 503 response. |
| `src/app/api/health/database/route.ts` | Dynamic Node.js health route that wires the handler to the shared MongoDB ping. |
| `src/hooks/useStudentSchedule.ts` | Browser fetching, loading/error state, request cancellation, manual refresh, and refresh on window focus. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Live screen controller: navigation, refresh button, loading and error states, and successful view composition. |
| `src/components/student-schedule/studentScheduleView.tsx` | Presentation composition: header, meeting-type legend, and weekly timetable. Does not fetch or authorize. |
| `src/components/student-schedule/registeredCoursesCard.tsx` | Requirement 32 student-only presentation: one row per unique registered course, canonical course name, individual credit hours, empty state, and total registered hours. |
| `src/components/student-schedule/scheduleHeader.tsx` | Student identity, academic term/year, workflow status, optional study group, version, days off, and review/draft notices. |
| `src/components/student-schedule/weeklySchedule.tsx` | Accessible six-day table, rows grouped by actual start time, empty states, and horizontal calendar scrolling. |
| `src/components/student-schedule/scheduleSlotCard.tsx` | One meeting's course code/name, lecture/tutorial/lab type, start/end times, and room. |
| `src/app/student/schedule/page.tsx` | Student page entry point and metadata; forwards an optional term to the screen. |
| `src/app/students/[studentId]/schedule/page.tsx` | Student-specific page entry point and metadata; forwards route student ID and optional term. Authorization still happens in the API. |

Development support currently present in the working tree:

| File | Purpose and boundary |
| --- | --- |
| `src/app/student/schedule/preview/page.tsx` | Fictional fixture rendered through the presentation components for visual review. Development only; no session, API, or database access. |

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

## Exact requirement 32 shared-file changes

Requirement 32 extends the requirement 31 read path so ownership, workflow
visibility, term resolution, private caching, and refresh behavior stay identical.
These are the exact changes made to existing shared files:

| Shared file | Exact requirement 32 change |
| --- | --- |
| `src/types/schedule.types.ts` | Added the minimal catalogue `ScheduleCourse` projection and browser-safe `RegisteredCourse` DTO; added stored `totalCreditHours` to the repository record; added optional student-only registered-course fields to the weekly API response; replaced `findCourseNames` with `findCourses`. |
| `src/repositories/schedule.repository.ts` | Preserved the pending shared `getDatabase()` integration; included `totalCreditHours` in schedule serialization; changed the one batched catalogue query to project `code`, `title`, and `creditHours`. No collections are written. |
| `src/services/schedule.service.ts` | Preserved all requirement 31 authorization and visibility checks; deduplicates and orders assigned course codes; validates catalogue records; sums canonical hours once per course; compares the sum with stored `schedules.totalCreditHours`; adds student-only DTO fields; keeps staff draft title fallbacks. |
| `src/lib/weekly-schedule-handler.ts` | Added explicit mapping of academic-data inconsistencies to a private 409 response. Authentication, query validation, and other status mappings are unchanged. |
| `src/components/student-schedule/studentScheduleView.tsx` | Composes the new registered-course panel only for a student response with requirement 32 data. Existing header, legend, and calendar remain unchanged. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Gives 409 responses a clear “Schedule data needs attention” title. Existing loading, access, unavailable, and retry states remain unchanged. |
| `src/app/student/schedule/preview/page.tsx` | Adds fictional course-credit fixtures and a matching total so the development-only page can visually verify requirement 32 without authentication or database changes. |
| `AGENTS.md` | Adds this feature document to the context map and records the requirement 32 handoff in Recent context. |

One new feature component was added:
`src/components/student-schedule/registeredCoursesCard.tsx`. It does not fetch,
authorize, calculate, or write data; it only renders the validated DTO.

`src/models/Schedule.ts`, `src/lib/db.ts`, shared constants, global CSS, existing
UI primitives, package files, and the database specification were not changed for
requirement 32. The existing model already defines `totalCreditHours`, so no new
database field or migration was required. No seed or live database document was
created, updated, or deleted.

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
   or the staff-view missing-title fallback. Days off are calculated from slots.
9. For a student view, each unique code becomes one registered-course row. The
   service requires a catalogue title and positive numeric credit-hour value,
   sums those hours once per course, and compares that sum with the schedule's
   persisted `totalCreditHours`. Invalid data returns 409 rather than a false total.
10. An explicit response object is returned and rendered. Neither fetching nor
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
| `registeredCourses` | Student views only: one unique row per assigned course with `courseCode`, `courseName`, and canonical `creditHours` |
| `totalRegisteredCreditHours` | Student views only: server-calculated sum of the unique registered courses |

Errors have the form `{ error: string }`:

| Status | Meaning |
| --- | --- |
| 400 | Invalid, unknown, or repeated query parameters, after authentication |
| 401 | No authenticated viewer |
| 403 | Inactive account, removed advisor, unsupported role, missing staff target, or forbidden student access |
| 404 | Student/term/schedule missing, inconsistent schedule references, or a schedule hidden from its student |
| 409 | More than one current term without selection, incomplete catalogue credit data, or a stored/calculated credit-total mismatch |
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

Below the timetable, a student sees a registered-course card with one row per
unique course code, the catalogue title, its credit hours, and a prominently
displayed total. Repeated weekly meetings never duplicate a course or its hours.
Staff views omit this requirement 32 panel because the requirement is explicitly
for students viewing their own registrations. The empty state displays zero hours.
Requirement 33 course selection and meeting-detail interaction are not included.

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

Before requirements 31–32 can be accepted end to end:

1. The login owner connects the session adapter and supplies the final sign-in
   route. Verify expiry, logout, deactivation, and advisor removal against real
   accounts.
2. The data owners supply matching users, dated terms, catalogue courses with
   real positive `creditHours` values, and schedules whose `totalCreditHours`
   matches the unique registered-course sum, through the team's fixture/writer process. All required collections
   exist, but these four currently contain zero documents. No seed was added here.
3. Verify schedule reads, reference consistency, the unique index, and
   each allowed/denied role and workflow state with those records.
4. The schedule-writing owners implement their validation/finalization flows.
   The reader relies on their certification for review-ready/processed data.

Open specification issues remain the student-ID format discrepancy, the
definition of teaching days/days off, and selected-course persistence for later
draft-writing work. This implementation retains existing shared constants and
does not resolve those issues by changing colleagues' contracts.

Requirements 33, 34, and 49 remain separate future work. Continue the agreed
one-requirement-per-commit approach after the relevant requirement is approved;
do not bundle those mutations into the requirements 31–32 reader.

## Verification

```powershell
npm.cmd run lint
node node_modules/next/dist/bin/next typegen
node node_modules/typescript/bin/tsc --noEmit --incremental false
curl.exe http://localhost:3000/api/health/database
```

Current verification: lint passed, Next.js route type generation passed, and
TypeScript passed. Four temporary requirement 32 service tests passed: unique
course counting across repeated meetings, missing-credit rejection, stored-total
mismatch rejection, and unchanged staff draft behavior. The temporary test files
were removed after the run, following the requirement 31 verification workflow.

A read-only live Atlas check successfully pinged `aclmongodb`,
confirmed all 15 documented collections, and counted zero records in each of the
four Student Schedule source collections. The running application returned 200
and `{ "status": "connected" }` from the health API. The protected schedule API
continued to return 401 because authentication is not connected. No database
documents were created, changed, or deleted during verification.

The earlier requirement 31 implementation was also checked at desktop and an
exact 390px mobile viewport. Its prior temporary automated tests passed before
the development test files were removed at the user's direction; there are no
standalone schedule test files in the current tree.

Before calling the requirement complete: connect the real session, add the
documented shared records using the team's fixture process, verify a schedule
read for each role/status, and check the per-student/term unique index.
