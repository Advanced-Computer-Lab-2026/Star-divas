# Database

Graduation test-season adjustment (11 November): within tagged `graduation-planning-v1` data, GPLN 701/704 now list only Winter and GPLN 802/804 only Spring. Eight unused fixture offerings outside those seasons were unpublished transactionally with `scripts/restrict-graduation-planning-seasons.mjs` (`GRADUATION_FIXTURE_CONFIRM=graduation-planning`, `--apply`; otherwise preview only). No records were deleted, and student/plan/history/seat assignments were preserved. The original seed definitions match the new availability. Script syntax/lint and follow-up preview passed; no unrelated offerings changed.

## Advising filter development fixtures (8 Oct 2026)

`scripts/seed-advising-filter-fixtures.mjs` created nine schedules for `99-91001`–`99-91006`, using existing Winter 2026/2027 and Spring 2027/2028 terms. Winter contains all six: draft, readyForStudentReview, draft, processed, reopened, readyForStudentReview respectively. Spring contains students 3 (processed), 5 (draft), and 6 (readyForStudentReview). Pending Winter requests: mandatory removal for student 1, slot change for student 2, extra hours for student 3. A clearly fictional `DEMO 701` Development Advising Lab course and two published offerings provide linked slots and consistent capacity/credit totals. These are filter fixtures, not evaluation curriculum or eligibility proof. Existing passwords, assignments, and academic history were preserved; the fixture course was added to current courses and student 1's failed list. Inserted fixture documents carry `fixtureTag: advising-filter-fixtures-2026`.

The script defaults to read-only inspection. Applying requires `ADVISING_FIXTURE_CONFIRM=advising-filters` and `--apply`, uses one transaction, and refuses to overwrite existing demo schedules or its course. Current-term workflow reads support both legacy ISO date strings and canonical MongoDB dates without rewriting terms.

## Advisor membership notification read source

The existing `AdvisorEmail` model persists membership email events in `advisor_emails` with `advisorId`, recipient details, `added`, `staffId`, delivery status/attempts, and timestamps. Membership changes record these events in the existing transaction. The advisor notification section reads only the signed-in advisor's events, newest first (up to 50), and exposes event ID, `added`, and `createdAt`. It introduces no additional collection or writes; creating an advisor account directly does not create a membership event.

MongoDB database for the University Schedule Management System. Each section is one collection. Course catalogue data comes from `docs/REQUIREMENTS.md` (catalogue requirements 18–21 and 128, plus the MET and DMET curriculum).

## Standardized Enums and Formats

Canonical values used across MongoDB collections, Mongoose models, and API endpoints. Database enums use camelCase; UI presentation labels map directly to these codes.

### User & Academic Enums
- **User Roles (`UserRole`)**: `normalStudent`, `advisingStudent`, `advisor`, `coordinator`, `administrator` (requirement 1)
- **Account Status (`AccountStatus`)**: `active`, `inactive` (requirements 1, 10)
- **Academic Standing (`AcademicStanding`)**: `good` ("Good Academic Standing"), `probation` ("Probation", GPA $\ge$ 3.70 on GUC scale; requirement 59)
- **Advising Reason (`AdvisingReason`)**: `probation`, `moreThanTwoFailed`, `unattendedCourses`, `undeclaredMajor`, `transfer` (requirement 59)
- **Faculties & Majors**: Faculties `MET`, `DMET`; Majors `CS`, `DMET`

### Term & Course Enums
- **Term Seasons (`Season`)**: `Winter`, `Spring`, `Summer` (transcript makeups: `firstMakeup`, `secondMakeup`; requirements 16, 55)
- **Course Offering Seasons (`CourseOfferingSeason`)**: `Winter`, `Spring`, `SummerRound1` ("Summer round 1"), `SummerRound2` ("Summer round 2"). Only `courses.offeringSeasons` uses these; terms keep `Summer`. The `courses` model also accepts the legacy `Summer` so older records stay valid (requirement 18)
- **Course Types (`CourseType`)**: `core`, `elective`, `huma` (requirement 18)
- **Slot Component Types (`SlotType`)**: `lecture`, `tutorial`, `lab` (requirements 22, 40)
- **Timetable Days**: `Saturday`, `Sunday`, `Monday`, `Tuesday`, `Wednesday`, `Thursday`
- **Scheduling Preference Kinds**: `preferDay`, `avoidDay`, `preferTimeRange`, `avoidTimeRange`, `preferGroup`, `dayOff` (requirements 57–58)

### Workflow & Schedule Enums
- **Workflow Status (Normal Students)**: `scheduleAssigned`, `swapRequestOpen`, `swapCompleted`, `swapWithdrawn`, `swapExpired` (requirement 6)
- **Workflow Status (Advising Students)**: `notStarted`, `draft`, `readyForStudentReview`, `changeRequestPending`, `pendingApproval`, `awaitingPaymentChoice`, `deferredToNextInstallment`, `readyToProcess`, `processed`, `reopened` (requirement 6)
- **Schedule Status (`ScheduleStatus`)**: `draft`, `readyForStudentReview`, `processed`, `reopened` (requirements 31, 80–82)
- **Schedule Activity Actions (`ActivityAction`)**: `processSchedule`, `reopenSchedule`, `readyForReview`, `assignAdvisor`, `removeAdvisor` (requirements 12, 123)

### Requests & Decisions
- **Swap Request Status**: `open`, `completed`, `withdrawn`, `expired` (requirement 38)
- **Slot Change Request Status**: `pending`, `approved`, `rejected`, `withdrawn` (requirement 41)
- **Mandatory Removal Reason**: `firstMakeup`, `secondMakeup`, `completed157Hours`, `restrictedCoursePair` (requirement 64)
- **Request Status (Mandatory Removal / Exit Exam)**: `pending`, `approved`, `rejected` (requirements 69, 109)
- **Graduation Plan Status**: `privateDraft`, `submitted`, `accepted`, `rejected` (requirements 106, 107, 113)

### Financial Enums & Rates
- **Settlement Options**: `wallet`, `gateway`, `installment` (requirements 90–92)
- **Settlement Statuses**: `awaitingPaymentChoice`, `paid`, `deferredToNextInstallment`, `failed`, `cancelled`, `refunded` (requirements 90, 95)
- **Financial Record Types**: `payment`, `deferredCharge`, `refund`, `walletCredit`, `walletDebit` (requirements 89, 102)
- **Financial Record Statuses**: `paid`, `deferred`, `refunded`, `cancelled`, `failed` (requirements 95, 102)
- **Currency & Fixed Rates**: Currency `EGP`; Repeated course: `1000` EGP/hour; New course: `800` EGP/hour (requirement 83)

### Notifications
- **Notification Categories**: `schedule`, `swap`, `financial`, `academic`, `system`
- **Notification Types**: `swapUpdate`, `slotChangeDecision`, `scheduleReady`, `scheduleProcessed`, `scheduleReopened`, `extraHoursDecision`, `paymentConfirmed`, `graduationPlanDecision`, `exitExamDecision`, `deadlineReminder`, `probationWarning` (requirements 117–121)

### Format Patterns
- **Student ID**: `^\d{2}-\d{4,5}$` (e.g. `64-12345` or `64-1234`; requirement 50)
- **Student Email**: `^[a-z0-9.]+@student\.guc\.edu\.eg$` (requirement 1)
- **Staff Email**: `^[a-z0-9.]+@guc\.edu\.eg$` (requirement 1)
- **Academic Year**: `^\d{4}/\d{4}$` (e.g. `2026/2027`; requirement 16)

## courses

One document per course in the catalogue. The curriculum hour columns and the catalogue fields live on the same document.

```js
{
  code: "CSEN 102",
  title: "Introduction to Computer Science",
  lectureHours: 2,
  tutorialHours: 2,
  labHours: 2,
  totalHours: 6,
  creditHours: 6, // 2 lecture + 2 tutorial + 2 lab contact hours
  courseType: "core",
  faculty: "MET",
  placements: [
    { major: "CS", semester: 1 },
    { major: "DMET", semester: 1 }
  ],
  offeringSeasons: [],
  prerequisites: []
}
```

| Field | Meaning |
| --- | --- |
| `code` | Course code, unique. Example: `CSEN 102`, `CHEMp 102`. |
| `title` | Course title from the curriculum table. |
| `lectureHours`, `tutorialHours`, `labHours`, `totalHours` | Contact hours from the curriculum table. On that sheet, 2 hours means 1 lecture, 1 tutorial, or 1 lab. |
| `creditHours` | Equals `lectureHours + tutorialHours + labHours`, as confirmed for the catalogue. It is calculated in the UI, validated by the API, and enforced by the Mongoose model. |
| `courseType` | `core`, `elective`, or `huma`. |
| `faculty` | Faculty that owns the course: `MET` or `DMET`. Imported curriculum courses are MET. |
| `placements` | At least one `{ major, semester }` placement, optionally with `semesterEnd` for a recommended range. Each major appears once. Recommendations do not restrict eligibility. `DMET 502` is semester 5 for DMET and semester 7 for CS; language courses are usually recommended for semesters 1–4. |
| `offeringSeasons` | Unique seasons the course is offered: `Winter`, `Spring`, `SummerRound1`, `SummerRound2`. The admin form and API require at least one and accept only these four. Records saved before the summer split may still hold the legacy `Summer`, which the model still accepts and which means both summer rounds: the edit form preselects both rounds and the details view shows "Summer (both rounds)". The requirement 128 CSV import accepts `Summer round 1`/`SummerRound1`, `Summer round 2`/`SummerRound2`, and maps `Summer` to both rounds. An empty list means the curriculum does not specify seasons; English and German courses are available in every season (the curriculum loader still writes the legacy `Summer`). |
| `prerequisites` | Course codes that must be completed first. The sheet's three prerequisite columns are entries in this list. `X` means the list is empty. |

`code` is the unique lookup key for catalogue create, update, and delete. The guarded curriculum loader updates an existing code or creates a new one in a single transaction, never inserting a duplicate code. It validates the whole batch before writing. Requirement 128 uses the separate administrator CSV endpoint at `POST /api/courses/import`; it validates every row and prerequisite before a transactional upsert, so an invalid row prevents all writes.

Requirements 18–21 are managed by administrators through `/admin/courses` and `/api/courses`. Electives and humanities courses use the same catalogue. The form records lecture, tutorial, and lab contact hours; `totalHours` is calculated as their sum. Prerequisites must refer to existing courses and cannot include the course itself. `src/data/metDmetCurriculum.ts` is imported with `npm run import:curriculum`; it requires `COURSE_CURRICULUM_IMPORT_CONFIRM=met-dmet-curriculum` and `MONGODB_URI`. Academic-history demo seeding must run after the curriculum import and does not overwrite catalogue values.

The import calculates catalogue credit hours from the contact-hour sum. Offering seasons not specified by the curriculum remain empty. Only English and German courses have all three seasons, per the advising clarification; their listed 2/4 hours are stored as tutorial contact hours. English and German sequences are prerequisites in listed order, and semesters 1–4 are a recommendation, not a scheduling restriction. Elective/seminar `xxxx` rows have no unique course code and are not inserted as catalogue courses. The source lists DMET 502 twice with different placements and conflicting total-hour values (0 and 6); the import stores one code with both major placements and calculates the total as 6 from 2 lecture + 2 tutorial + 2 lab hours.

Course create/update requests calculate and validate `creditHours` as the sum of contact hours; users cannot submit an independent credit-hour value. Existing catalogue records are synchronized by the guarded curriculum import.

An administrator may change a course code only if the new code is unique. The course's `_id` remains stable and the code change runs transactionally across every structured code reference: `courses.prerequisites`, `course_offerings.courseCode`, `schedule_templates.slots.courseCode`, `schedules.selectedCourses`, `schedules.assignedSlots.courseCode`, `schedule_swap_requests.registeredCourseCodes`, `slot_change_requests.courseCode`, `users.academicRecord` course-code fields, `users.preferences.ranked.value.courseCode`, `mandatory_course_removal_requests.courseCode`, `extra_hours_requests.courses.code`, `graduation_plans.terms.courses`, and `exit_exam_requests.courseCode`. ObjectId references and slot identifiers remain unchanged. Delete is rejected while any course or historical workflow data references the course. Multi-collection rename and delete require MongoDB transaction support.

## users

Own Profile read contract (requirements 4 and 15, 9 Oct 2026): the profile repository selects only identity, role/account status, the current student fields, and `assignedAdvisorId` from this collection. The advisor reference is resolved against an advisor user and returned as name/email plus availability; assignment/history are never rewritten. Staff have no student section. The current schedule status comes from the existing `schedules` row for the student and current term, with term lookup shared with Student Schedule. Profile introduces no schema, collection, index, or migration. See [docs/PROFILE.md](PROFILE.md) for the public DTO, missing-data states, and verification.

One document per person who can log in. Students keep their academic record on this document. Advisors, coordinators, and administrators use only the account fields, plus `inAdvisingSystem` for advisors.

```js
{
  fullName: "Salma Hassan",
  email: "salma.hassan@student.guc.edu.eg",
  passwordHash: "<hash>",
  role: "advisingStudent",
  accountStatus: "active",
  resetOtp: null,

  studentId: "64-12345",
  faculty: "MET",
  major: "CS",
  currentSemester: 7,
  studyGroup: 1,
  academicStanding: "good",
  gpa: 1.2,

  assignedAdvisorId: "<user id>",
  advisorHistory: [
    { advisorId: "<user id>", assignedAt: "<date>", unassignedAt: null }
  ],

  workflowStatus: "notStarted",
  blockingStep: null,
  workflowUpdatedAt: null,
  advisingReason: "probation",

  academicRecord: {
    completedHours: 90,
    completed: [
      { code: "CSEN 102", grade: "A", academicYear: "2022/2023", season: "Winter" }
    ],
    current: ["CSEN 701"],
    remaining: ["CSEN 901"],
    failed: ["MATH 301"],
    unattended: []
  },

  preferences: {
    term: "<term_id>",
    ranked: [
      { kind: "avoidDay", value: "Thursday", priority: 1 },
      {
        kind: "preferTimeRange",
        value: { startTime: "08:15", endTime: "13:30" },
        priority: 2
      },
      {
        kind: "preferGroup",
        value: { courseCode: "CSEN 704", groupNumber: 2 },
        priority: 3
      }
    ],
    note: "",
    updatedAt: null
  },

  walletBalance: 0
}
```

```js
{
  fullName: "Noha Adel",
  email: "noha.adel@guc.edu.eg",
  passwordHash: "<hash>",
  role: "advisor",
  accountStatus: "active",
  resetOtp: null,
  inAdvisingSystem: true
}
```

| Field | Meaning |
| --- | --- |
| `email` | Login name, unique. Students end in `@student.guc.edu.eg`. Staff end in `@guc.edu.eg`. |
| `passwordHash` | bcrypt hash. There is no sign-up. Seeded placeholder values cannot log in until `npm run seed:auth` replaces them. |
| `role` | `normalStudent`, `advisingStudent`, `advisor`, `coordinator`, or `administrator`. This is the student type used by the directory filters. |
| `accountStatus` | `active` or `inactive`. Inactive accounts cannot log in. Deactivating keeps the academic and history data. |
| `resetOtp` | `{ codeHash, expiresAt, requestedAt, attempts }` while a reset is in progress, otherwise `null`. `codeHash` is an HMAC-SHA256 of the 6-digit code; the code lasts 10 minutes, is single-use, and is discarded after 5 wrong attempts. `requestedAt` enforces the 60-second resend cooldown. |
| `passwordChangedAt` | Set when a password reset succeeds, otherwise `null`. Sessions issued before it are rejected. |
| `sessionsRevokedAt` | `Date` or `null` (default `null`). Set to the sign-out time by `/api/auth/logout` when the cookie is still valid; only ever moves forward. Sessions issued at or before it (millisecond comparison) are rejected, so signing out ends the account's sessions on every device. A new login is stamped strictly after it. |
| `studentId` | Students only. Format `xx-xxxxx`, for example `64-12345`. |
| `currentSemester` | Recommended-plan semester, such as `7`. |
| `studyGroup` | Standard schedule group number for a normal student. |
| `academicStanding` | `good` or `probation`. On the GUC scale, probation is a GPA of 3.70 or above. |
| `assignedAdvisorId` | Current advisor for an advising student (Reference to `users._id`, `mongoose.Schema.Types.ObjectId`, ref: `users`). |
| `advisorHistory` | Earlier assignments. Reassigning an advisor keeps this list with `advisorId` referencing `users._id` (`mongoose.Schema.Types.ObjectId`, ref: `users`). |
| `workflowStatus` | Calculated by the system from completed actions. Advisors do not edit it. Normal students use Schedule Assigned, Swap Request Open, Swap Completed, Swap Withdrawn, and Swap Expired. Advising students use Not Started, Draft, Ready for Student Review, Change Request Pending, Pending Approval, Awaiting Payment Choice, Deferred to Next Installment, Ready to Process, Processed, and Reopened. |
| `blockingStep` | The action the workflow is waiting on. |
| `advisingReason` | `probation`, `moreThanTwoFailed`, `unattendedCourses`, `undeclaredMajor`, or `transfer`. |
| `academicRecord` | Completed attempts, current codes, remaining codes, failed codes, and unattended codes. A transcript for one year is this list filtered by `academicYear`. Makeup results use season `firstMakeup` or `secondMakeup`. |
| `preferences` | Latest term-scoped scheduling wishes and a note. `term` references `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Ranked entries use unique continuous priorities and one of `preferDay`, `avoidDay`, `preferTimeRange`, `avoidTimeRange`, `preferGroup`, or `dayOff`. Day values use a timetable day; time-range values use `{ startTime, endTime }` in 24-hour `HH:mm`; group values use `{ courseCode?, groupNumber }`. They never override academic or scheduling rules. |
| `walletBalance` | Current wallet amount. The payment lines themselves belong in `financial_records`. |
| `inAdvisingSystem` | Advisors only. `false` after a coordinator removes them. Their old actions stay in `schedule_activity`. |

Requirement 10: Administrators can activate or deactivate Normal Student and Advising Student accounts from the student directory. The status update changes only `accountStatus` (and clears an in-progress password-reset OTP when deactivating); it does not delete or rewrite academic, scheduling, workflow, advisor, or audit history. Only active administrators may use `PATCH /api/students/[studentId]/account-status`; coordinators can view account status but cannot change it.

Credit-hour allowance and bachelor-project eligibility are calculated from semester, GPA, and `academicRecord`. They are not stored fields.

The coordinator student directory derives workflow status, blocking step, and last update from the current-term schedule, swap, slot-change, mandatory-removal, and extra-hours records. It must not treat a user-editable `workflowStatus` value as authoritative. Pending actions take precedence over completed request history.

Requirement 122: Coordinator `/coordinator/workflow` calls `GET /api/coordinator/workflow` and reads the same current-term records and system-derived student workflow as the directory. It groups every Normal Student and Advising Student by student type, work/request type, and assigned Advisor. Entries include open and completed group swaps (completed swaps are shown for both participants), advising draft/review/processing states, pending slot-change and approval requests, and approved extra-hours settlement states. Students without a current request still appear with their derived workflow status and blocking step. The dashboard is read-only and never writes the `users.workflowStatus` field.

## terms

One document per academic term. Offerings, advising, and whole-schedule swaps use these dates. Values are calendar dates stored as MongoDB dates at UTC midnight. Advising and swap deadlines remain open through the selected date in the `Africa/Cairo` time zone; an action is blocked on the following Cairo calendar day.

Administrators create terms and may update the six date fields at any time, including after a term starts or a deadline passes. Updated deadlines take effect immediately; changing an elapsed deadline may therefore reopen the affected action until the revised deadline passes. Academic year and season identify the term and are not editable through the date-update operation.

Term date ranges must not overlap, the two academic-year values must be consecutive, and term start/end dates must belong to one of those two years. Both creation and date updates enforce these rules because current-term schedule, profile, advising and directory reads require one unambiguous term. The 9 Oct 2026 data repair normalized all six legacy date-string fields to MongoDB `Date` values and moved three test terms into their labelled academic years while preserving their IDs and every reference. Winter 2026/2027 is now the only current term.

```js
{
  academicYear: "2026/2027",
  season: "Winter",
  termStart: "2026-09-13",
  termEnd: "2027-01-21",
  teachingStart: "2026-09-20",
  teachingEnd: "2027-01-07",
  advisingDeadline: "2026-09-18",
  swapDeadline: "2026-09-25"
}
```

| Field | Meaning |
| --- | --- |
| `academicYear` | Year label, such as `2026/2027`. |
| `season` | `Winter`, `Spring`, or `Summer`. Together with `academicYear`, this identifies the term. |
| `termStart`, `termEnd` | The term's own start and end, inclusive calendar dates. |
| `teachingStart`, `teachingEnd` | The inclusive teaching period. Calendar sync uses this window, which must fall within the term. |
| `advisingDeadline` | The deadline date is inclusive in Cairo time. Starting on the following Cairo calendar day, advising edits and pre-processing slot-change requests are blocked. |
| `swapDeadline` | The deadline date is inclusive in Cairo time. Starting on the following Cairo calendar day, a normal student cannot submit or complete a whole-schedule swap. |

## course_offerings

One document per course offered in an academic term (requirements 22–27). It defines instructors, eligible cohorts, publication status, and scheduled lecture, tutorial, and lab slots with seat capacities.

```js
{
  academicYear: "2026/2027",
  term: "<term_id>",
  season: "Winter",
  courseId: "<course_id>",
  courseCode: "CSEN 102",
  isPublished: false,
  instructors: ["Dr. Mervat", "Dr. Ahmed"],
  eligibleCohorts: [
    { major: "CS", semester: 1 },
    { major: "DMET", semester: 1 }
  ],
  slots: [
    {
      slotId: "CSEN102-W26-L1",
      type: "lecture",
      groupNumber: 1,
      day: "Sunday",
      startTime: "08:30",
      endTime: "10:00",
      room: "C6.201",
      maxCapacity: 60,
      assignedCount: 45,
      remainingCapacity: 15
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `academicYear` | Term year, matching `terms.academicYear` (e.g. `2026/2027`). |
| `term` | Reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Uniquely identifies the academic term. |
| `season` | Optional denormalized season (`Winter`, `Spring`, or `Summer`) matching `terms.season` for direct filtering without population. |
| `courseId` | Reference to `courses._id` (`mongoose.Schema.Types.ObjectId`, ref: `courses`). Uniquely links the offering to its catalogue course. |
| `courseCode` | Reference to `courses.code` (e.g. `CSEN 102`). |
| `isPublished` | `true` or `false`. Only published offerings can be used in schedule generation, graduation planning, or slot-change requests. Duplicated offerings are created as unpublished drafts. |
| `instructors` | Instructor names or emails assigned to this offering. |
| `eligibleCohorts` | Cohort combinations eligible for this offering (`major` and `semester`). |
| `slots` | List of lecture, tutorial, and lab groups for this offering. |
| `slots.slotId` | Unique identifier for the specific slot. |
| `slots.type` | `lecture`, `tutorial`, or `lab`. |
| `slots.groupNumber` | Group identifier for the slot (e.g. `1`, `2`). |
| `slots.day` | Day of the week (`Saturday` through `Thursday`; Saturday is a valid slot day). |
| `slots.startTime`, `slots.endTime` | Slot timing in 24-hour format (e.g. `08:30`, `10:00`). |
| `slots.room` | Room or lab location (e.g. `C6.201`). |
| `slots.maxCapacity` | Total available seats for the slot. |
| `slots.assignedCount` | Number of students currently enrolled in the slot. |
| `slots.remainingCapacity` | Calculated by the system (`maxCapacity - assignedCount`). Updated atomically during registration and swaps. |

Compound unique lookup index is `{ term: 1, courseCode: 1 }` (along with `{ academicYear: 1, season: 1, courseCode: 1 }`). An offering or slot cannot be deleted if `assignedCount > 0`, and unpublishing is blocked if it would invalidate active schedules.

## schedule_templates

One document per standard schedule template created by Coordinators for normal students (requirements 28–30). Each template binds an academic term, major, semester, and study group to a fixed set of lecture, tutorial, and lab slots from published course offerings.

```js
{
  academicYear: "2026/2027",
  term: "<term_id>",
  season: "Winter",
  faculty: "MET",
  major: "CS",
  semester: 7,
  studyGroup: 1,
  isPublished: true,
  slots: [
    {
      courseCode: "CSEN 701",
      slotId: "CSEN701-W26-L1",
      type: "lecture",
      day: "Sunday",
      startTime: "08:30",
      endTime: "10:00",
      room: "C6.201"
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `academicYear` | Term year, matching `terms.academicYear` (e.g. `2026/2027`). |
| `term` | Reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Uniquely identifies the academic term. |
| `season` | Optional denormalized season (`Winter`, `Spring`, or `Summer`) matching `terms.season` for direct filtering without population. |
| `faculty` | Faculty owning the curriculum (e.g. `MET`). |
| `major` | `CS` or `DMET`. |
| `semester` | Cohort semester level (e.g. `1` through `10`). |
| `studyGroup` | Group number (e.g. `1`, `2`, `3`). |
| `isPublished` | `true` or `false`. A student's processed schedule can only be created from a published template (requirement 30). |
| `slots` | Weekly timetable slots comprising this group's schedule. |
| `slots.courseCode` | Reference to `courses.code`. |
| `slots.slotId` | Reference to the slot's `slotId` in `course_offerings.slots`. |
| `slots.type` | `lecture`, `tutorial`, or `lab`. |
| `slots.day` | Day of the week (`Saturday` through `Thursday`; Saturday is a valid slot day). |
| `slots.startTime`, `slots.endTime` | Slot timing in 24-hour format (e.g. `08:30`, `10:00`). |
| `slots.room` | Room or lab location (e.g. `C6.201`). |

Compound unique lookup index is `{ term: 1, major: 1, semester: 1, studyGroup: 1 }` (along with `{ academicYear: 1, season: 1, major: 1, semester: 1, studyGroup: 1 }`).

## schedules

One document per student weekly schedule per academic term (requirements 30–33, 48, 60, 62, 71–74, 76–82). Normal students receive an automatically processed schedule from their group template. Advising students follow a managed workflow (`draft` → `readyForStudentReview` → `processed` → `reopened`). Reopening increments `version` and requires `reopenReason`.

6 Nov permission correction, approved after the full-workbook review: only Coordinators write standard templates or assign normal-student groups (28–30); only Advisors/Coordinators perform the six advising slot/lifecycle mutations (76–82). Administrators retain read access under 31, including template/term lookup reads. `WeeklySchedule.canEditSchedule` is a server-derived DTO capability, not a stored permission or schema field. The specific Administrator/Coordinator extra-hours reversal transaction under 102 still performs its required related schedule cleanup. Historical schedule activity with an Administrator actor remains readable; no historical data, model field or index changed for this correction.

```js
{
  studentId: "64-12345",
  academicYear: "2026/2027",
  term: "<term_id>",
  season: "Winter",
  studentType: "advisingStudent",
  studyGroup: null,
  status: "readyForStudentReview",
  version: 1,
  reopenReason: null,
  totalCreditHours: 18,
  hasBachelorProject: false,
  validationStatus: {
    isValid: true,
    issues: []
  },
  selectedCourses: ["CSEN 102"],
  assignedSlots: [
    {
      courseCode: "CSEN 102",
      slotId: "CSEN102-W26-L1",
      extraHoursRequestId: null,
      type: "lecture",
      day: "Sunday",
      startTime: "08:30",
      endTime: "10:00",
      room: "C6.201"
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `studentId` | Reference to `users.studentId` (e.g. `64-12345`). |
| `academicYear` | Term year, matching `terms.academicYear` (e.g. `2026/2027`). |
| `term` | Reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Uniquely identifies the academic term. |
| `season` | Optional denormalized season (`Winter`, `Spring`, or `Summer`) matching `terms.season` for direct filtering without population. |
| `studentType` | `normalStudent` or `advisingStudent`. |
| `studyGroup` | Group number for normal students; `null` for advising students. |
| `status` | `draft`, `readyForStudentReview`, `processed`, or `reopened`. Normal students are directly `processed`. |
| `version` | Version counter starting at 1. Incremented each time a processed schedule is reopened (requirements 82 and 123). |
| `reopenReason` | Mandatory explanation recorded when an Advisor or Coordinator reopens a processed schedule (requirement 82). |
| `totalCreditHours` | Calculated sum of credit hours of all assigned courses. |
| `hasBachelorProject` | `true` if the bachelor project is included (requirement 60). |
| `bachelorProjectSeason` | `Winter` or `Spring` when the project is included. `null` otherwise. |
| `selectedCourses` | Draft course selections. Each entry has `courseCode` and `inclusion`: `mandatory`, `eligible`, or `bachelorCompanion`. |
| `validationStatus` | System validation record (requirement 79). Contains `isValid` (boolean) and `issues` (list of strings or objects detailing timetable clashes, missing slots, prerequisite errors, or capacity limits). A draft cannot transition to `readyForStudentReview` while `isValid` is `false`. |
| `selectedCourses` | Course codes intentionally selected in an advising draft, including courses whose meeting slots have not yet been assigned (requirements 62 and 71–74). New builder-created drafts store an empty array; this field deliberately has no schema default so older schedule records without it remain distinguishable. Selected codes are included in calculated course hours and updated during catalogue course-code renames. |
| `assignedSlots` | Weekly timetable slots assigned to the student. |
| `assignedSlots.courseCode` | Reference to `courses.code`. |
| `assignedSlots.slotId` | Reference to the offering's `slotId` in `course_offerings.slots`. |
| `assignedSlots.extraHoursRequestId` | Optional reference to the `extra_hours_requests._id` that added this slot; `null` for ordinary schedule assignments. Requirement 91 writers must tag every extra-hours slot so a later reversal can remove only those additions. |
| `assignedSlots.type` | `lecture`, `tutorial`, or `lab`. |
| `assignedSlots.day` | Day of the week (`Saturday` through `Thursday`; Saturday is a valid slot day). |
| `assignedSlots.startTime`, `assignedSlots.endTime` | Slot timing in 24-hour format (e.g. `08:30`, `10:00`). |
| `assignedSlots.room` | Room or lab location (e.g. `C6.201`). |

Compound unique lookup index is `{ studentId: 1, term: 1 }` (along with `{ studentId: 1, academicYear: 1, season: 1 }`).

## multi_way_swap_proposals

Sprint 3 Feature 2 (7 Dec 2026). `MultiWaySwapProposal` registers `multi_way_swap_proposals`. Each document stores `term` (ObjectId ref `terms`), unique directed `cycleKey`, exactly three `participants` (`studentId`, `requestId` ref `schedule_swap_requests`, `scheduleId` ref `schedules`, `scheduleVersion`, `fromGroup`, `toGroup`), `confirmations` (distinct confirming student IDs), `status` (`pending`, `completed`, `declined`, `expired`), optimistic `version`, `createdAt`, nullable `completedAt`, and `updatedAt`. Participants form a directed three-group cycle and remain private. No duplicated course-code snapshot is stored: source requests retain their existing registered course-code contract.

Indexes: unique `{ cycleKey: 1 }`, `{ "participants.studentId": 1, term: 1, createdAt: -1 }`, and `{ term: 1, status: 1 }`. Cycle keys canonicalize cyclic rotations of the three request IDs and include the term; reversed directions are separate proposals. Declined/expired keys remain retained, so the same source-request cycle is not offered repeatedly. Pending stale/deadline expiration is also derived on reads without GET writes.

Final confirmation atomically rotates the three schedules' complete slots/groups, increments schedule versions, updates user groups, completes all three original swap requests, completes the proposal and publishes notifications. No seat counts change. Each original request records its own destination `matchedGroup`/`matchedScheduleId`, while `matchedWithStudentId` remains null for this three-way operation. This preserves own-request history without inventing a two-way accepter. The matching-theme student workspace is `/student/swaps`; new notifications use its term-specific URL. Its term reader joins only the owning Normal Student's processed schedules to existing term metadata. No existing-row migration accompanies the feature. See [Student Schedule](STUDENT-SCHEDULE.md#three-way-group-swap-backend-7-dec-2026).

## schedule_swap_requests

One document per normal student whole-schedule swap request (requirements 34–39). A normal student can submit one active request by choosing desired groups for their term. Requesters remain anonymous to other students browsing open requests. Completing a swap atomically exchanges both students' group assignments and slots.

```js
{
  requesterStudentId: "64-12345",
  requesterScheduleId: "<schedule_id>",
  academicYear: "2026/2027",
  term: "<term_id>",
  season: "Winter",
  currentGroup: 1,
  desiredGroups: [2, 3],
  registeredCourseCodes: ["CSEN 701", "CSEN 702", "CSEN 703"],
  status: "open",
  matchedWithStudentId: null,
  matchedScheduleId: null,
  completedAt: null,
  submittedAt: "2026-09-14T09:00:00Z"
}
```

| Field | Meaning |
| --- | --- |
| `requesterStudentId` | Reference to `users.studentId`. Anonymous when other students view open requests (requirement 36). |
| `requesterScheduleId` | Reference to `schedules._id` (`mongoose.Schema.Types.ObjectId`, ref: `schedules`) of the requester's processed schedule (requirement 35). |
| `academicYear` | Term year, matching `terms.academicYear` (e.g. `2026/2027`). |
| `term` | Reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Uniquely identifies the academic term. |
| `season` | Optional denormalized season (`Winter`, `Spring`, or `Summer`) matching `terms.season` for direct filtering without population. |
| `currentGroup` | Group number auto-populated from the requester's processed schedule (requirement 35). |
| `desiredGroups` | Destination study group numbers selected by the requester. |
| `registeredCourseCodes` | Current course codes of the student. Used to enforce exact subject match (requirements 34 and 36). |
| `status` | `open`, `completed`, `withdrawn`, or `expired` (requirement 38). |
| `matchedWithStudentId` | Reference to `users.studentId` of the student who completed the swap; `null` while open. |
| `matchedScheduleId` | Reference to `schedules._id` (`mongoose.Schema.Types.ObjectId`, ref: `schedules`) of the accepting student's processed schedule; `null` while open (requirement 37). |
| `completedAt` | Timestamp when the swap was completed. |
| `submittedAt` | Timestamp of submission. |

A student may have at most one active (`status: "open"`) request per term. All uncompleted requests expire after `terms.swapDeadline`.

Implementation (5 Nov 2026): `ScheduleSwapRequest` registers `schedule_swap_requests`. A unique partial index on `{ requesterStudentId, term }` where `status: open` enforces one active request. Open browsing uses an explicit anonymous DTO. History is available to both participants; `matchedGroup` (nullable Number) captures the accepter's original group so later schedule changes do not erase the completed exchange's group details. Expired status is calculated from the current inclusive Cairo deadline on request and directory reads without GET writes; an expired row may remain stored as `open`, and submission/completion always recheck the term deadline. If an accepter has their own open request, completion marks it `withdrawn` in the same transaction (user-approved policy).

Swapping exchanges both schedules' entire `assignedSlots` and `studyGroup`, increments both versions and synchronizes `users.studyGroup`. Per-slot counts remain unchanged because this is a two-person exchange, even for full/shared meetings. Transactional term/offering revision writes serialize against deadline/publication changes, and user revision writes serialize against reassignment/account changes. No subjects or credit totals change.

## slot_change_requests

One document per advising-student slot-change request (requirements 40–48). Available while an advising schedule is `readyForStudentReview` and before `terms.advisingDeadline`. The student requests changing one assigned slot and can include an optional preference note. Advisors and Coordinators review alternative slots against capacity and timetable clashes. Approval atomically updates both slot capacities and the student's schedule.

```js
{
  studentId: "64-12345",
  advisorId: "<user_id>",
  academicYear: "2026/2027",
  term: "<term_id>",
  season: "Winter",
  courseOfferingId: "<offering_id>",
  courseCode: "CSEN 102",
  componentType: "tutorial",
  currentSlotId: "CSEN102-W26-T1",
  preferenceNote: "Prefer Tuesday morning slot due to commute",
  status: "pending",
  approvedSlotId: null,
  responseNote: null,
  resolvedBy: null,
  submittedAt: "2026-09-16T14:30:00Z",
  resolvedAt: null
}
```

| Field | Meaning |
| --- | --- |
| `studentId` | Reference to `users.studentId`. |
| `advisorId` | Reference to `users._id` of the student's assigned advisor (`mongoose.Schema.Types.ObjectId`, ref: `users`). Enables direct Advisor filtering (requirements 43 and 45). |
| `academicYear` | Term year, matching `terms.academicYear` (e.g. `2026/2027`). |
| `term` | Reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Uniquely identifies the academic term. |
| `season` | Optional denormalized season (`Winter`, `Spring`, or `Summer`) matching `terms.season` for direct filtering without population. |
| `courseOfferingId` | Reference to `course_offerings._id` (`mongoose.Schema.Types.ObjectId`, ref: `course_offerings`) defining available alternative slots (requirement 47). |
| `courseId` | Reference to `courses._id` (`mongoose.Schema.Types.ObjectId`, ref: `courses`). |
| `courseCode` | Reference to `courses.code` (e.g. `CSEN 102`). |
| `componentType` | Component type being changed: `lecture`, `tutorial`, or `lab` (requirement 40). |
| `currentSlotId` | Reference to `course_offerings.slots.slotId` currently assigned to the student. |
| `preferenceNote` | Optional note from the student mentioning desired day or group (requirement 40). |
| `status` | `pending`, `approved`, `rejected`, or `withdrawn` (requirement 41). |
| `approvedSlotId` | Reference to the replacement `slotId` chosen by the Advisor upon approval (requirements 41 and 48). |
| `responseNote` | Optional note provided by the Advisor/Coordinator when resolving the request (requirement 48). |
| `resolvedBy` | Reference to `users._id` of the staff member who approved or rejected the request (`mongoose.Schema.Types.ObjectId`, ref: `users`); `null` while pending. |
| `submittedAt` | Submission timestamp. |
| `resolvedAt` | Decision timestamp. |

A schedule cannot be processed while any slot-change request for the student remains `pending` (requirement 81).

Implementation (5 Nov 2026): `SlotChangeRequest` registers `slot_change_requests`, with a unique partial pending index on `{ studentId, term, courseCode, currentSlotId }` and staff status/date/Advisor lookup indexes. `courseCode` disambiguates slot identifiers belonging to different offerings. A missing assigned Advisor is recorded as `null`; Coordinators can still review the request. Staff authorization uses the student's **current** assigned Advisor, while `advisorId` preserves the submission-time Advisor for filtering/history.

6 Nov read-contract clarification: the details DTO enriches the stored original/replacement slot IDs with their currently published offering definitions and the resolver's display name when available. It does not add persisted meeting snapshots or rewrite past decisions. Missing/unpublished definitions remain unavailable rather than fabricated. The weekly reader also projects existing deadline fields to derive request availability; no collection/schema migration is introduced.

Submission records the existing slot, course, component and offering server-side and increments the schedule version to serialize with processing; it changes no timetable or seat. Approval validates the full review-ready timetable, exact same-course/component replacement, published offering, Cairo deadline, current assignment and capacity, then releases the old seat, reserves the new seat, replaces one meeting, increments the schedule version and resolves the request in one transaction. `assignedSlots.extraHoursRequestId` is retained. The schedule remains `readyForStudentReview`. Pending withdrawal/rejection remain possible after the deadline because neither changes the timetable. Processing rechecks pending requests **inside** its transaction. Search is literal and case-insensitive across student ID/name/course, filters combine, submission-date bounds use Cairo calendar dates, and pages contain at most 20 records.

`npm run test:schedule-requests:persistence` is explicitly opt-in: with `SCHEDULE_REQUEST_TEST_CONFIRM=isolated-database` and a supplied `MONGODB_URI`, it replaces only the URI's database name with a freshly generated `acl_req_test_<UUID>` name, checks the target, tests real transactional races/rollback and deletes only that temporary database. `SCHEDULE_REQUEST_BROWSER=1` also starts a production server against that same isolated database and tests real login/UI flows. It never seeds the source database; outbound SMTP is disabled in the browser test server.

## mandatory_course_removal_requests

One document per mandatory course removal or deferral request submitted by an Advisor (requirements 64–69). Failed and unattended courses are mandatory unless an approved removal applies (requirement 61). Coordinators approve or reject with a response note, which unflags the course from the student's mandatory list.

```js
{
  studentId: "64-12345",
  advisorId: "<user_id>",
  academicYear: "2026/2027",
  term: "<term_id>",
  season: "Winter",
  courseId: "<course_id>",
  courseCode: "MATH 301",
  reason: "secondMakeup",
  explanation: "Eligible for second makeup exam since student has only one failed course",
  status: "pending",
  coordinatorNote: null,
  resolvedBy: null,
  submittedAt: "2026-09-14T11:00:00Z",
  resolvedAt: null
}
```

| Field | Meaning |
| --- | --- |
| `studentId` | Reference to `users.studentId`. |
| `advisorId` | Reference to `users._id` of the submitting advisor (`mongoose.Schema.Types.ObjectId`, ref: `users`). |
| `academicYear` | Term year, matching `terms.academicYear` (e.g. `2026/2027`). |
| `term` | Reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Uniquely identifies the academic term. |
| `season` | Optional denormalized season (`Winter`, `Spring`, or `Summer`) matching `terms.season` for direct filtering without population. |
| `courseId` | Reference to `courses._id` (`mongoose.Schema.Types.ObjectId`, ref: `courses`). |
| `courseCode` | Reference to `courses.code` (e.g. `MATH 301`). |
| `reason` | Reason category: `firstMakeup`, `secondMakeup`, `completed157Hours`, or `restrictedCoursePair` (requirement 64). |
| `explanation` | Justification text provided by the Advisor. |
| `status` | `pending`, `approved`, or `rejected`. |
| `coordinatorNote` | Response note provided by the Coordinator upon resolution (requirement 69). |
| `resolvedBy` | Reference to `users._id` of the Coordinator who resolved the request (`mongoose.Schema.Types.ObjectId`, ref: `users`); `null` while pending. |
| `submittedAt` | Submission timestamp. |
| `resolvedAt` | Decision timestamp. |

Implementation (10 Nov 2026): Advisors submit from the student rules page. Coordinators list, search, filter, open, and decide at `/coordinator/mandatory-removals`. Approval removes the course from `draft` and `reopened` schedules in the same transaction. Search matches a student ID, course code, or advisor name or email, and combines with advisor, status, and Cairo submission-date filters.

## extra_hours_requests

Requirement 95 history reader: own active Advising Student or active Advisor/Coordinator reads existing request decisions, notes, timestamps and settlement/reversal fields through narrow projections; financial outcomes are separately scoped by both studentId and extraHoursRequestId. No new fields, collections, backfill or read-side writes. Stable descending date/_id paging; recommended all-decision list index { studentId: 1, submittedAt: -1, _id: -1 } complements the approval/decision-filtered index; FinancialRecord request/createdAt/_id index supports outcome paging. Index provisioning remains explicit. Prior overwritten decisions/intention changes without audit evidence are not reconstructed. See PROFILE-MILESTONE-2 for contracts and verification.

Requirement 93 adds optional `paymentReconciliationRequired` (boolean) / `paymentReconciliationAt` (Date), set on late/conflicting verified gateway success. Such requests cannot start payment, retry, choice/deferral or new extra-course assignment until reviewed. Retry atomically replaces gatewayAttemptId with a new linked attempt, increments paymentChoiceVersion and returns a verified failed/cancelled request to awaitingPaymentChoice; it does not activate hours/debit wallet. Own DTO now exposes gatewayAttemptId and the review flag only, not provider secrets.

Manual-test fixture (10 November 2026, user-requested shared setup): tagged request `5df78f35fe8b9d4f754e24d3` (`fixtureTag: omar-manual-88-90-91-20261110`) is a separate synthetic approved DMET 706 request for student `64-10001`: four hours × EGP 800 = EGP 3,200. Existing pending request and EGP 5,000 balance were unchanged. No financial record was created. Declared payment-attempt/reference indexes were explicitly provisioned. Helper `scripts/seed-profile-payment-manual-test.mjs` is guarded/idempotent and refuses cleanup after use. See PROFILE-MILESTONE-2 for exact manual steps and verification.

Requirement 91: optional `gatewayAttemptId` (ObjectId ref `extra_hours_payment_attempts`), `activatedAt` (successful settlement Date), `entitlementRevision` (assignment/refund conflict counter). Payment links the financial record, sets paid/method and increments paymentChoiceVersion atomically. Current status and matching record determine entitlement, not activation timestamp alone. Checkout claim prevents alternative settlement/choice. No implicit index creation. See [Milestone 2](PROFILE-MILESTONE-2.md).

Requirement 90 choice fields (10 November 2026): optional `paymentChoice` = `payNow|nextInstallment|null`, optional `paymentChoiceVersion` = nonnegative integer, optional `paymentChoiceUpdatedAt` = Date. Historical missing fields read as null/0 without migration. `PATCH /api/extra-hours/[id]/choice` atomically sets intention/timestamps and increments the matching version only for the owning approved `awaitingPaymentChoice` request with no financial record, settlement option or reversal. A saved intention is not `settlementOption` and does not change financial status or activate entitlement. Requirements 91/92 must revalidate the authoritative request in their financial transaction and transition the financial outcome only after actual payment/deferred confirmation. Existing staff readers/refunds retain their contracts. No new collection or shared migration.

Requirement 88 reader (10 November 2026): `GET /api/extra-hours/me` reads only the session owner's approved requests using this existing collection. It projects itemized stored approval prices and uses descending `{ submittedAt: -1, _id: -1 }` pagination. Recommended reader index: `{ studentId: 1, coordinatorDecision: 1, submittedAt: -1, _id: -1 }`, to provision explicitly with the approval writer; the read route never creates storage/indexes or mutates missing fields. Missing settlement state or inconsistent arithmetic is unavailable data, not a synthetic Awaiting Payment Choice state. No schema migration or shared data write was performed. See [Milestone 2](PROFILE-MILESTONE-2.md).

One document per extra credit hours request submitted by an Advisor (requirements 83–88, 90–96). Non-probation students may request extra hours up to 34 total hours. Hours cost EGP 1,000 for repeated courses and EGP 800 for new courses. Coordinators approve or reject; upon approval, students choose to pay now (wallet/gateway) or defer to the next installment.
One document per extra credit hours request submitted by an Advisor (requirements 83–88, 90–96). Probation students are ineligible. For requirements 83 and 87, the service calculates the applicable maximum using the student's selected-course hours, outstanding requests, current-semester allowance, and the graduation exception. Repeated courses cost EGP 1,000 per hour and new courses cost EGP 800 per hour. Coordinators approve or reject with a note; approval sets `settlementStatus` to `awaitingPaymentChoice` but does not itself add hours or courses to the usable schedule.

```js
{
  studentId: "64-12345",
  advisorId: "<user_id>",
  academicYear: "2026/2027",
  term: "<term_id>",
  season: "Winter",
  requestedHours: 4,
  courses: [
    {
      courseId: "<course_id>",
      code: "MATH 301",
      creditHours: 2,
      isRepeat: true,
      pricePerHour: 1000,
      subtotal: 2000
    },
    {
      courseId: "<course_id>",
      code: "CSEN 901",
      creditHours: 2,
      isRepeat: false,
      pricePerHour: 800,
      subtotal: 1600
    }
  ],
  totalCost: 3600,
  eligibilityChecks: {
    probation: false,
    graduatingWithinOneYear: false,
    standardAllowance: 24,
    selectedHours: 18,
    maximumTotalHours: 27,
    requestedHoursWithinLimit: true
  },
  coordinatorDecision: "pending",
  coordinatorNote: null,
  settlementOption: null,
  settlementStatus: null,
  financialRecordId: null,
  resolvedBy: null,
  submittedAt: "2026-09-15T10:00:00Z",
  resolvedAt: null,
  withdrawnBy: null,
  withdrawnAt: null,
  reversalReason: null,
  reversedBy: null,
  reversedAt: null
}
```

| Field | Meaning |
| --- | --- |
| `studentId` | Reference to `users.studentId`. |
| `advisorId` | Reference to `users._id` of the submitting advisor (`mongoose.Schema.Types.ObjectId`, ref: `users`). |
| `academicYear` | Term year, matching `terms.academicYear` (e.g. `2026/2027`). |
| `term` | Reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Uniquely identifies the academic term. |
| `season` | Optional denormalized season (`Winter`, `Spring`, or `Summer`) matching `terms.season` for direct filtering without population. |
| `requestedHours` | Total extra credit hours requested. |
| `courses` | Itemized list of courses included in the extra hours request. |
| `courses.courseId` | Reference to `courses._id` (`mongoose.Schema.Types.ObjectId`, ref: `courses`). |
| `courses.code` | Course code from `courses.code`. |
| `courses.creditHours` | Credit hours for this course. |
| `courses.isRepeat` | `true` if course was previously failed/taken; `false` if new course. |
| `courses.pricePerHour` | EGP 1,000 for repeated courses; EGP 800 for new courses (requirement 83). |
| `courses.subtotal` | Calculated subtotal (`creditHours * pricePerHour`). |
| `totalCost` | Total charge for the extra hours. |
| `eligibilityChecks` | Server-calculated snapshot of probation, graduation estimate, standard allowance, already selected hours, maximum total and whether the request fit the limit at submission/approval. |
| `coordinatorDecision` | `pending`, `approved`, `rejected`, or `withdrawn` (requirements 87 and 96). |
| `coordinatorNote` | Response note provided by Coordinator. |
| `settlementOption` | Chosen settlement: `wallet`, `gateway`, `installment`, or `null` until chosen (requirements 90–92). |
| `settlementStatus` | `awaitingPaymentChoice`, `paid`, `deferredToNextInstallment`, `failed`, `cancelled`, or `refunded` (requirements 90 and 95). |
| `financialRecordId` | Reference to `financial_records._id` (`mongoose.Schema.Types.ObjectId`, ref: `financial_records`) created upon payment or installment confirmation; `null` until settled (requirements 90 and 94). |
| `resolvedBy` | Reference to `users._id` of the Coordinator who approved or rejected the request (`mongoose.Schema.Types.ObjectId`, ref: `users`); `null` while pending. |
| `submittedAt` | Submission timestamp. |
| `resolvedAt` | Coordinator approval or rejection timestamp. |
| `withdrawnBy`, `withdrawnAt` | Submitting Advisor and timestamp for a pending request withdrawal (requirement 96). |
| `reversalReason`, `reversedBy`, `reversedAt` | Audit details set when a paid charge is refunded or a deferred charge is cancelled (requirement 102). The approved decision remains as historical state; `settlementStatus` becomes `refunded` or `cancelled`. |

The "graduating within one year" flag currently means current semester 9 or 10, as clarified by the user; review this assumption before relying on it as a final academic policy. Advisor withdrawal is permitted only while the request is pending and only by its submitting Advisor. Coordinator approval alone does not activate extra hours; hours and courses are applied to the usable schedule only after payment or installment confirmation (requirements 87, 91, and 92).

Indexes declared by `src/models/ExtraHoursRequest.ts`: `{ studentId: 1, term: 1, submittedAt: -1 }`, `{ advisorId: 1, submittedAt: -1 }`, `{ coordinatorDecision: 1, submittedAt: -1 }`, and `{ settlementOption: 1, settlementStatus: 1, submittedAt: -1 }`. The model sets `autoIndex: false`; no index provisioning is performed by application startup.

## university_installments

Requirement 92 provisional explicit installment configuration (team policy discussion pending). Canonical server-only model `UniversityInstallment`, registered as `university_installments`, autoCreate/autoIndex disabled. Fields: `_id` ObjectId, `label` required string up to 160 characters, `dueAt` required Date, `studentIds` array of university IDs, `active` boolean, `version` nonnegative integer, optional `fixtureTag`, timestamps. Index `{ studentIds: 1, active: 1, dueAt: 1, _id: 1 }` is provisioned explicitly. Resolver selects the earliest active future installment scoped to the current student, with ID tie-break. Configuration writers must increment version; confirmations also advance it to serialize changes. No guessed term-based billing dates or normal-request provisioning.

Meeting source `9be05533c569a3183f7063af` is labelled synthetic, December 1 2026 10:00 UTC (12:00 Cairo), scoped only to `64-10001`, created by guarded `scripts/seed-installment-meeting-test.mjs`. No charge or wallet change was made during preparation. Cleanup refuses used/linked configuration. Details/manual test in PROFILE-MILESTONE-2.

## extra_hours_payment_attempts

Requirement 93 extends status with `cancelled` and `reconciliation`, and adds optional terminalVerifiedAt (Date, provider callback proof), previousAttemptId/supersededBy (ObjectId refs to this collection), reconciliationTransactionIds (numeric add-to-set audit array). Retry preserves prior rows/financial failures, requires terminal proof, and serializes old-attempt retirement with request/new-attempt claim. Pending/uncertain attempts are never unlocked blindly. A late superseded success is audited for operational reconciliation without a second application settlement. Genuine provider sandbox validation is still pending configuration.

Diagnostic fixtures for test student 64-10001: failed request eb979f5bba7c4b072eb1c785 and cancelled request 165353ad5e0f266d18d8039b, tagged omar-retry-demo-93-20261110-<status>. Each has one synthetic gateway financial row (failed/cancelled) and an unverified attempt with a reserved negative order ID, never valid callback/payment proof. Guarded helper seed-gateway-retry-manual-test.mjs preserves real financial history and wallet EGP 1,800; cleanup refuses linked/changed use. No actual payment or entitlement was created.

Requirement 91 checkout claims; server-only payment repository, no card/raw callback/billing phone/checkout secret storage. `_id` = ObjectId sent as special_reference; `requestId` and `userId` = ObjectId refs to extra_hours_requests/users; `studentId` = university ID; `amount` = valid EGP approval snapshot; `status` = creating/pending/paid/failed; `orderId` = provider numeric order/null; `transactionId` = verified numeric transaction/null; `createdAt`/`updatedAt` = Dates. Unique partial `{ orderId: 1 }` with `{ orderId: { $type: "number" } }`, plus `{ requestId: 1, createdAt: -1 }`, provisioned explicitly by the guarded script. `_id` is uniquely indexed by MongoDB. Unknown/unbound callbacks cannot settle via unsigned merchant metadata. Uncertain claims must be reconciled, never cleared by blind timeout/retry. See [Milestone 2](PROFILE-MILESTONE-2.md).

## financial_records

Requirement 97 own-student reader: GET /api/extra-hours/payments/me reads existing records scoped by session-derived studentId and ObjectId extraHoursRequestId, validates each related request belongs to the same student, and returns narrow financial fields through stable descending createdAt/_id paging. Optional method/status filters and owner/filter-bound cursors; standalone/unlinked wallet entries excluded, broken links unavailable. No new fields, collections, migrations, automatic indexes or read-side writes. Recommended all-method reader index { studentId: 1, createdAt: -1, _id: -1 }; explicit provisioning only. Original refunded payment and separate successful refund credit retain their own stored statuses (Refunded and Paid respectively). See PROFILE-MILESTONE-2.

Requirement 92 adds optional `installmentId` (ObjectId ref university_installments), `installmentDueAt` (Date), `installmentVersion` (snapshot integer) and `confirmedAt` (Date), alongside `installmentPeriod` (label). New confirmations use deferredCharge/installment/deferred, reference `EH-D-<requestId>`, no resulting wallet balance. Snapshots stay immutable across config changes. Confirmation and paid entitlement are mutually exclusive; replay adds no charge. Existing cancellation preserves history without wallet credit. Non-installment/historical rows default added fields to null; no migration or invented historical dates.

Requirement 91 writer atomically records wallet debit/resulting balance and paid request; gateway success never debits wallet. Both use `payment` rows with EGP, term and request linkage. Unique references: `EH-W-<requestId>` (wallet), `PM-<transactionId>` (gateway success), `PM-FAIL-<transactionId>` (retained gateway failure). Failed callbacks create no entitlement or successful request financialRecordId. Full unique reference index required; guarded explicit provisioning in `scripts/provision-extra-hours-payments.mjs`. Existing refund semantics unchanged.

One document per financial transaction, payment attempt, deferred charge, or refund (requirements 89–94, 97–102, 127). Directly tracks extra-hours settlement, student wallet ledger history, third-party payment references, and installment charges.

```js
{
  studentId: "64-12345",
  extraHoursRequestId: "<request_id>",
  term: "<term_id>",
  recordType: "payment",
  amount: 3600,
  currency: "EGP",
  settlementOption: "wallet",
  status: "paid",
  referenceNumber: "TXN-9842104",
  installmentPeriod: null,
  resultingWalletBalance: 1400,
  reversalReason: null,
  reversedBy: null,
  receiptUrl: "/receipts/TXN-9842104.pdf",
  createdAt: "2026-09-16T10:15:00Z"
}
```

| Field | Meaning |
| --- | --- |
| `studentId` | Reference to `users.studentId`. |
| `extraHoursRequestId` | Reference to `extra_hours_requests._id` (`mongoose.Schema.Types.ObjectId`, ref: `extra_hours_requests`). |
| `term` | Optional reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). |
| `recordType` | `payment`, `deferredCharge`, `refund`, `walletCredit`, or `walletDebit` (requirements 89 and 102). |
| `amount` | Transaction amount (requirement 83). |
| `currency` | Always `EGP` per the GUC tuition fee schedule (requirement 83). |
| `settlementOption` | `wallet`, `gateway`, or `installment` (requirements 90–92). |
| `status` | `paid`, `deferred`, `refunded`, `cancelled`, or `failed` (requirements 93, 94, 95, and 102). |
| `referenceNumber` | Unique transaction or deferred-charge reference code (e.g. `TXN-9842104` or `DEF-2026-01`). |
| `installmentPeriod` | Name of the installment (e.g. `Spring 2027 Installment`) when deferred; `null` if paid directly (requirement 94). |
| `resultingWalletBalance` | Student's wallet balance after this transaction (for ledger integrity, requirement 89). |
| `reversalReason` | Explanation when an administrator/coordinator refunds a payment or cancels a deferred charge (requirement 102). |
| `reversedBy` | Reference to `users._id` of the administrator or coordinator who refunded or cancelled the transaction (`mongoose.Schema.Types.ObjectId`, ref: `users`); `null` if not reversed (requirement 102). |
| `reversedAt` | Timestamp of the refund or deferred-charge cancellation; `null` if not reversed (requirement 102). |
| `receiptUrl` | Path or URL to the downloadable PDF receipt or deferred confirmation (requirement 94). |
| `createdAt` | Transaction timestamp. |
| `updatedAt` | Mongoose update timestamp. |

Unique lookup index is `{ referenceNumber: 1 }`. A paid transaction cannot be refunded more than once (requirement 102).

The Requirement 98 staff reader also declares `{ extraHoursRequestId: 1, createdAt: -1, _id: -1 }` for newest-first request-linked financial records. The FinancialRecord model has automatic index creation disabled; provision this index explicitly before loading production-scale financial history.

### Requirement 98 staff reader contract (3 November 2026)

`GET /api/financial-records/extra-hours?limit=20&search=...&cursor=...` powers the Coordinator `/coordinator/financial-records` and Administrator `/admin/financial-records` pages. Only active signed-in Coordinators and Administrators may read it; the server rechecks the account and role. The API returns every financial record with an ObjectId `extraHoursRequestId`, including each documented record type, settlement option, and status. It joins the request and student by stored IDs, rejects missing or mismatched references instead of silently omitting records, and exposes only the student name/ID plus request ID/hour count and financial display fields. The relevant date is the financial record's `createdAt` in Cairo time. Pagination is bounded to 1–50 rows, newest first, with a stable timestamp/ObjectId cursor bound to the signed-in staff user and active search. Search is one trimmed, maximum 100-character value: student IDs match exactly, 24-character hexadecimal request IDs match exactly, and transaction/deferred-charge references match case-insensitively as a literal substring. Reference search characters are escaped and are never interpreted as a user-supplied regular expression. The endpoint is read-only and never mutates wallet balances or request state.

Requirement 100 adds optional `fromDate=YYYY-MM-DD`, `toDate=YYYY-MM-DD`, `settlementOption=<documented option>`, and `status=<documented status>` query parameters. The date range filters financial-record `createdAt` using Cairo calendar days; both selected dates are inclusive, and a range with `fromDate` after `toDate` is rejected. Settlement and status choices come from the canonical `SETTLEMENT_OPTIONS` and `FINANCIAL_RECORD_STATUSES` constants. The staff page applies the selected filters together with the active search and resets pagination when applying or clearing them. Every cursor carries and is validated against the complete active filter set as well as staff identity and search, preventing page continuation under a changed query.

Requirement 101 adds a per-row View details action to the results currently displayed by that search/filter page. It opens a native accessible dialog using the existing list response DTO, including student/request, amount/currency, settlement option, reference, record type, optional installment period, Cairo-relevant date, and status. Closing the dialog preserves the current result page and query; no additional API or database read is required.

Requirement 127 adds `GET /api/financial-records/extra-hours/export?format=csv|pdf` for the same active Coordinator/Administrator roles. It accepts the existing search and filter parameters, shares their validation and repository predicates, and exports every matching row in stable cursor batches (not only the current UI page). It deliberately rejects `limit` and `cursor`; the UI sends only the applied search/date/settlement/status filters. Both downloads include the list/detail financial fields plus reversal audit information, with dates shown in Cairo time. CSV cells are quoted and escaped, and spreadsheet-formula-leading values are neutralized. Responses are private/no-store attachments. Empty filtered results still produce a valid header-only CSV or explanatory PDF.

### Requirement 102 reversal contract

`POST /api/financial-records/extra-hours/[id]/reverse` is restricted to active Coordinators and Administrators and requires a same-origin request plus a non-empty audit reason. The action also cancels the linked approved extra-hours request. Inside one MongoDB transaction, the repository re-reads and validates the record, linked request, student/term relationship, exact amount and settlement-option match, settlement state, and the request's course list. Conditional updates prevent a second or stale reversal from committing.

For a paid wallet/gateway payment, the original financial record becomes `refunded` and records `reversalReason`, `reversedBy`, and `reversedAt`. The student's persisted wallet balance is credited exactly once and a separate `refund` record is inserted with `settlementOption: wallet`, a new unique reference, the post-refund balance, and the same audit fields. The original payment remains as the historical debit. The request's settlement status becomes `refunded`; its approval decision is retained.

A missing or invalid `users.walletBalance` is not treated as zero: reversal stops without mutation and returns a wallet-data-unavailable response. The Requirement 98 placeholder fixture deliberately does not initialize wallet balances, so a paid fixture can only exercise reversal after a legitimate balance has been recorded by the wallet/payment setup. Do not initialize a balance from the fixture's transaction amount or resulting-wallet-balance field.

For staff UI testing, `scripts/seed-extra-hours-refund-test.mjs` creates a dedicated Advising Student, a matching standalone `walletCredit` ledger entry for an explicitly labelled EGP 5,000 test opening balance, and an approved paid gateway request/charge. The opening amount is synthetic test data, not real funds; unlike the Requirement 98 fixture, the student's balance has a matching persisted wallet-credit row, so a refund can verify the actual balance update and refund ledger entry. The script does not read or print secrets, generates a random unusable password, and requires `EXTRA_HOURS_REFUND_FIXTURE_CONFIRM=extra-hours-refund` plus `--apply` or `--cleanup`. Run `npm run seed:extra-hours-refund-test -- --apply` only after confirming the `.env.local` database target. It reports the new student ID and payment reference for staff search. Cleanup removes only its tagged student/request/opening credit/payment and a matching refund created by this feature; it refuses cleanup if unrelated records, schedules, or wallet changes are found. Neither operation has been run as part of implementation.

For an unpaid installment `deferredCharge`, the original record and request become `cancelled` and retain the same reversal audit fields. No wallet credit or refund ledger row is created. In both paths, only schedule slots tagged with the request ID are removed, the corresponding offering capacity is released, and schedule credit hours/version are updated transactionally. If a requested course is present without attribution, or catalogue/capacity data cannot be reconciled, the operation fails without committing any mutation. Requirements 90/91 writers must populate `assignedSlots.extraHoursRequestId` for all applied extra-hours slots; legacy untagged matching slots require explicit data repair before reversal.

The detail view exposes reversal reason, staff account ID and reversal time from the financial-record DTO. `npm run test:extra-hours-reversal:persistence` exercises paid refund, deferred cancellation, duplicate reversal and transaction rollback against a disposable local replica set only. It requires `EXTRA_HOURS_REVERSAL_TEST_MONGODB_URI` with an empty database named `acl_extra_hours_reversal_integration_*`; the test skips when the variable is absent and rejects non-local hosts. No shared or remote database was mutated during implementation verification.

The explicitly guarded placeholder fixture is `scripts/seed-extra-hours-financial-records.mjs`. It inserts tagged requests and three tagged `financial_records` rows (paid gateway, deferred installment, and failed gateway) for an existing active Advising Student, using existing Advisor/Coordinator/term/course references. It never writes wallet settlement rows or changes account balances. To use it, load the intended `.env.local` target, set `EXTRA_HOURS_FIXTURE_CONFIRM=extra-hours-records`, and run `npm run seed:extra-hours-financial-records -- --apply`; cleanup uses the same confirmation and `--cleanup`. Review the target database before running either operation. The script requires MongoDB transaction support and refuses duplicate seeds or cleanup when non-fixture records reference its fixture requests.

### Requirement 89 reader contract (9 October 2026)

`src/models/FinancialRecord.ts` now implements this collection, registered as `financial_records`. It declares the unique reference index and `{ studentId: 1, settlementOption: 1, createdAt: -1, _id: -1 }` for wallet pages. Automatic collection/index creation is disabled for this reader; both indexes were explicitly provisioned on the configured empty collection during the 9 October Sprint 1 acceptance audit.

Money remains Number-in-EGP with at most two decimal places. Amounts must be positive; balances nonnegative. A missing current or historical resulting balance is not an implicit zero. `extraHoursRequestId` may be null for a movement unrelated to an extra-hours request; request-based writers must populate it. `term`, reversal details and receipts are optional.

The reader selects `settlementOption: wallet`, `status: paid/refunded`, and record types `payment/refund/walletCredit/walletDebit`. Payments and wallet debits are money out; refunds and wallet credits are money in. Failed/cancelled/deferred records, installment charges and gateway payments are excluded. An original wallet payment remains a debit after its status becomes refunded; the actual wallet refund is a new credit with its own unique reference and post-refund balance.

There must be **one effective wallet row per event**: a payment and a walletDebit are alternative representations, as are a refund and a walletCredit. Do not write both aliases for one movement. The reader cannot safely infer that different references represent one event. Refunds from gateway-origin payments must record their wallet destination on the separate credit row; the original gateway payment stays excluded. No historical data was normalized or modified. Full writer responsibilities, limitations and examples: [WALLET.md](WALLET.md).

## graduation_plans

At most one graduation-plan document per advising student, created by an Advisor (requirements 103–107, 110–114; single-plan rule requested 10 November 2026). Maps every remaining course across future terms within credit hour limits. Private drafts are visible only to the creating Advisor; submitted plans are read-only while awaiting Coordinator review; accepted plans become visible to the student.

```js
{
  studentId: "64-12345",
  advisorId: "<user_id>",
  status: "privateDraft",
  terms: [
    {
      term: "<term_id>",
      academicYear: "2026/2027",
      season: "Winter",
      courses: ["CSEN 701", "CSEN 702", "CSEN 703"],
      termHours: 14
    },
    {
      term: "<term_id>",
      academicYear: "2026/2027",
      season: "Spring",
      courses: ["CSEN 901", "HUMA 1001"],
      termHours: 8
    }
  ],
  exitExamRequestId: "<request_id>",
  coordinatorNote: null,
  reviewedBy: null,
  submittedAt: null,
  reviewedAt: null,
  updatedAt: "2026-09-14T15:00:00Z"
}
```

| Field | Meaning |
| --- | --- |
| `studentId` | Reference to `users.studentId`. |
| `advisorId` | Reference to `users._id` of the creating advisor (`mongoose.Schema.Types.ObjectId`, ref: `users`). |
| `status` | `privateDraft`, `submitted`, `accepted`, or `rejected` (requirements 106, 107, 113). |
| `terms` | Planned term roadmaps covering all remaining courses. |
| `terms.term` | Optional reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`) when targeting an existing configured term. |
| `terms.academicYear` | Future academic year (e.g. `2026/2027`). |
| `terms.season` | Future term season (`Winter`, `Spring`, or `Summer`). |
| `terms.courses` | Course codes assigned to this term. |
| `terms.termHours` | Total planned credit hours for this term (must respect standard or approved limits, requirement 103). |
| `exitExamRequestId` | Reference to `exit_exam_requests._id` (`mongoose.Schema.Types.ObjectId`, ref: `exit_exam_requests`) for the approved exit exam; `null` if none (requirement 107). |
| `coordinatorNote` | Acceptance or rejection note provided by the Coordinator (requirement 113). |
| `reviewedBy` | Reference to `users._id` of the Coordinator who reviewed the plan (`mongoose.Schema.Types.ObjectId`, ref: `users`); `null` while awaiting review. |
| `submittedAt` | Timestamp when submitted by Advisor. |
| `reviewedAt` | Timestamp when accepted or rejected by Coordinator. |
| `updatedAt` | Last edit timestamp. |

`privateDraft` is visible only to the creating Advisor (requirement 106). Once submitted or accepted, the plan is locked against direct edits or deletion (requirements 104 and 105).

The user-requested credit cap also applies when creating/updating a private draft: server-calculated term totals above the live limit return 422 without changing the allocation/version. Submit from the editor first persists the current selections, then submits that saved version. A failed save cannot submit; a final-validation failure leaves the new allocation persisted as a private draft. There are no new persisted fields for this interaction.

The unique `{studentId:1}` index named `graduation_plan_student_unique` enforces one plan across every status, including concurrent creation attempts by different Advisors. The service also checks before inserting and returns 409 instead of overwriting an existing plan. Deleting a private draft frees the student's plan slot; rejected work is corrected under its existing ID. `scripts/ensure-graduation-plan-index.mjs` checks for duplicates without deleting any records; provisioning requires `--apply` and `GRADUATION_PLAN_INDEX_CONFIRM=one-plan-per-student`. Provisioned on the configured database on 10 November after a read-only audit found one plan and no duplicates; all plan records were preserved. Future environments with duplicates must review them before provisioning; the script refuses to choose or delete anyone's work.

User-authorized manual test fixture (10 November): `scripts/seed-graduation-planning.mjs` adds eight `GPLN` course rows, 31 published offerings and the missing Summer 2026/2027 term, tagged `fixtureTag=graduation-planning-v1`. Only student `64-10001` gets the eight new remaining-course codes; the three original remaining/failed course rows have their previously empty `offeringSeasons` filled for Winter/Spring/SummerRound1. No graduation-plan document, prior grade/current/failed record, financial row, schedule assignment or existing offering slot/seat count was changed. The loader uses a transaction, previews by default, requires `GRADUATION_FIXTURE_CONFIRM=graduation-planning` plus `--apply`, and refuses incompatible existing settings rather than overwriting them. These are persisted manual-test records, not production mock fallbacks. The verified 11-course sample fills Winter 21 hours and Spring 18 hours; all three seasons are selectable, and academic validation remains enforced. See [manual fixture and course allocation](GRADUATION.md#ready-to-use-manual-test-data-10-november-2026).

Implementation (10 Nov 2026): `src/models/GraduationPlan.ts` registers `graduation_plans`. Additional fields are `horizonStartTerm` (required ObjectId ref `terms`, fixes the start of the next three-season window), `version` (integer >= 1 for optimistic updates), `createdAt` (timestamp), and `reviews` (retained `{ decision: accepted|rejected, note, by: ObjectId ref users, at: Date }` records). `updatedAt` is managed by Mongoose timestamps. Each implemented `terms.term` is required and refers to a configured term; missing future terms block finalization, while partial drafts may retain only configured terms. Totals are always calculated from catalogue hours, never client input.

Rejection persists **`status=privateDraft`**, retaining `coordinatorNote`, `reviewedBy`, `reviewedAt` and `reviews`; it is excluded from Coordinator/student detail, list and count queries until resubmitted. The legacy `rejected` enum remains compatible but is not a new writable state. Resubmission clears current decision fields but preserves review history. Accepted allocations and recorded hour totals are immutable historical data. Indexes: `{advisorId:1,status:1,submittedAt:-1}`, `{status:1,submittedAt:-1,_id:-1}`, `{studentId:1,status:1}`. See [Graduation](GRADUATION.md) for authoritative live-data rules and isolated verification.

## exit_exam_requests

One document per exit-exam request submitted by an Advisor for an advising student who has exactly one remaining failed course preventing graduation (requirements 108–109, 115). Coordinators approve or reject with a response note. Approval allows the course to be represented by an exit exam in the student's graduation plan.

```js
{
  studentId: "64-12345",
  advisorId: "<user_id>",
  academicYear: "2026/2027",
  term: "<term_id>",
  season: "Winter",
  courseId: "<course_id>",
  courseCode: "MATH 301",
  reason: "Course not offered in final graduation term; no valid placement remaining",
  status: "pending",
  coordinatorNote: null,
  resolvedBy: null,
  submittedAt: "2026-09-14T12:30:00Z",
  resolvedAt: null
}
```

| Field | Meaning |
| --- | --- |
| `studentId` | Reference to `users.studentId`. |
| `advisorId` | Reference to `users._id` of the submitting advisor (`mongoose.Schema.Types.ObjectId`, ref: `users`). |
| `academicYear` | Term year, matching `terms.academicYear` (e.g. `2026/2027`). |
| `term` | Reference to `terms._id` (`mongoose.Schema.Types.ObjectId`, ref: `terms`). Uniquely identifies the academic term. |
| `season` | Optional denormalized season (`Winter`, `Spring`, or `Summer`) matching `terms.season` for direct filtering without population. |
| `courseId` | Reference to `courses._id` (`mongoose.Schema.Types.ObjectId`, ref: `courses`). |
| `courseCode` | Course code of the single remaining failed course (requirement 108). |
| `reason` | Justification explaining why the course cannot be repeated prior to graduation. |
| `status` | `pending`, `approved`, or `rejected` (requirement 109). |
| `coordinatorNote` | Decision response note provided by Coordinator (requirements 109 and 115). |
| `resolvedBy` | Reference to `users._id` of the Coordinator who resolved the request (`mongoose.Schema.Types.ObjectId`, ref: `users`); `null` while pending. |
| `submittedAt` | Timestamp when submitted by Advisor. |
| `resolvedAt` | Timestamp when decided by Coordinator. |

Implementation (10 Nov 2026): `src/models/ExitExamRequest.ts` registers `exit_exam_requests`; all documented identity/term/course/reason/status fields are required. Additional fields: `version` (integer >= 1), Mongoose `createdAt`/`updatedAt`. A partial unique `{studentId:1,term:1,courseCode:1}` index with `status=pending` prevents concurrent duplicate submissions; service checks also disallow a new request covered by an approval for that window. Indexes `{status:1,submittedAt:-1,_id:-1}` and `{advisorId:1,submittedAt:-1}` support queues/history. Approval/rejection is a conditional pending/version update inside a transaction; approval rechecks single-failed-course eligibility. A rejected request stays historical, and the Advisor may submit a revised explanation. The reason is an Advisor attestation reviewed by the Coordinator; an offering's existence does not by itself establish a valid full-workload placement. Neither a request nor an approval marks a course passed. The original academic, scheduling and financial records are unchanged.

## notifications

One document per in-app notification for users across all roles (requirements 5, 117–121). Powers unread alerts, category filters, and direct 1-click navigation links to relevant screens.

```js
{
  recipientId: "<user_id>",
  recipientEmail: "salma.hassan@student.guc.edu.eg",
  recipientRole: "advisingStudent",
  title: "Slot Change Approved",
  message: "Your tutorial slot change for CSEN 102 was approved.",
  category: "schedule",
  relatedEntity: {
    entityType: "slot_change_request",
    entityId: "<request_id>"
  },
  actionUrl: "/student/schedule",
  isRead: false,
  createdAt: "2026-09-16T12:00:00Z",
  readAt: null
}
```

| Field | Meaning |
| --- | --- |
| `recipientId` | Reference to `users._id` of the recipient (`mongoose.Schema.Types.ObjectId`, ref: `users`). |
| `recipientEmail` | GUC email of the recipient (`users.email`). |
| `recipientRole` | `normalStudent`, `advisingStudent`, `advisor`, `coordinator`, or `administrator` (requirement 117). |
| `eventKey` | Stable domain-event identifier (maximum 200 characters), required by the server publisher. Unique per recipient; retries preserve the original content and read state. Optional on older stored records. |
| `title` | Short summary title of the notification. |
| `message` | Detailed body text of the alert. |
| `category` | `schedule`, `swap`, `financial`, `academic`, or `system`. Used for UI icon badges and category filter tabs. |
| `relatedEntity` | Optional backend reference to the affected document (`entityType` and `entityId` as `mongoose.Schema.Types.ObjectId`). |
| `actionUrl` | Optional frontend URL route to navigate the user to when clicked. |
| `isRead` | `false` when new; set to `true` when marked as read (requirement 5). |
| `createdAt` | Notification creation timestamp. |
| `readAt` | Timestamp when marked as read. |
| `updatedAt` | Mongoose update timestamp; publication retries do not change it. |

Implemented by `src/models/Notification.ts`, registered as `notifications`. Indexes:

- `{ recipientId: 1, createdAt: -1, _id: -1 }` for all notifications.
- `{ recipientId: 1, isRead: 1, createdAt: -1, _id: -1 }` for unread counts and read-status pages.
- `{ recipientId: 1, category: 1, createdAt: -1, _id: -1 }` for category pages (read status can further filter).
- Unique `{ recipientId: 1, eventKey: 1 }`, partial on string event keys, for retry deduplication without colliding with legacy records.

The feed queries only the authenticated recipient; role/email snapshots never grant access. Reads project only the UI fields. Mark-read filters by both notification and recipient IDs and changes only an unread record, preserving the first `readAt` on retries. There is no public create, delete, mark-all or arbitrary-recipient endpoint. New coordinator membership events create both the existing `advisor_emails` entry and a feed notification in one transaction. Assignment/reassignment events create `schedule_activity` plus notifications for the student, new advisor and existing previous advisor in one transaction. Event keys use those durable event IDs. Pre-existing audit/outbox history is not silently migrated. Local transactional persistence verification passed; shared index deployment and evaluation-data review remain team responsibilities. See [Notifications](NOTIFICATIONS.md).

## schedule_activity

One document per recorded schedule lifecycle or advisor event (requirements 12, 123–126). Automatically logs schedule status transitions (`draft` → `readyForStudentReview` → `processed` → `reopened`), version changes, reopening reasons, and advisor assignment updates. Entries are immutable and retained even if an advisor account is removed.

```js
{
  studentId: "64-12345",
  scheduleId: "<schedule_id>",
  action: "reopenSchedule",
  scheduleVersion: 1,
  previousStatus: "processed",
  newStatus: "draft",
  staffId: "<user_id>",
  staffName: "Noha Adel",
  staffEmail: "noha.adel@guc.edu.eg",
  staffRole: "advisor",
  reopeningReason: "Student requested slot realignment with elective offering",
  timestamp: "2026-09-17T09:20:00Z"
}
```

| Field | Meaning |
| --- | --- |
| `studentId` | Reference to `users.studentId`. |
| `scheduleId` | Reference to `schedules._id` (`mongoose.Schema.Types.ObjectId`, ref: `schedules`). |
| `action` | Action type: `processSchedule`, `reopenSchedule`, `readyForReview`, `assignAdvisor`, or `removeAdvisor` (requirements 12 and 123). |
| `scheduleVersion` | Schedule version at the time of the action. |
| `previousStatus` | Schedule status prior to this action (`draft`, `readyForStudentReview`, `processed`). |
| `newStatus` | Resulting schedule status after this action. |
| `staffId` | Reference to `users._id` of the staff member performing the action (`mongoose.Schema.Types.ObjectId`, ref: `users`). |
| `staffName` | Full name of the staff member (snapshot for historical audit). |
| `staffEmail` | GUC email of the staff member. |
| `staffRole` | Staff member's role (`advisor`, `coordinator`, `administrator`). |
| `reopeningReason` | Explanation recorded when a processed schedule is reopened (requirements 82 and 123); `null` for other actions. |
| `timestamp` | ISO timestamp when the event was automatically recorded. |

Indexes on `{ studentId: 1, timestamp: -1 }` for student advising history views and `{ action: 1, timestamp: -1 }` for global filtered audits.

### Requirements 123–126 implementation (9 November 2026)

- Model: `src/models/ScheduleActivity.ts` (`strict: false`, because advisor membership code still inserts raw `assignAdvisor`/`removeAdvisor` documents with extra fields such as `advisorId`). It also stores `term` (ref `terms`). Indexes `{ action: 1, timestamp: -1, _id: -1 }` and `{ studentId: 1, timestamp: -1, _id: -1 }`.
- Writer: `scheduleActivityRepository.record(input, session)` in `src/repositories/scheduleActivity.repository.ts`. Called inside the same transaction as the schedule change by `commitProcessSchedule` (`processSchedule`, `readyForStudentReview` → `processed`) and `commitReopenSchedule` (`reopenSchedule`, `processed` → `reopened`, with `reopeningReason`) in `src/repositories/scheduleSlotAssignment.repository.ts`; the service passes the staff member's id, full name, GUC email and role. If the insert fails, the process/reopen rolls back.
- Older reopen entries (6 in Atlas on 9 Nov 2026) used `reason` and stored only `staffId`, without `scheduleVersion`. The reader maps `reason` to the reopening reason, fills missing staff name/email/role from `users` by `staffId`, and shows the version as "Not recorded". They were not rewritten.
- The history lists only `processSchedule` and `reopenSchedule` (requirement 123 scope). Date filters use inclusive Cairo calendar days on `timestamp` (reusing `cairoDateRange`). Search matches a student-ID prefix, or any part of `staffName`/`staffEmail`, or the `_id` of staff accounts whose name/email match (so older entries are found too).

## advising_deadline_reminders

One document per recipient, academic term, deadline date and reminder stage (requirement 121). Written by the reminder check after it publishes the matching in-app notification, so each reminder and its optional email go out at most once. Changing a term's `advisingDeadline` starts a fresh set of reminders for the new date.

```js
{
  recipientId: "<user_id>",
  recipientRole: "advisor",
  term: "<term_id>",
  deadline: "2026-11-15",
  stage: 7,
  openCount: 4,
  notificationId: "<notification_id>",
  emailStatus: "disabled",
  emailAttempts: 0,
  emailMessageId: null,
  emailError: null,
  emailedAt: null,
  createdAt: "2026-11-09T10:00:30Z",
  updatedAt: "2026-11-09T10:00:30Z"
}
```

| Field | Meaning |
| --- | --- |
| `recipientId` | Reference to `users._id` of the Advisor or Coordinator. |
| `recipientRole` | `advisor` or `coordinator`. |
| `term` | Reference to `terms._id`. |
| `deadline` | `terms.advisingDeadline` as `YYYY-MM-DD` when the reminder was sent. |
| `stage` | Days-before stage: `7`, `3` or `1` (`ADVISING_REMINDER_STAGE_DAYS`). Stage 1 also covers the deadline day itself. |
| `openCount` | Open schedules covered by the reminder (the Advisor's assigned ones, or all for a Coordinator). |
| `notificationId` | Reference to the in-app `notifications._id` (event key `advising-deadline-reminder:<termId>:<deadline>:<stage>d`, category `schedule`). |
| `emailStatus` | `disabled` (emails off), `pending`, `sent` or `failed`. Failed emails are retried on later checks up to 3 attempts. |
| `emailAttempts`, `emailMessageId`, `emailError`, `emailedAt` | Email delivery bookkeeping. |

Index: unique `{ recipientId: 1, term: 1, deadline: 1, stage: 1 }`.

"Open" means every active Advising Student whose schedule for the term is not `processed`: `draft`, `readyForStudentReview`, `reopened`, or no schedule yet (`notStarted`). Advisors (active and `inAdvisingSystem: true`) are reminded about their assigned open schedules only; every active Coordinator gets a summary of all of them, by status and by advisor, including those without an active advisor.

## calendar_connections

One document per student and calendar provider (requirement 116). Created when a Normal Student or Advising Student connects Google Calendar through OAuth from `/student/schedule`. The platform never asks for or stores a calendar password: it stores only the Google OAuth **refresh token**, encrypted with AES-256-GCM using a key derived from `SESSION_SECRET` (`src/lib/calendarTokenCipher.ts`). Rotating `SESSION_SECRET` makes stored tokens unreadable; students then connect again.

```js
{
  userId: "<user_id>",
  provider: "google",
  encryptedRefreshToken: "v1.<iv>.<tag>.<ciphertext>",
  syncedEventIds: ["<google_event_id>", "<google_event_id>"],
  syncedTermId: "<term_id>",
  syncedScheduleVersion: 3,
  lastSyncedAt: "2026-11-09T10:00:00Z",
  connectedAt: "2026-11-09T09:58:00Z",
  createdAt: "2026-11-09T09:58:00Z",
  updatedAt: "2026-11-09T10:00:00Z"
}
```

| Field | Meaning |
| --- | --- |
| `userId` | Reference to `users._id` (`mongoose.Schema.Types.ObjectId`, ref: `users`). Immutable. |
| `provider` | `google` (`CALENDAR_PROVIDERS` in `src/constants/calendar.ts`). Immutable. |
| `encryptedRefreshToken` | Encrypted OAuth refresh token. Never returned by any API. |
| `syncedEventIds` | Calendar event IDs created by the last sync. The next sync deletes these before creating fresh events, so re-syncing never duplicates classes. Reconnecting keeps them. |
| `syncedTermId` | Reference to `terms._id` of the last synced schedule, or null. |
| `syncedScheduleVersion` | `schedules.version` at the last sync; the UI asks the student to sync again when the schedule version changes. |
| `lastSyncedAt` | Time of the last successful sync, or null. |
| `connectedAt` | Time of the latest OAuth connection. |

Index: unique `{ userId: 1, provider: 1 }`. Disconnecting removes the synced events where Google allows it, revokes the token and deletes the document.

Sync reads, without writing: the selected (or single current) `terms` row for `teachingStart`/`teachingEnd`, the student's `schedules` row (only `status: "processed"` can be synced), `courses.title`, and published `course_offerings.instructors` for the same term.

## Integrity audit and repair

`npm run audit:db-integrity` is read-only. In addition to dangling references, duplicate business keys, required fields, and capacity arithmetic, it reconciles every `course_offerings.slots.assignedCount` with the number of `schedules.assignedSlots` references. It also reports schedule/template slots that do not resolve through the same term, course code, and slot ID, over-capacity assignments, numeric groups on Advising Students, and missing groups on Normal Student schedules.

`npm run repair:db-integrity` is a guarded transactional repair. It requires `DB_INTEGRITY_REPAIR_CONFIRM=repair-schedule-integrity`. A dangling offering is relinked only when its term exists and its course code resolves unambiguously to a canonical catalogue course. Otherwise the invalid offering and dependent invalid templates/schedules are removed together, affected user assignment fields are recalculated or cleared, Advising Student groups are normalized, and all remaining capacity counters are rebuilt from schedule references. The transaction aborts if any remaining schedule slot is missing or actual assignments exceed capacity.

Requirement 117 (12 Nov 2026): existing notifications collection also receives transactional student domain events. Keys student:<event>:<entityId>:<revision> identify financial records, requests or schedule versions; no schema/index changes or historical backfill. Wrong student type/inactive accounts are excluded. Missing upstream decision writers are documented in NOTIFICATIONS.md.

Requirement 119 (12 Nov 2026): notifications keys advisor-slot-change:<requestId>:submitted|withdrawn identify recipient-scoped events. Recipients derive from current users.assignedAdvisorId, not historical slot_change_requests.advisorId; Advisor advisorRevision increments serialize membership changes. No new fields/indexes/backfill. UniversityInstallment model registration now explicitly uses its existing document generic to resolve a type-check mismatch, without schema changes.

15 Nov 2026: Coordinator notification keys coordinator:<event>:<entityId>:<revision> reuse notifications. No new collection/schema; financial_reversal_request is only future event metadata, not a claim of an existing request collection. All active Coordinators receive each actionable event inside the source transaction.

## Transactional notification sources ? 15 November 2026
Existing graduation_plans, exit_exam_requests and mandatory_course_removal_requests writes now insert notifications in the same MongoDB session/transaction. Plan and exit events use resulting document version; newly created removal uses revision 1. No schema migration or shared-data mutation was required. Duplicate and rollback behavior verified in disposable replica-set tests. Missing extra-hours submission and financial-reversal request sources remain deferred by the user.

### Selected-requirement QA compatibility - 15 November 2026

schedules.selectedCourses supports strings and existing objects with a non-empty courseCode, preserving all other object metadata including inclusion. The user explicitly approved this dual representation. Calculations extract unique codes; writes preserve the remaining objects. Catalogue rename/delete references cover both formats. No migration is required.

Older extra_hours_requests can lack eligibilityChecks. List DTOs represent absence as null and UI says Not recorded; historical values are never inferred. New requests still require the complete snapshot and approval revalidates current eligibility and pricing. Verification used shared read-only records and an isolated disposable database for writes; see STUDENT-SCHEDULE.md and EXTRA-HOURS-REQUESTS.md.


## financial_reversal_requests

Pending requests to refund paid extra-hours payments or cancel unpaid deferred charges. Status is pending, approved, rejected or fulfilled. Approved indicates successful execution in the same transaction. Fulfilled records completion via the retained Administrator direct reversal action.

Fields: financialRecordId -> financial_records; extraHoursRequestId -> extra_hours_requests; studentId; term -> terms; action (refund/cancel); amount (EGP); referenceNumber; settlementOption; reason; requestedBy -> users; requestedByName; requestedByRole (advisor/advisingStudent); status; responseNote; resolvedBy -> users; resolvedByName; resolvedAt; createdAt; updatedAt. Requester/resolver display names are event snapshots.

Indexes: unique financialRecordId with partial filter status=pending; studentId/createdAt/_id; status/createdAt/_id. Submission initializes the schema/indexes before its transaction and notification publication. A rejection permits another pending request on the same eligible charge. Approval, financial reversal, wallet/ledger/seat changes and schedule cleanup commit together. Direct reversal also fulfills a pending request transactionally. The user confirmed assigned-Advisor-only submission, self-only Student submission, any active Coordinator review, and all active Coordinator notification. No shared data backfill is required. See [workflow and verification](FINANCIAL-REVERSAL-REQUESTS.md).

18 November permission clarification: only Administrators can execute direct refund/cancellation. Coordinators execute by approving pending requests. An Admin direct action still marks a matching pending request fulfilled. See FINANCIAL-REVERSAL-REQUESTS.md.

## 18 November notification integration
Extra-hours pending creation and decision updates now commit with their notifications. Decision notices snapshot course codes, requested hours and note. No additional schema fields or migration needed. Upstream financial_reversal_requests now provides pending request/review state; direct/reviewed reversal and student notification share the same transaction. Isolated rollback/concurrency tests pass; shared data unchanged.

## Evaluation installment policy (27 November 2026)

University/Admin setup pre-provisions university_installments before evaluation. No installment configuration UI is claimed. New confirmations select only active rows including the student with dueAt strictly later than now; existing deferred financial snapshots retain their due date/label and outstanding status after the source becomes past-due. No automatic collection/rollover/penalty. Existing synthetic meeting records must not be moved or rewritten after use.

## extra_hours_choice_history
Indexes (guarded payment-index provisioner, not applied to the shared DB in this integration): unique (requestId, version), plus (studentId, requestId, at, _id) for timeline reads.

New immutable choice rows: requestId ObjectId, studentId string, choice payNow/nextInstallment, version positive integer, at Date. Insert and versioned request update share a transaction; failed/stale writes create no event. Read-only history timeline joins recorded request/financial/gateway/reversal events without fabricating missing old choices. No shared migration or backfill executed.
## user_profiles

Added 26 Nov 2026. Self-edited profile card, kept out of the shared `users` model on purpose. Model `src/models/UserProfile.ts`; limits in `src/constants/userProfile.ts`.

| Field | Type | Notes |
| --- | --- | --- |
| `userId` | ObjectId, ref `users` | Required, immutable, unique (one document per user) |
| `bio` | String | Trimmed, max 300, default `""` |
| `photo` | String or null | `data:image/(jpeg|png|webp);base64,…`, max 200,000 chars. The browser centre-crops and resizes to a 256px JPEG before upload |
| `roomNumber` | String or null | Staff only (advisor/coordinator/administrator), max 20 |
| `freeHours` | `[{ day, start, end }]` | Staff only. `day` from `TIMETABLE_DAYS`, `HH:MM` times, start < end, no overlaps on a day (Zod), max 12 |
| `createdAt` / `updatedAt` | Date | Mongoose timestamps |

Documents are created by upsert on the first save; a missing document reads as an empty card. The unique `userId` index is declared on the model and needs no seed.

## advisor_availability

Sprint 3 office-hours slots. `advisorId` references `users`, `termId` references `terms`, and `startAt`/`endAt` are UTC instants for a concrete 30-minute Cairo-time slot. `status` is `open`, `booked`, or `withdrawn`; `appointmentId` references `advising_appointments` only while booked. Standard timestamps apply. Unique `{ advisorId, startAt }` applies across terms; `{ advisorId, termId, startAt }` supports listing. Weekly publishing writes concrete occurrences atomically. These documents are separate from informational `user_profiles.freeHours`.

## advising_appointments

`studentId` and `advisorId` reference `users`; `termId` references `terms`, and `slotId` references `advisor_availability`. Stores `startAt`, `endAt`, display snapshots `studentName`/`advisorName`, `status` (`booked`/`cancelled`), `version`, and standard timestamps. The booked-only unique `{ studentId, startAt }` index prevents simultaneous appointments even across advisors. Owner-and-date indexes support list reads. Slot claims, versioned appointment updates and counterpart notification records commit together. Cancellation retains the history row.

## advising_messages

Append-only plain-text messages store `studentUserId`, `termId`, `advisorId`, `assignmentStartedAt` (nullable for legacy assignments), `senderId`, `senderName`, `senderRole`, `text`, and `createdAt`. User fields reference `users`; `termId` references `terms`. Cursor reads use `{ studentUserId, termId, createdAt, _id }` and the assignment-scoped counterpart index with `advisorId` and `assignmentStartedAt`. Student/Coordinator reads span the term; current Advisor reads include the exact assignment segment. See [the feature walkthrough](ADVISING-OFFICE-HOURS.md).

## academic_standing_records

Requirement 118 (27 November 2026). One document per Advising Student per regular semester (Winter or Spring; Summer is not a semester), recorded by a Coordinator from the student's advising details page. Unique `{ studentId, term }`; also indexed `{ studentId, semesterIndex: -1 }`.

| Field | Meaning |
| --- | --- |
| `studentId`, `studentUserId` | The student (immutable). |
| `term`, `academicYear`, `season` | The semester (`terms._id`, Winter or Spring only). |
| `semesterIndex` | Start year × 2, plus 1 for Spring. Consecutive semesters differ by exactly 1 (Spring 2025/2026 → Winter 2026/2027). |
| `standing` | `good` or `probation`. Saving re-points `users.academicStanding` to the latest recorded semester. |
| `recordedBy`, `recordedByName`, `recordedAt` | Coordinator who last saved it. |
| `probationWarning` | `null`, or set once on the later semester of the first consecutive probation pair in a run: `previousTerm`, `previousTermLabel`, `notifiedAt`, `emailStatus` (`pending`, `sending`, `sent`, `failed`, `notConfigured`), `emailClaimedAt`, `emailSentAt`, `emailMessageId`, `emailError`. Never cleared, even if a semester is later corrected. |

The record, warning flag, in-app `academic` notification (event key `student:probationWarning:<recordId>`) and `users.academicStanding` change commit in one transaction. The email goes to the student's GUC email after commit, through an atomic `emailStatus` claim so concurrent saves send it once. A failed or not-configured email stays retryable: the Coordinator presses Retry email (re-saves the same standing).


## professors

Professor identity records for [Lecture Reviews](LECTURE-REVIEWS.md). Each stores a stable string `_id`, a `displayName`, and normalized `aliases[]` matching published offering instructor strings. A unique multikey index on `aliases` reserves each alias for one professor. The first review of an uncatalogued instructor initializes the record.

## professor_reviews

Each review has a UUID `_id`, `professorId`, `courseId`, `termId`, and snapshots of the professor name, course code/title, and term label. The private `authorId` links to `users._id`. Feedback contains attendance frequency, optional `lectureScore` from 1 to 5, `teachingTags[]`, `assessmentTags[]`, and optional `comment`. Status is `published`, `hidden`, or `deleted`. Moderation history records the action, reason, staff account, and decision time. Public reads include published feedback and omit account references, moderation history, and exact timestamps. Delete clears the author and feedback fields and leaves a moderation tombstone.

The unique partial index on `{ authorId, professorId, courseId }` applies when `authorId` is an ObjectId. An index on `{ status, professorId, courseId, termId, createdAt }` supports profile lookups and aggregates.

## professor_review_reports

Each report stores a UUID `_id`, `reviewId`, private `reporterId`, a reason code, timestamps, and `pending` or `resolved` status. The unique index `{ reviewId, reporterId }` limits an account to one report per review. The queue uses `{ status, reviewId }`. A moderation action records its reason on the review and resolves pending reports in a transaction.

## Evaluation demo data (27 Nov 2026)

`scripts/seed-evaluation-demo.ts` fills the gaps found when the shared database was checked against the course's evaluation checklist (Paymob excluded). It is add-only: ten demo advising students `99-96001`…`99-96010` (names start with "Demo", emails `demo.eval1…10@student.guc.edu.eg`, the usual development password) plus records tagged `fixtureTag: "evaluation-demo-v1"`. It never updates or deletes existing data, validates every document against the app's Mongoose models, refuses to run if any demo record already exists, and inserts everything in one transaction.

What it adds: a submitted graduation plan (99-96001, Winter GPLN 702 → Spring GPLN 802) and a private draft (99-96002); two pending exit-exam requests (99-96003, 99-96010); two pending mandatory-removal requests (99-96004); two more pending extra-hours requests (99-96001 uses the graduating-within-one-year exception and has an empty Winter draft; 99-96008); an approved request awaiting payment with a sufficient EGP 5,000 wallet (99-96005, opening credit recorded); a wallet-paid request with a pending refund request (99-96006) and a deferred charge with a pending cancellation request (99-96007); gateway failed/paid history (99-96009); a published Winter 2026/2027 CSEN 1001 offering whose lecture group 1 has one seat, filled by 99-96008's draft (a real full slot with matching counts); and 11 schedule-activity entries across students, staff and dates.

Run (dry run by default, writes nothing):
`node --env-file=.env.local --import ./tests/support/serverOnly.mjs --import tsx scripts/seed-evaluation-demo.ts`
Apply: add `EVALUATION_DEMO_CONFIRM=evaluation-demo` and `--apply`.

27 November compatibility note: after the project moved to Mongoose 9.12, the seed's staff precondition uses the typed native `users` collection instead of `User.findOne(...).lean()`. This avoids ambiguous Mongoose projection overloads while preserving the same email, role and active-account query. TypeScript, scoped lint, the full default test suite and the production build pass. The seed was not applied during this repair.

Verified on a throwaway local copy (prerequisites copied read-only from the shared database): integrity audit reports nothing for the demo records, and the real services accepted the submitted plan, approved/rejected both exit exams and removals, approved the refund (wallet back to 5,000) and cancellation, approved the graduating student's extra hours, let the advisor withdraw the other, and let 99-96005 choose Pay now and pay from the wallet (5,000 → 1,800). Not yet applied to the shared database.
