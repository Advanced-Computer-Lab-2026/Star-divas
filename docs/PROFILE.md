# Own profile and assigned advisor

26 November: template profile editor, account menu, notification bell and drawer retained alongside Milestone 2 payment/history links. Approved extra hours, history and payments use the merged purple tokens; history/payment filters use FilterMenu. Advisor history access is assigned-student-only. Current verification and provisional policies: PROFILE-MILESTONE-2.md.

Requirement 93 adds failed/cancelled gateway retry controls with verified-terminal eligibility, fresh linked attempts, preserved history and late-success review guards. 467 tests pass/six skipped; local transaction and three-width browser checks pass; lint/build pass. Two labelled non-chargeable diagnostic examples are ready on port 3100; real sandbox retry needs Paymob configuration/genuine failed checkout. Exact manual steps: [Milestone 2](PROFILE-MILESTONE-2.md).

Requirement 92: configured next-installment preview, explicit atomic deferred confirmation and persistent unpaid summary on Extra hours; wallet unchanged. 459 tests passed/six skipped, transaction/cancellation and three-width production-browser checks passed, lint/build pass. Synthetic meeting source/request are ready on port 3100 without confirmation. Exact manual steps/policy flags: [Milestone 2](PROFILE-MILESTONE-2.md).

Requirement 91 now offers wallet payment and Paymob hosted sandbox checkout from Extra hours, with transactional ledger/activation and refund-safe slot attribution. Real Paymob verification needs test configuration/public callback and remains unrun; shared data was unchanged. Full contract/setup/tests: [Milestone 2](PROFILE-MILESTONE-2.md).

Milestone 2: [Omar Shereef's implementation record](PROFILE-MILESTONE-2.md) tracks requirements 88, 90–95, 97, 117, 119 and 120, exact commit subjects and the agreed Paymob/installment assumptions. Requirement 88 now has an advising-student approved-request reader; settlement actions remain separate pending steps.

Requirement 90 adds persistent pay-now/next-installment choice on approved requests, with same-origin owner-only API updates, optimistic version conflicts and no financial side effects. Payment/deferral execution remains requirements 91/92. Full suite: 439 passed/five skipped; local persistence and real-login production-browser checks passed at three widths; lint/build passed. See the Milestone 2 record for exact semantics and reproduction.

Implemented 9 October 2026 for requirements **4 and 15**, the first stage of the Profile feature plan. The page is read-only. Subsequent implementation stages are [Notifications](NOTIFICATIONS.md) (requirement 5) and [Wallet](WALLET.md) (requirement 89). Their functional testing remains deferred to the final integration stage at the user's request.

## Scope and role behavior

Open **My profile** in the signed-in navigation, or visit `/profile`.

| Role | Visible information |
| --- | --- |
| All five roles | Full name, GUC email, role |
| Normal Student | Student ID, student type, major, current semester, academic standing, current academic term and schedule status |
| Advising Student | The same student fields plus assigned advisor name and GUC email |
| Advisor / Coordinator / Administrator | Account details only; no student-only sections |

The owning account is resolved from the signed cookie and re-read on each API request. There is no profile selector or profile editing operation. A student's current academic data does not require a populated academic history or GPA.

Missing fields use “Not recorded” or “Not declared.” Advisor states distinguish assigned, unassigned, and unavailable (missing, removed from advising, or inactive). Removed/inactive advisors retain their name and email with an explanatory notice; no assignment is deleted. Coordinator reassignment is reflected on the next read.

Schedule status means the existing `schedules.status` value for the current term, not the separate approval/request workflow calculation. Current-term selection reuses the Student Schedule repository and Cairo calendar-date utility. No current term, overlapping current terms, missing student ID, and no schedule each have explicit states. A previous term's schedule is never silently substituted. Draft/reopened status can be displayed, but no timetable slots are fetched or returned.

## API contract

`GET /api/profile/me` takes no query parameters. The route resolves `getAuthenticatedActor(request)`; it reads only the signed session cookie (demo identity headers were removed app-wide on 10 Oct 2026).

Success is `{ success: true, data: ProfileResponse }`. The authoritative discriminated types are in `src/types/profile.types.ts`. Staff receive `student: null`; normal students receive `student.advisor: null`.

Example for an advising student (fictional values):

```json
{
  "success": true,
  "data": {
    "fullName": "Example Student",
    "email": "example.student@student.guc.edu.eg",
    "role": "advisingStudent",
    "student": {
      "studentId": "64-12345",
      "major": "CS",
      "currentSemester": 7,
      "academicStanding": "probation",
      "schedule": {
        "state": "available",
        "term": {
          "id": "000000000000000000000101",
          "season": "Winter",
          "academicYear": "2026/2027"
        },
        "status": "draft"
      },
      "advisor": {
        "state": "assigned",
        "fullName": "Example Advisor",
        "email": "example.advisor@guc.edu.eg"
      }
    }
  }
}
```

| Status | Meaning |
| --- | --- |
| 200 | Own profile |
| 400 | Unsupported query, including user/student identifiers; includes validation `details` |
| 401 | Missing, malformed, expired, revoked, deleted-account, or inactive-account session |
| 503 | Missing database configuration or database connection failure, with a safe user-facing message |
| 500 | Unexpected error; generic response, diagnostic details only on the server |

Responses use `Cache-Control: private, no-store` and `Vary: Cookie`. Output is allowlisted: passwords/hashes, reset OTPs, wallet balances, financial data, academic records, advisor history, and draft timetable slots are absent.

## Layers and integration ownership

| Layer | Files and responsibility |
| --- | --- |
| Page and UI | `src/app/profile/page.tsx`, `src/components/profile/profileView.tsx`, `profileDetails.tsx`: request/load/error/retry and role-specific rendering |
| HTTP boundary | `src/app/api/profile/me/route.ts`, `src/lib/profileApi.ts`: session resolution, query validation, envelope, caching and error mapping |
| Validation | `src/validators/profile.validator.ts`: strict empty query schema |
| Service | `src/services/profile.service.ts`: self-only authorization, field allowlist, student/advisor/current-term rules; constructor injection for tests |
| Runtime composition | `src/services/profileRuntime.service.ts`: server-only composition of ProfileRepository and the existing ScheduleRepository |
| Persistence | `src/repositories/profile.repository.ts`: bounded lean projections over existing User and Schedule models |
| Shared types | `src/types/profile.types.ts`: browser DTO and internal repository contracts |
| Navigation | `src/utils/navigation.utils.ts`: pure role-aware link selection; `topNav.tsx`: verified actor and responsive rendering |

Login owns credentials, cookies, active-account checks, and password-reset revocation. The Profile route uses that integration. Coordinators own advisor assignment/membership writes; Profile only reads the current reference. Term management owns dates; Schedule owns schedule status and timetable visibility. Notifications and Wallet now use their own bounded endpoints and services; keep those collections out of the profile DTO.

There is no new collection, schema migration, seed, database write, or production dependency.

## Shared-file changes for review

- `src/constants/auth.ts`: allows all five roles on `/profile`; existing landing routes are unchanged.
- `src/lib/auth.ts`: safe handling of malformed cookie encoding. Since 10 Oct 2026 every caller authenticates from the signed session cookie only; the demo identity header and the `allowDemo` option were removed.
- `src/lib/session.ts`: rejects extra token segments, empty/non-string user IDs, missing/non-finite/non-number expiry, and malformed optional issue times. Existing valid cookies remain compatible.
- `src/components/navigation/topNav.tsx`: uses the existing `/api/auth/me` result to choose navigation by the current account rather than URL prefix. All roles gain My profile. Normal students see only their applicable links; administrators keep their portal while browsing the coordinator directory. As of 11 Oct 2026, opening an advising student's schedule, history or transcript no longer appends student-specific links to global navigation. Advisor/coordinator navigation remains stable on desktop and mobile; student-specific actions remain on the student's pages.
- Navigation retains full-load logout and restored-page session checks. Desktop navigation starts at 1280px to fit the links; narrower screens use a native modal dialog with Escape/focus restoration. Dead administrator Schedules/Requests links were removed.
- On 11 Oct 2026, the shared Advisor/Coordinator Open student details header gained Academic history and Transcript buttons beside the existing View schedule action. Student-specific navigation is available here instead of the global navigation bar. Administrator buttons and schedule visibility/term scoping are unchanged.
- Staff Transcript and Academic history headers also provide Back to student, returning to coordinator/advisor details using the signed-in role. The button remains available while loading or showing an error; student self-service pages do not receive it.
- `package-lock.json` was repaired in a separate prerequisite commit after `npm ci` rejected missing optional WASM entries on the integration baseline. No direct dependencies or existing locked versions were upgraded.

The UI uses the existing PageShell, PageHeader, Alert, buttons and WorkflowStatusBadge. Colors, 1280px maximum width, 40px major-band spacing, responsive gutters and card styles come from shared tokens. No global CSS change was needed.

### Confirmed visual reference (9 October 2026)

The user clarified that the intended appearance is `docs/schedule-screen-ui.jpg`: coral/cream signature cards and a compact composition. The first implementation's four wide neutral cards did not capture that visual direction.

`profileDetails.tsx` now places account and student details in a wider left column, with a full coral assigned-advisor card and a cream current-schedule card at right. These are information cards, not a dark page hero. Card headings use the existing 20px title token, fields retain the shared 14px detail-list pattern, cards use 24px padding/gaps, and the page retains 40px major-band spacing. At tablet widths the support cards sit together; phones use one column. Staff receive a compact cream account card without student-only information. The local `ProfileCard` component centralizes these three surface variants without changing shared components.

Verified the styling revision with the existing 26 profile tests, targeted ESLint, TypeScript, production build and browser inspection. The UI scan's two signature-color leads are intentional full-card surfaces, permitted by the design rules and explicitly selected by the user. This is a presentation-only change; API, authorization and database behavior are unchanged.

## Run and demonstrate

1. Run `npm ci` in the repository.
2. Set `MONGODB_URI` and a private `SESSION_SECRET` in the ignored root `.env.local`, following `.env.example`. Use your team's configured test database and existing login accounts.
3. Run `npm run dev`, sign in normally, then select **My profile**.
4. Sign in separately as each role and compare the field table above.
5. For advising students, demonstrate assigned and unassigned advisors, then reassign through the coordinator workflow and reload the student's profile.
6. Demonstrate a current schedule, no current schedule, and incomplete academic fields. Ensure test terms have unambiguous dates that include the current Cairo date.

Profile does not create accounts or seed shared data automatically. The temporary validation database used during implementation contained fictional accounts only; its credentials and fixtures are not application defaults.

## Verification record

Baseline: branch `ProfileFeatureBranch` fast-forwarded from `88c6e2c` to fetched `origin/main` at `30daccb` before implementation, incorporating merged Login, Schedule, and directory work.

- `npm test`: **158 passed**, including **26 new tests** in `tests/profile.test.ts`.
- `npm run lint`: passed.
- `npm run build`: passed, including TypeScript and both new routes.
- New tests cover all roles, self-only access, missing fields, current-term selection/Cairo boundary, advisor lifecycle, private DTOs, strict sessions, token/cookie validation, errors/cache headers, navigation and rendered field visibility.
- **84 live checks** passed against the production build, real login handlers, and an isolated local MongoDB with fictional records. These covered all five roles, reassignment, account deactivation, password-change revocation, tampered/expired cookies, rejected caller-selected identities, missing data, and private fields.
- Browser checks passed at 1280px, 900px and 390px: no horizontal overflow; advising-student and administrator profiles; correct administrator navigation in the student directory; mobile menu opening/Escape/focus restoration; sign-out.
- Targeted UI drift scan: **0 leads**. Manual backend trace confirms route → validator/service → repository → existing models, shared response envelopes and no new schema. The repository-wide backend scan still lists existing leads; profile hits for Zod formatting, the delegated handler's catch block, and importing shared DB error classes were inspected. The actual database repository and runtime composition are server-only.

The older advisor `.cjs/.mjs` tests are **not included in `npm test`**. Explicitly running `node --test tests/*.test.cjs tests/*.test.mjs` gives 11 passes, 10 failures, and 2 skips. The exact same failures were reproduced in an untouched archive of `30daccb`: they expect the former demo/workspace actor behavior and older term-filter validation. They are not profile regressions; test discovery and updating these inherited expectations remain integration work. Do not report every repository suite as green.

At the original profile-only stage, no live shared/Atlas database was modified or validated. The final stage below adds a read-only connectivity preflight; the team's evaluation-data walkthrough remains integration work.

## Final combined verification — 9 October 2026

The existing 84 production HTTP profile assertions were rerun successfully, alongside 121 notification/wallet assertions. The default suite now has 187 passes and one intentional opt-in persistence skip; the explicit local database run has 6 passes. Full lint and production build/TypeScript passed. Browser navigation across the three screens, responsive layouts, read persistence, wallet states, role menus and sign-out were verified using fictional local accounts.

The team's Atlas connection now works and active accounts exist for all five roles. Shared inspection was read-only; the earlier temporary preview login does not exist there. No shared accounts, balances or notifications were changed. See [PROFILE-VERIFICATION.md](PROFILE-VERIFICATION.md) for exact test boundaries, remaining event/payment owner handoffs and the unchanged legacy advisor test failures.

Requirement 94 (10 Nov 2026): `/student/extra-hours` now provides View and Download PDF controls for own current paid receipts/deferred confirmations. Uses recorded financial reference/date and immutable installment details through the private receipt endpoint. Downloads never change settlement/wallet data. Full manual scenarios and verification are in PROFILE-MILESTONE-2.

Requirement 95 (10 Nov 2026): Extra hours → Decision history now includes own pending/rejected/withdrawn and approved requests, stored decisions/notes/dates/current settlement, with paged request-linked financial outcomes. Advisors/Coordinators have Extra-hours history navigation and a university-ID lookup. Other roles denied; active Advisor membership required. All new surfaces are read-only; no original fixture/payment/wallet changes. See PROFILE-MILESTONE-2 for exact accounts, counts and tests.

Requirement 97 (10 Nov 2026): Wallet and Extra hours now link to **Payment history** at `/student/payments`. It lists only own request-linked extra-hours financial records across wallet/gateway/installment, with statuses, references, recorded dates, installment/reversal details and combined filters. This read-only history is distinct from wallet movements/current balance; no new billing action. Other roles denied. See PROFILE-MILESTONE-2 for exact four-record manual checks and verification.

## Calendar sync on the profile (23 Nov 2026)

For Normal and Advising Students, `/profile` shows the requirement 116 Google Calendar sync card below the profile details (`src/components/profile/profileCalendarSync.tsx`, added in `profileView.tsx`). It reuses `useStudentSchedule({})`, which calls `GET /api/schedules/weekly`, for the current term ID, schedule status and version, and shows "Calendar sync becomes available once your schedule is ready" when no schedule is visible. The profile API and DTO are unchanged. Staff profiles do not show the card.

## Editable profile card (26 Nov 2026)

At the user's request `/profile` now opens with an editable profile card above the existing sections. The `GET /api/profile/me` contract and its service/repository are unchanged, and so is Omar's `profileDetails.tsx` (it is no longer rendered on `/profile` but is kept as-is). At the user's request there is now **one profile card** (plus the separate calendar-sync card for students); no other cards. In view mode the card has a two-column body under a hairline. The left column holds About and, for students, **Academic details** (plain label/value pairs, two per row, no tile backgrounds: student ID, major, current semester, academic standing; student type is the role chip under the name). The right column, behind a hairline divider, holds Office room and Free hours for staff, or for students **Current schedule** (term + status badge) and, for advising students, **Your advisor** (the original requirement-15 states and wording, plus the advisor's photo, bio, office room and free hours). Student sections live in `profileStudentSections.tsx` and are passed to `profileCardEditor.tsx` through its `children` (left) and `aside` (right) props. Every field from the old cards is still shown.

- **Who edits what:** every role sets a bio (max 300) and a profile photo. Advisors, Coordinators and Administrators also set an office room and free hours (day + from/to, no overlaps, max 12). Students cannot send staff fields (403).
- **UI:** `profileCardEditor.tsx` shows a tonal banner, a 112px photo or initials avatar, name, role chip and email, then About, Office room and Free hours (tonal chips per day). A 56px `primary-container` pencil FAB opens edit mode with Material 3 filled fields (`src/components/ui/filledTextField.tsx`: `surface-container-high`, 4px top radius, floating label, 2px primary indicator on focus, supporting text and counter), a camera button on the avatar, Remove photo, Add free hours (tonal), and a Cancel (text) / Save (filled) row. Save is disabled until something changes or while a slot is invalid; it shows "Profile saved." for 3 seconds.
- **Advising students:** the "Your advisor" section shows the advisor's photo, bio, room and free hours only when the advisor is active and in the advising system; otherwise it shows the original requirement-15 state messages.
- **API:** `GET`/`PATCH /api/profile/me/details` (self only; PATCH is same-origin only, authenticates before validating) and `GET /api/profile/me/advisor-card` (advising students only, 403 otherwise). Layers: `src/lib/userProfileApi.ts`, `src/services/userProfile.service.ts`, `src/repositories/userProfile.repository.ts`, `src/validators/userProfile.validator.ts`, `src/types/userProfile.types.ts`. Storage: the new `user_profiles` collection (see `docs/DATABASE.md`).
- **Not done:** the app-bar avatar still shows initials, not the photo.


## Schedule facts on the profile (27 Nov 2026)

`profileStudentSections.tsx` `ScheduleFacts` reads the student's own `GET /api/schedules/weekly?term=<id>` when the current schedule is ready for review or processed, and shows study group, registered load, days off and schedule version as plain facts inside the Current schedule section. These moved off the student schedule page.
