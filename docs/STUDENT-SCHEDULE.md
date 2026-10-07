# Student Schedule — requirements 31–33

## Current state (7 October 2026)

Implemented the weekly schedule UI, registered-course and credit-hour summary,
selectable course slot details, read API, schedule model/repository/service,
visibility rules, and live MongoDB connection. The configured Atlas database was
successfully reached and contains all documented collections. Atlas now contains
one linked fictional student, term, catalogue, published offerings, group
template, and processed schedule for previewing the complete requirements 31–33
read path. The one-time seed files were removed after the records were verified.

**End-to-end requirements 31–33 acceptance is still pending requirement 1
authentication and the team's real records.** The login teammate has not
implemented authentication yet. The protected schedule endpoint therefore
returns 401 before querying MongoDB, as intended. The fictional preview records
do not substitute for production login and data-owner verification.

Requirements 34 and 49 are not implemented by this change. Reading a
schedule never changes assignments, capacity, validation, or workflow status.

The requirement 31 reader is committed as `00b4731`, and requirement 32 is
committed as `2abd2e5`. Requirement 33 extends the same protected response and
presentation flow on `feature/student-schedule-req33`.
The database connection cleanup and health API described here are included in the
committed requirement 32 baseline inherited by this branch.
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
- `/student/schedule/preview`: **development only**, database-backed fictional
  timetable. It calls the same schedule service and repository as the protected
  API with a fixed preview identity and term. It does not alter or authenticate
  the real schedule endpoints and returns 404 outside `NODE_ENV=development`.
  Run `npm.cmd run dev` to review the existing Atlas preview records.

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
- Requirement 33 reads the meeting snapshots already stored under
  `schedules.assignedSlots`. Writers do not need a second detail collection or
  duplicated field, but every saved meeting must include its component type,
  day, start/end times, room, and distinct slot ID.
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
database connection helper, and package-lock.json were not edited.
The pre-existing local package-lock.json change is not part of this implementation.

## Component and backend boundaries

```text
student/schedule/page.tsx or students/[studentId]/schedule/page.tsx
  -> StudentScheduleScreen -> useStudentSchedule -> read API
  -> StudentScheduleView
       -> ScheduleHeader
       -> WeeklySchedule -> ScheduleSlotCard
       -> RegisteredCoursesCard -> CourseSlotDetails

read API -> session adapter + Zod query validator
         -> ScheduleService -> ScheduleRepository -> Schedule / shared collections

development preview -> fixed fictional viewer + explicit preview term
                    -> ScheduleService -> ScheduleRepository -> MongoDB
                    -> StudentScheduleView
```

The HTTP handler factory in `src/lib/weekly-schedule-handler.ts` keeps error/status
mapping and authentication injectable for tests. Business authorization stays in
the service. No Mongoose documents or private user fields are sent to the UI.
The shared database helper connects only when a repository, health check, or the
development preview calls it. Unauthenticated protected schedule responses do
not open a MongoDB connection.

Design uses existing tokens. The six teaching days and student-ID regex are
reused unchanged from `src/constants`; documentation conflicts remain open.
"Days off" means unused days among the supported Saturday–Thursday teaching days.
Both `draft` and `reopened` are hidden, covering the existing reopening ambiguity.

## File-by-file explanation

The table covers all three implemented requirements. Paths are relative to the repository root.

| File | Responsibility |
| --- | --- |
| `src/types/schedule.types.ts` | Shared TypeScript contracts: trusted viewer identity, student, term, catalogue-course and registered-course summaries, assigned course-slot DTO, persistence read record, API response, query, and injectable repository interface. Reuses the existing `IScheduleSlot` and enum types. |
| `src/models/Schedule.ts` | Mongoose schema for the existing documented `schedules` collection, assigned-slot subdocuments, defaults, timestamps, and indexes. Reuses an already registered `Schedule` model during reloads. |
| `src/repositories/schedule.repository.ts` | Reads MongoDB, projects only needed fields, serializes IDs, and batches course title/credit-hour lookup. Contains persistence details, not access decisions. |
| `src/lib/db.ts` | Shared lazy Mongoose connection cache plus native database access and a safe ping function. This file is also used by Course Offerings. |
| `src/services/schedule.service.ts` | Enforces ownership, staff scope, account status, term selection, record consistency, and student visibility; deduplicates registered course codes, validates catalogue credit hours and the stored total, associates each course with its persisted assigned meetings, and constructs the weekly response. |
| `src/validators/schedule.validator.ts` | Strict Zod query validation using the shared student-ID format and a 24-character hexadecimal term ID. Rejects unknown query fields. |
| `src/utils/schedule.utils.ts` | Pure helpers for timetable sorting, teaching days off, and today's university date in `Africa/Cairo`. |
| `src/lib/schedule-session.ts` | Authentication integration point. Currently returns `null`; the login owner connects a verified session here. |
| `src/lib/weekly-schedule-handler.ts` | Injectable HTTP handler: resolves identity, validates queries, rejects duplicate parameters, maps service errors to HTTP statuses, and applies private response headers. |
| `src/app/api/schedules/weekly/route.ts` | Thin Node.js route that wires the session adapter, repository, service, and GET handler together. |
| `src/lib/database-health-handler.ts` | Testable health handler that maps a successful ping to 200 and any unavailable database to a generic 503 response. |
| `src/app/api/health/database/route.ts` | Dynamic Node.js health route that wires the handler to the shared MongoDB ping. |
| `src/hooks/useStudentSchedule.ts` | Browser fetching, loading/error state, request cancellation, manual refresh, and refresh on window focus. |
| `src/components/student-schedule/studentScheduleScreen.tsx` | Live screen controller: navigation, refresh button, loading and error states, and successful view composition. |
| `src/components/student-schedule/studentScheduleView.tsx` | Client-side presentation composition: header, meeting-type legend, weekly timetable, selected-course state, and the responsive course-list/detail layout. Does not fetch or authorize. |
| `src/components/student-schedule/registeredCoursesCard.tsx` | Requirements 32–33 student-only presentation: one selectable row per unique registered course, canonical course name, individual credit hours, empty state, and total registered hours. |
| `src/components/student-schedule/courseSlotDetails.tsx` | Requirement 33 detail panel: groups the selected course's persisted meetings into separate lecture, tutorial, and lab columns and shows day, full time range, room, and explicit empty component states. |
| `src/components/student-schedule/scheduleHeader.tsx` | Student identity, academic term/year, workflow status, optional study group, version, days off, and review/draft notices. |
| `src/components/student-schedule/weeklySchedule.tsx` | Accessible six-day table, rows grouped by actual start time, empty states, and horizontal calendar scrolling. |
| `src/components/student-schedule/scheduleSlotCard.tsx` | One meeting's course code/name, lecture/tutorial/lab type, start/end times, and room. |
| `src/app/student/schedule/page.tsx` | Student page entry point and metadata; forwards an optional term to the screen. |
| `src/app/students/[studentId]/schedule/page.tsx` | Student-specific page entry point and metadata; forwards route student ID and optional term. Authorization still happens in the API. |

Development support currently present in the working tree:

| File | Purpose and boundary |
| --- | --- |
| `src/app/student/schedule/preview/page.tsx` | Development-only Server Component that supplies the stable fictional viewer and term identifiers to the production schedule service/repository, then renders the resulting database DTO. It does not call the protected HTTP endpoint or weaken its authentication. |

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
| `src/app/student/schedule/preview/page.tsx` | Originally added fictional course-credit fixtures and a matching total for requirement 32. The later database-preview setup described above replaced those in-page fixtures. |
| `AGENTS.md` | Adds this feature document to the context map and records the requirement 32 handoff in Recent context. |

One new feature component was added:
`src/components/student-schedule/registeredCoursesCard.tsx`. It does not fetch,
authorize, calculate, or write data; it only renders the validated DTO.

`src/models/Schedule.ts`, `src/lib/db.ts`, shared constants, global CSS, existing
UI primitives, package files, and the database specification were not changed for
requirement 32. The existing model already defines `totalCreditHours`, so no new
database field or migration was required. No seed or live database document was
created, updated, or deleted as part of the requirement 32 implementation; the
later development-preview seed is isolated below.

## Exact requirement 33 shared-file changes

Requirement 33 continues through the same private requirement 31–32 read path.
It introduces no second endpoint and does not accept a course code from the URL:
the backend supplies only assigned meetings belonging to the already-authorized
schedule, and selection is local presentation state.

| Shared file | Exact requirement 33 change |
| --- | --- |
| `src/types/schedule.types.ts` | Added `RegisteredCourseSlot`, a browser-safe view of an existing assigned slot without its repeated course code. Added `assignedSlots` to every student-facing `RegisteredCourse`. Authentication, query, persistence, and staff contracts are unchanged. |
| `src/services/schedule.service.ts` | Sorts the persisted assigned slots once, then attaches each slot to its matching registered course by exact course code. It returns slot ID, type, day, start/end times, and room. Ownership, workflow visibility, catalogue validation, and total-credit validation are unchanged. |
| `src/components/student-schedule/registeredCoursesCard.tsx` | Changed each course row into a native, keyboard-operable button; added controlled selected state, `aria-pressed`, a shared detail-panel relationship, focus treatment, and clear Selected/View slots text. Credit-hour behavior is unchanged. |
| `src/components/student-schedule/studentScheduleView.tsx` | Became the narrow client boundary that owns only the selected course code, resolves it against the current response, and composes a responsive master-detail layout with courses on the left and details on the right. The panels stack on smaller screens. Fetching and authorization remain outside this component. |
| `src/app/student/schedule/preview/page.tsx` | Originally added fictional assigned-slot arrays to the in-page fixtures. The later database-preview setup removed those arrays and now loads the stored Atlas records through the real repository/service path. |
| `docs/STUDENT-SCHEDULE.md` | Expanded the feature contract, workflow, UI behavior, verification record, shared-file audit, and colleague handoff through requirement 33. |
| `AGENTS.md` | Added one dated Recent context entry pointing future agents to this detailed handoff. |

One feature component was added:
`src/components/student-schedule/courseSlotDetails.tsx`. It groups the selected
course's meetings into separate columns in the shared `SLOT_TYPES` order and shows
day, full time range, and room. Missing lecture/tutorial/lab categories are
stated explicitly instead of being hidden. It does not fetch, authorize, infer
assignments, or write data.

No requirement 33 changes were needed in `src/models/Schedule.ts`,
`src/repositories/schedule.repository.ts`, `src/validators/schedule.validator.ts`,
`src/lib/weekly-schedule-handler.ts`, `src/app/api/schedules/weekly/route.ts`,
`src/lib/db.ts`, shared constants, global CSS, UI primitives, or package files.
The existing schedule model and repository already read every required detail
from `schedules.assignedSlots`. No schema field, collection, index, migration,
seed, live database document, mutation route, capacity value, or workflow state
was created or changed by the core requirement 33 implementation. The later
one-time preview-data setup was performed separately.

## Database-backed development preview

The preview now proves the same read boundaries used by the application instead
of constructing a `WeeklySchedule` object in the page. Its server-side path is:

```text
preview page
  -> fixed development-only viewer and explicit preview term
  -> ScheduleService (access, workflow, catalogue, credit-total rules)
  -> ScheduleRepository
  -> users + terms + schedules + courses in MongoDB
  -> serialized WeeklySchedule
  -> StudentScheduleView and its child components
```

The one-time setup also wrote matching `course_offerings` and
`schedule_templates` documents. The current reader intentionally uses the
assigned-slot snapshot in `schedules`, while those extra records preserve the
documented source references for future offering/template writers. The setup
utility and its JSON input were removed after successful insertion and a repeat
idempotency check, at the user's direction. The fixture account has no usable
password and the page is unavailable outside development.

Seeded relationships:

| Collection | Preview records and relationship |
| --- | --- |
| `users` | Student `00-00001`, used by `schedules.studentId` and the preview viewer contract |
| `terms` | Winter 2026/2027, referenced by offerings, template, and schedule |
| `courses` | CSEN 701, CSEN 703, and CSEN 704 with positive canonical credit hours |
| `course_offerings` | One published offering per course; every schedule/template `slotId` exists here |
| `schedule_templates` | Published CS semester-7 group-1 template containing the same six meetings |
| `schedules` | Processed normal-student schedule with six assigned meetings and a matching 12-hour total |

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
10. The service attaches every sorted assigned meeting to its exact registered
    course. In the browser, selecting that course reveals its lecture, tutorial,
    and lab details; no new request or authorization decision is made on selection.
11. An explicit response object is returned and rendered. Neither fetching nor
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
| `registeredCourses` | Student views only: one unique row per assigned course with `courseCode`, `courseName`, canonical `creditHours`, and `assignedSlots`; each assigned slot contains `slotId`, `type`, `day`, `startTime`, `endTime`, and `room` |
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
displayed total. On large screens the course list sits on the left and the
selected course's details expand on the right; the panels stack on smaller
screens. Each row is a native button. Selecting one marks it visibly and opens
the detail panel, where lecture, tutorial, and lab each have a separate column.
Each meeting shows its day, full start/end time, and room; an unassigned
component type has an explicit empty state. Repeated meetings of the same type
remain separate, while weekly meetings never duplicate a course or its hours.
Staff views omit the requirements 32–33 panel because both requirements are
explicitly for students viewing their own registrations. The course list's empty
state displays zero hours, and the details panel initially prompts for a
selection.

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

Before requirements 31–33 can be accepted end to end:

1. The login owner connects the session adapter and supplies the final sign-in
   route. Verify expiry, logout, deactivation, and advisor removal against real
   accounts.
2. The data owners replace the fictional preview records with the team's real
   users, dated terms, canonical catalogue values, offering/template output, and
   schedules through their fixture/writer process. The preview records are only
   for development review and do not establish production data correctness.
3. Verify schedule reads, reference consistency, the unique index, and each
   allowed/denied role and workflow state with the team's real records.
4. The schedule-writing owners implement their validation/finalization flows.
   The reader relies on their certification for review-ready/processed data.

Open specification issues remain the student-ID format discrepancy, the
definition of teaching days/days off, and selected-course persistence for later
draft-writing work. This implementation retains existing shared constants and
does not resolve those issues by changing colleagues' contracts.

Requirements 34 and 49 remain separate future work. Continue the agreed
one-requirement-per-commit approach after the relevant requirement is approved;
do not bundle those mutations into the requirements 31–33 reader.

## Verification

```powershell
npm.cmd run lint
node node_modules/next/dist/bin/next typegen
node node_modules/typescript/bin/tsc --noEmit --incremental false
curl.exe http://localhost:3000/api/health/database
curl.exe http://localhost:3000/student/schedule/preview
```

Current verification: lint passed without warnings, Next.js route type generation
passed, and TypeScript passed. Two temporary requirement 33 service checks passed:
multiple same-type meetings were retained in stable timetable order under their
registered course, and the student-only course-detail DTO remained absent from a
staff response. Earlier requirement 32 checks covered unique course counting,
missing-credit rejection, stored-total mismatch rejection, and unchanged staff
draft behavior. All temporary test files and routes were removed after their runs,
following the requirement 31 verification workflow.

The Atlas seed transaction completed and its post-write checks verified three
catalogue courses, three published offerings, and six schedule meetings for
student `00-00001`, with a 12-hour stored total. The database-backed preview
returned HTTP 200 through the running application. Its rendered server response
contained the seeded schedule ID, student and term, all three catalogue titles,
the independently calculated 12-hour total, and all six meetings. This verifies
the preview page, service, repository, Mongoose/native database reads, response
assembly, and initial component render together. The protected schedule API
continues to return 401 because authentication is not connected.

The earlier requirement 31 implementation was also checked at desktop and an
exact 390px mobile viewport. Its prior temporary automated tests passed before
the development test files were removed at the user's direction. Interactive
browser automation was unavailable during the requirement 33 run, so its final
course-button interaction still needs a manual browser pass through the documented
development preview. There are no standalone schedule test files in the current tree.

Before calling the requirements accepted end to end: connect the real session,
add the team's real records, verify a schedule read for each role/status, and
check the per-student/term unique index under the schedule-writing workflow.
