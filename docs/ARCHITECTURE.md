# Application architecture

Bundler setup (27 November): `npm run dev` and `npm run build` explicitly select Webpack to avoid the reported Turbopack Google-font URL/import-map parsing failure. The installed Next.js CLI supports `--webpack` for both commands. Inter/Plus Jakarta Sans font loading and theme settings are unchanged. Restart an existing dev process to use the new command. Package JSON/diff checks passed; no full build/browser verification was run for this workaround.

The Next.js application root is the repository root. This guide defines the intended layer boundaries. Implemented vertical slices include Course Offerings, Academic History, Advising Rules, Academic Terms, Course Catalogue, Login, Student Schedule, the student/advisor directories, and Own Profile; folder README examples remain documentation only and do not define additional features.

Before significant application work, read [root instructions](../AGENTS.md), [requirements](REQUIREMENTS.md), [database specifications](DATABASE.md), and [team assignments](TODO.md). These remain the project specifications. Folder README examples do not authorize new features or change those specifications.

## Technology stack

Versions below were checked against package.json and installed packages on 27 November 2026. Ranges are declarations; installed versions are a local snapshot.

| Area | Package / technology | package.json | Installed |
| --- | --- | --- | --- |
| Frontend / framework | Next.js App Router | 16.4.6 | 16.4.6 |
| Frontend | React / React DOM | 19.2.8 | 19.2.8 |
| Language | TypeScript | ^5 | 5.9.3 |
| Styling | Tailwind CSS / @tailwindcss/postcss | ^4 | 4.3.3 |
| Database ODM | Mongoose | 9.12.0 | 9.12.0 |
| Validation | Zod | 4.6.6 | 4.6.6 |
| Lint | ESLint | ^9 | 9.39.5 |
| Lint configuration | eslint-config-next | 16.4.6 | 16.4.6 |
| Compiler | babel-plugin-react-compiler | 1.0.0 | 1.0.0 |

Backend: Next.js Route Handlers using the Node.js runtime. No separate backend server is introduced. Database: MongoDB through the cached Mongoose connection helper in `src/lib/db.ts`. Implemented models include course offerings plus the shared user, course, term, and mandatory-course-removal records required by Academic History. The student directory is `/coordinator/students` for Coordinators and `/admin/students` for Administrators (the page guard redirects Administrators away from every `/coordinator` page); only Administrators see account controls. Requirement 10 uses `PATCH /api/students/[studentId]/account-status`, `StudentAccountService`, and `UserRepository` to update only student-account status and clear pending reset OTPs on deactivation, retaining academic, scheduling, workflow, and audit history. Administrator term management uses `/admin/terms`, `/api/terms`, `TermService`, and `TermRepository`; term APIs authorize using the active user resolved from the signed `guc_session` cookie, and the admin page sends same-origin session credentials without caching term data. Administrators can update the six term dates at any time, with retroactive deadline changes taking effect immediately. Term dates are date-only and deadlines are inclusive through the selected calendar day in Cairo. Administrator course catalogue management uses `/admin/courses`, `/api/courses`, `CourseService`, and `CourseRepository`; course-code changes update all structured references, including historical records, in one MongoDB transaction, and deletion is blocked while references exist. Requirement 128 uses `POST /api/courses/import`: the administrator selects a CSV in the catalogue UI, every row and prerequisite is validated before persistence, and one transaction upserts existing/new course codes without duplicates. Multi-value CSV cells use `|`; any row error prevents every write. The catalogue presents a responsive table with code/name, type, recommended majors, and credit hours; search combines with a single exact recommended-semester filter, and results are sorted by earliest recommended semester, then course code. Selecting a row opens the full details and course actions. Rows have a scoped token-based hover affordance and keyboard focus/activation. `npm run import:curriculum` remains a guarded developer loader for the built-in curriculum. MongoDB transactions require a replica set or sharded deployment. The MongoDB server version is not established by package.json.

Course-offering APIs and instructor autocomplete resolve a signed actor and authorize an active Administrator in `CourseOfferingService`. Creation verifies that course/term references exist and that denormalized course code, academic year, and season match those canonical records. Requirement 30 capacity release/reservation, schedule upsert, version increment, and student-group/workflow update commit in one transaction; each seat reservation is conditional on capacity at write time so concurrent requests cannot both take the final seat.

Package manager: npm, with package-lock.json. Local tools are Node.js 20.19.6 and npm 10.8.2; these versions are not pinned by package.json. The @types/node declaration is a type package, not a runtime pin.

The app uses src/app, strict TypeScript, and the @/* import alias for src/*. React Compiler is enabled in next.config.ts. Tailwind is wired through PostCSS and app/globals.css. ESLint uses Next.js Core Web Vitals and TypeScript configurations. Request validation should normally use Zod schemas located in src/validators.

## Application flow

Sprint 3 three-way group swaps add a separate `MultiWaySwapService`/`MultiWaySwapRepository` slice at `/api/student/swaps/multi-way` and `/[proposalId]/respond`. An optional hook in `ScheduleSwapService` runs matching/invalidation inside the existing swap transaction; runtime composition enables it only for swaps and retains the original slot-change repository. The repository subclass supplies session-bound proposal persistence and existing notification publication. All three schedule/request/user changes and proposal completion commit together on the third distinct confirmation. The user subsequently requested `/student/swaps`, linked below Transcript for Normal Students, with matching-theme request/confirmation controls. Its own-processed-term selector uses protected `/api/student/swaps/multi-way/terms`; the page/proxy/service all enforce the Normal Student role. New notifications deep-link to the selected term. See [Student Schedule](STUDENT-SCHEDULE.md#three-way-group-swap-backend-7-dec-2026).

Sprint 3 office hours and chat are separate layered slices under `/api/advising`. Office-hours transactions claim concrete availability slots, update appointments by version, and publish counterpart notices through the existing notification repository. Chat reads a bounded term thread with live role/assignment checks; writes are scoped to an assignment episode and reject a stale recipient. The Coordinator has a read-only chat view. See [Advising office hours and chat](ADVISING-OFFICE-HOURS.md).

Sprint 3 Lecture Reviews lives under `/professors` and `/api/professors`. Route handlers validate through Zod and call the service for actor authorization, same-term enrollment, the Cairo teaching cutoff, and anonymous response projections. The repository reads offerings, courses, terms, and schedules, ensures the review and report indexes, and updates moderation state in one transaction. The weekly student timetable links to the offering instructor list. See [Lecture Reviews](LECTURE-REVIEWS.md).

Requirement 93 adds POST `/api/extra-hours/[id]/retry`, reusing strict payment HTTP/service/store layers and PaymobClient. A transaction revalidates ownership/approval/amount/versions and latest verified terminal attempt, links a new claim while preserving history, then creates checkout outside the transaction. Late successes are durably flagged for reconciliation and block new settlement/assignment rather than applying hours twice. A separate tokenless browser return cannot unlock a claim. See [Milestone 2](PROFILE-MILESTONE-2.md) for protocol limits, tests and diagnostic-only manual fixtures.

Requirement 92 extends settlement with GET/POST `/api/extra-hours/[id]/installment`: authenticated strict HTTP boundary → injected payment service → transaction store and server-only UniversityInstallment/FinancialRecord models. The server resolves the owning student's next configured future installment; explicit confirmation snapshots it, creates one deferred charge and activates the request atomically without wallet/gateway effects. UI separates deferred/unpaid confirmation from a paid receipt and handles missing configuration. See [Milestone 2](PROFILE-MILESTONE-2.md).

Requirement 91 adds `POST /api/extra-hours/[id]/pay`: `extraHoursPaymentApi` → strict validators/injected payment service → session-bound payment repository and existing User/FinancialRecord. Wallet debit, ledger and activation commit together. Server-only PaymobClient creates hosted sandbox checkout after a durable exclusive claim; callback route uses HMAC authentication rather than browser session/Origin, matching bound order/integration/EGP amount. Shared slot repository gates extra-hours courses on paid/deferred requests plus matching financial records, and stamps/preserves request attribution for reversals. See [Milestone 2](PROFILE-MILESTONE-2.md) and DATABASE extra_hours_payment_attempts for setup/limits.

Requirement 90 adds native payment-choice controls to approved extra-hours cards and `PATCH /api/extra-hours/[id]/choice`. A thin route composes the signed actor with `extraHoursChoiceApi` → strict params/body schemas → injected `ExtraHoursChoiceService` → `StudentExtraHoursRepository`. The service rechecks ownership/approval/financial state; the repository uses a single conditional versioned request update. Saved `paymentChoice` is student intent only; no wallet, financial-record, installment or schedule write occurs. See [Milestone 2](PROFILE-MILESTONE-2.md).

Requirement 88 adds `/student/extra-hours` and `GET /api/extra-hours/me`: shared UI primitives → `studentExtraHoursApi` → strict query/projection schemas and injected `StudentExtraHoursService` → server-only `StudentExtraHoursRepository`. The service rechecks the owning active Advising Student and validates itemized financial arithmetic; the repository scopes native reads of the documented `extra_hours_requests` collection to that student and approved decisions with bounded, stable cursor pagination. This read-only slice does not register an incomplete approval-writer model or activate/charge anything. See [Milestone 2](PROFILE-MILESTONE-2.md).

Student schedule requests (requirements 35–48): the existing `/student/schedule` reader now mounts normal-student swap controls or an advising-student slot-change form. Own slot-change history is independently reachable at `/student/slot-changes`, including after processing; Advisors/Coordinators use `/advising/slot-changes` from role navigation. Staff can search, combine status/Advisor/course/Cairo-date filters, open details while preserving the results, compare current/alternative meetings, seats and clashes, and approve/reject. Advisor options reuse the existing protected `/api/advisors` reader.

Thin `/api/schedule-swaps` and `/api/slot-change-requests` routes delegate to HTTP adapters, strict schemas, `ScheduleSwapService`/`SlotChangeService`, and the server-only `ScheduleRequestRepository`. Services coordinate business rules inside a repository-supplied transaction; every store operation uses that session. Public open-swap DTOs omit requester identity. Mutations require the signed session, same-origin requests, current active account/role, ownership or live assigned-Advisor access, and applicable deadlines. Request state predicates and optimistic schedule versions prevent partial/stale updates. See [Student Schedule](STUDENT-SCHEDULE.md) and [database request contracts](DATABASE.md#schedule_swap_requests).

Requirement 81 integration (user approved): processing counts pending slot-change records again within its transaction and updates only a `readyForStudentReview` schedule. Student submission also writes that schedule so processing and submission cannot both commit based on stale checks. No notification producer is added in this slice; the owners of requirements 117/119 can integrate the persisted request transition IDs with the existing publisher.

Request integration fixes (user approved): completed swap records contribute to both participants' directory workflow, including a search that returns only the accepter. Expiration is derived from the current term's inclusive Cairo deadline. The Coordinator uses the existing navigation menu at every width because the expanded link set overflows the 1280px header; other roles retain the previous breakpoint. Final request verification: 389 default test passes (4 opt-in skips), 9 real-MongoDB/production-browser checks, clean lint/typegen/TypeScript/build and no page overflow at 1280/900/390px. Temporary test databases were removed; source-database records were read only.

6 Nov follow-up: the schedule reader now projects/serializes the applicable term deadline and derives `WeeklySchedule.requestWindow`; forms show the actual Cairo deadline and disable closed/unconfigured submissions while the mutation service independently revalidates. Slot-change details include optional current published requested/replacement meeting definitions and resolver display name (not invented historical snapshots). The client normalizes non-JSON/network failures, offers local retries, announces successful decisions/withdrawal and prevents changing request/filter selection during a decision. Existing schedule controls now use shared design primitives. After the user-approved full-workbook permission review, `ScheduleSlotAssignmentService` allows only Advisors/Coordinators to mutate advising slots/lifecycle; `ScheduleAssignmentService` and template writes allow only Coordinators (requirements 28–31, 76–82). Administrators retain schedule/template/term reads, while server-derived `WeeklySchedule.canEditSchedule` hides lifecycle controls on every shared schedule route. Their capacity panel and directory expose no assignment controls. Requirement 102 financial reversals retain their separate Administrator/Coordinator authorization and related extra-hours cleanup. A full 31–49 audit and permission evidence are recorded in [Student Schedule](STUDENT-SCHEDULE.md).

### Schedule drafts and extra-hours requests (requirements 24, 62, 71–74, 83–87, 96)

Administrator requirement 24 uses `POST /api/course-offerings/duplicate` and the existing `CourseOfferingService`/repository. It copies source-term offerings to a target term as unpublished drafts, resets slot assignments/capacity, skips courses already offered in the target, and returns room/instructor overlap warnings for review. Copied slot types are normalized to the model's lowercase values, including legacy source rows stored as `Lecture`, `Tutorial`, or `Lab`. The operation is same-origin and Administrator-only.

Advisor/Coordinator draft editing is exposed in the advising student schedule workspace through `GET|POST|PATCH /api/advising-schedules/[studentId]` and `POST|DELETE /api/advising-schedules/[studentId]/courses`. `AdvisingScheduleBuilderService` validates active staff, term/deadline, academic prerequisites, major/semester cohort, published term offerings, mandatory-course protection, and the hour limit. `selectedCourses` is persisted separately from assigned meetings, so a course may be selected before its slots are complete; removing a course releases all its assigned offering seats in the same MongoDB transaction. Incomplete drafts remain explicitly savable. Course-code renames and delete-reference checks include `schedules.selectedCourses`.

The Advisor extra-hours panel uses `GET|POST /api/extra-hours-requests`; Coordinators use the same protected, paginated reader at `/coordinator/extra-hours` and decide through `PATCH /api/extra-hours-requests/[id]/decision`. Search covers exact student ID and Advisor name/email; filters cover term, Advisor, Coordinator decision, settlement option, and settlement status. `ExtraHoursRequestService` derives repeat/new pricing from catalogue and academic records, checks selected/outstanding/requested hours, rejects probation, and revalidates eligibility before approval. Advisor withdrawal is owner-only and pending-only via `POST /api/extra-hours-requests/[id]/withdraw`. Mutations use same-origin checks. Approval marks a request `awaitingPaymentChoice` and deliberately does not alter schedules or create a financial record; payment and post-payment schedule application remain the owners of the separate payment requirements.

The graduation exception currently treats current semester 9 or 10 as graduating within one year, following user clarification; review this policy assumption before production use. No request collection indexes are provisioned automatically (`autoIndex: false`).

Wallet (requirement 89): `/student/wallet` calls `GET /api/wallet/me` with a strict signed session. WalletService authorizes only active Advising Students, re-reads their account and passes the stored student ID to WalletRepository. The repository reads narrow projections from User and FinancialRecord, with bounded stable cursor pagination. Current balance comes from `users.walletBalance`, never from summing a history page. Only effective wallet movements are selected; malformed money fails explicitly and missing recorded balances remain unavailable. The FinancialRecord model is registered as `financial_records` with auto-create/index disabled for this read-only slice. Payment/refund writers and index provisioning remain separate integration responsibilities. See [Wallet contracts](WALLET.md).

Extra-hours financial records (requirements 98–102): Coordinator `/coordinator/financial-records` and Administrator `/admin/financial-records` use the shared list UI and `GET /api/financial-records/extra-hours`. The server-authorized service allows only active Coordinator/Administrator actors and reads request-linked financial records with student/request summaries, strict DTO validation and stable cursor pagination. Search matches exact student IDs, exact ObjectId request IDs, or case-insensitive literal substrings of transaction/deferred-charge references. Filters are applied server-side for an inclusive Cairo-calendar `createdAt` date range, settlement option, and status; search and all active filters can be combined. Cursors are bound to the signed-in staff user, normalized search term, and full filter set. Each displayed result has a keyboard-accessible View details action that opens a native dialog populated from the selected list DTO; closing the dialog returns to the unchanged search, filters, and page without another request. Reversal details show the retained reason, staff account ID, and timestamp.

`POST /api/financial-records/extra-hours/[id]/reverse` requires same-origin active Administrator access and a reason. The service revalidates the actor; the repository uses one MongoDB transaction to validate and reverse an eligible approved request and source financial record, including exact request amount and settlement-option consistency. A paid wallet/gateway charge is credited to the student's wallet once, its original record becomes `refunded`, a distinct `refund` ledger record is inserted, and the request status becomes `refunded`. An unpaid installment deferred charge becomes `cancelled` without wallet credit. Both paths record actor/reason/time and remove request-attributed schedule additions while releasing offering capacity and recalculating the schedule. Missing attribution or inconsistent data aborts the transaction. Requirements 90/91 writers must stamp `assignedSlots.extraHoursRequestId` on applied additions. The FinancialRecord model declares the request/date pagination index, which must be provisioned explicitly because automatic index creation is disabled. `npm run test:extra-hours-reversal:persistence` exercises the transaction against a disposable local replica set when `EXTRA_HOURS_REVERSAL_TEST_MONGODB_URI` is supplied; this opt-in persistence test was not run during implementation.

Requirement 127 export: `GET /api/financial-records/extra-hours/export?format=csv|pdf` reuses the authenticated list service and its exact search/filter validation. `ExtraHoursFinancialRecordService.listAll` follows the stable cursor in 50-row batches, exporting all matching rows rather than the current page; the export request intentionally omits pagination. The route returns a private attachment. CSV serialization quotes values and neutralizes spreadsheet formulas; PDF generation uses the installed `pdf-lib` with multipage record detail layouts. The shared Coordinator/Administrator list offers separate CSV and PDF downloads using the currently applied filters. Export tests cover role checks, filter forwarding, complete pagination, file headers/validity, and CSV injection protection.

Notifications (requirement 5): `/notifications` uses a strict signed session for all five roles. `GET /api/notifications` returns a recipient-scoped cursor page and unread count; `PATCH /api/notifications/[id]/read` atomically records the first read timestamp. Route adapters call NotificationService, NotificationRepository and the single notifications model. A separate server-only NotificationPublisherService accepts validated event keys and deduplicates deliveries per recipient. Coordinator membership and assignment events now publish notifications atomically in their existing transactions; other domain producers for requirements 117–121 remain their owners' later work. The open feed checks for changes every 10 seconds and on focus/visibility return. Advising mutations and notification mark-read share a Host-aware same-origin check. Final unit, local database, production HTTP and browser verification passed; exact counts and integration boundaries are recorded in [Profile final verification](PROFILE-VERIFICATION.md). See [Notifications](NOTIFICATIONS.md).

Own Profile (requirements 4 and 15): `/profile` calls `GET /api/profile/me` through a strict signed-session boundary. `ProfileService` enforces self-only access and constructs an allowlisted role-specific DTO; `ProfileRepository` reads projected fields from the existing User and Schedule models. Server-only runtime composition injects the existing ScheduleRepository for Cairo-date current-term resolution. The feature has no write operations, profile collection, academic-history dependency, or demo fallback. Navigation uses the verified current account rather than the URL prefix and includes My profile for all five roles. See [Profile contracts and handoff](PROFILE.md) for missing-data states, privacy, shared-file changes and test evidence.

Advising Open student details show one Schedule and requests card per academic term with schedule/request records, newest first. Each card contains Academic term, Schedule status, Pending requests, Workflow status, Blocking step, and Last workflow update, calculated independently from that term's records. The repository discovers term references across schedules and all five request collections, including request-only terms, then reads scoped snapshots. These fields were moved out of the common academic overview to avoid duplicates. Current profile/academic data and assignment history remain; historical GPA or semester values are not fabricated because users store only their current profile. The selected term is included when present; students without term records fall back to the current term. Added a test for cross-term request isolation.

Advisor and coordinator student directory tables share the scoped `student-directory-table` rules in `globals.css`: fixed table layout at desktop (`lg`), wrapping headers/badges/links/cell contents, long-email breaking, and 8px horizontal cell padding. Their PageShell uses the available desktop width so all columns fit, including actions and account status. Buttons retain at least 44px height and can grow for wrapped labels. Smaller viewports retain a scrollable 1200px table for readability; all columns remain available. This also applies to the administrator directory that reuses the coordinator page.

Open student preserves the row's academic-term ID in its URL, through both role pages and the advising details API, so the displayed schedule and pending requests match the list's selected term. Advising details prominently show a Schedule and requests section in addition to the academic overview. Without an explicit term, details still use the current academic term.

Student lists and details now expose Academic term, Schedule status, and Pending requests separately from Workflow status. Repository snapshots include all five pending-request types (slot change, mandatory removal, extra hours, exit exam, submitted graduation plan). The advisor term selector defaults to Current academic term; status/request filters resolve that term server-side when none is explicitly selected. An explicit term selection continues to support another term. Clearing filters restores the current-term context while retaining all advising students, including those without a schedule. Coordinator/admin directory reads show current-term fields. Current semester remains the student's study level and is not used as an academic-term identifier.

Requirement 122 adds the Coordinator-only `/coordinator/workflow` dashboard backed by `GET /api/coordinator/workflow`. It reuses the directory repository snapshot and system-derived workflow calculation, then groups each student's status and actionable request entries by student type, work type, and assigned Advisor. Completed group swaps are associated with both participants; advising entries cover draft/review/processing schedules, pending slot changes and approvals, and extra-hours settlements. The dashboard is read-only and does not trust or update stored `users.workflowStatus`.

Academic term filtering now constrains the advising directory to students with a schedule in that term even when no schedule status is selected. Schedule status and pending-request filters further intersect those students. Development data for this behavior is documented in `docs/DATABASE.md` under Advising filter development fixtures.

Removed-advisor visibility: the student-directory repository selects the assigned advisor's `inAdvisingSystem` and the service returns `assignedAdvisorRemoved`. Coordinator/admin directory and profile views show the advisor name/email in the error color with an Advisor removed badge. The shared advising list/details use their populated advisor membership flag for the same treatment. Coordinator membership changes refresh the adjacent student directory immediately; reassignment or re-adding the advisor clears the warning on subsequent reads. Assignments and audit history remain preserved.

Advising workspace integration (8 Oct 2026): `src/app/api/advisors/_http.ts` resolves the shared authenticated actor for advisor and coordinator APIs; client workspace headers and `ADVISOR_DEMO_MODE` no longer choose an identity or persistence path. Mutations require same-origin requests and service role checks. `/coordinator/students/[studentId]` uses the same `AdvisingStudentDetailsView` as `/advisor/students/[studentId]` for coordinator access to advising students, and `/admin/students/[studentId]` renders the same view read-only for administrators (`workspace="administrator"`: no assignment form, back link and schedule links point to the admin pages). Normal students retain the general directory profile; the coordinator view hides View schedule for normal students because the staff schedule reader limits coordinators to advising students. Coordinator-only assignment controls preserve the existing transactional history/audit behavior. Advisor list/detail responses derive workflow state from real schedule/request snapshots for the selected or current term, rather than trusting stored status fields. Existing automatic filters, membership lookup, academic records, and assignment history remain available. Tests in `tests/advisorAccess.test.ts` verify signed actor identity, common details, coordinator-only assignment/membership, email lookup, and combined filter validation.

Advisor membership notifications now appear on `/notifications`; the legacy panel was removed from `/advisor/students`. The legacy owner-scoped membership endpoint remains available. Requirement 13's email delivery now reuses the Gmail SMTP transport configured by `SMTP_USER` and `SMTP_PASS` (10 Oct 2026), via `sendSmtpEmail` in `src/lib/mailer.ts`; Resend settings are no longer required. Add/remove emails use the plain sender address and return the SMTP message ID to the existing durable email-event flow. Delivery failures remain pending for retry without rolling back membership. SMTP does not guarantee exactly-once delivery if delivery succeeds but recording success fails. No existing pending messages were dispatched during this change.

Advisor and coordinator dropdowns support typing search directly in the top selection rectangle through the shared `DropDown` component's opt-in `searchable` prop; there is no separate search box in the menu. Enabled for advising workspace filters, active-advisor assignment, coordinator student filters/group assignment, and schedule-template creation/list/student-assignment controls. Matching is case-insensitive against option labels; typing preserves the selected value, reopening clears search, closing restores the selected label, selecting an option blurs the search input to prevent accidental typing, and keyboard arrows/Enter/Escape remain supported. Other dropdown consumers retain their existing behavior.

```text
Client / React Component
        |
        v
Next.js Route Handler
        |
        v
Zod Validator
        |
        v
Service Layer
        |
        v
Repository Layer
        |
        v
Mongoose Model
        |
        v
MongoDB
```

The client initiates an API request. The Route Handler receives and parses it, validates untrusted input with a Zod schema, calls a service with validated input, and returns an HTTP response. The validator checks input shape and values; it does not itself invoke the service. Validation errors are handled at the API boundary. Services enforce business rules and authorization, coordinate workflows, and call repositories. Repositories own database queries through Mongoose models. Models describe persistence structure and constraints. MongoDB stores the documents.

Pages and layouts focus on routing and rendering. The diagram describes the intended client/API flow; it does not require pages to make HTTP requests to their own server during build-time rendering.

## Advising rules

Requirements 59, 60, 63–70, and 79 use `/advising/students/[studentId]/rules` for Advisors and Coordinators, and a read-only Administrator view at `/admin/students/[studentId]/rules`. `GET /api/advising-students/[studentId]/rules` returns the advising reason, calculated allowance, schedule status, bachelor eligibility, mandatory courses, eligible courses, and live draft validation. Saves go to `PUT .../rules/mandatory` and `PUT .../rules/bachelor-project`. Advisors submit removals with `POST .../rules/removal-requests`. Coordinators use `/coordinator/mandatory-removals` and `/api/mandatory-course-removals`. `AdvisingRulesService` owns the rules. `AdvisingRulesRepository` owns the schedule selection and removal queries. Approval of a removal deletes that course from open drafts in the same transaction.

## Dependency rules

The advising workspace Advisor dropdown pins All advisors first and, for advisors, My assigned students second. Remaining advisor names retain alphabetical order. The shared `DropDown` supports this via optional `pinnedValues`; other lists retain their default sorting.

```text
Components -> API (HTTP requests)
Route Handlers -> Validators + Services
Services -> Repositories
Repositories -> Models + lib connection helper
Models -> Mongoose / MongoDB
```

- React components and pages must not directly query MongoDB.
- Route Handlers contain HTTP handling, not raw Mongoose queries.
- Services contain business decisions, not HTTP responses or React rendering; database queries belong in repositories.
- Repositories contain database access, not UI logic or large business workflows.
- Models focus on schemas, field types, required fields, indexes, timestamps, references, and schema-level constraints.
- MongoDB/Mongoose connection setup belongs in lib. Keep database modules and server integration secrets out of client imports.
- Zod input-validation schemas belong in src/validators. Business rules belong in services; database queries do not belong in validators.
- Shared TypeScript definitions belong in types; prefer safe inference over duplicated schema types.
- Generic reusable helpers belong in utils; infrastructure helpers belong in lib.
- Constants must not contain secrets. Use environment variables for credentials.
- These boundaries are documentation conventions; no automated import-boundary enforcement is added.

## Where does this code go?

All paths are relative to the repository root.

| Code | Location |
| --- | --- |
| React component | src/components |
| Low-level reusable UI control | src/components/ui |
| Shared application component | src/components/shared |
| Page / layout / route group | src/app |
| API endpoint (Route Handler) | src/app/api |
| MongoDB/Mongoose connection | src/lib |
| Mongoose schema/model | src/models |
| Database query | src/repositories |
| Business logic / authorization decisions | src/services |
| Zod validation schema | src/validators |
| Shared TypeScript type | src/types |
| Generic utility | src/utils |
| React hook | src/hooks |
| Application constant | src/constants |

Each listed folder has a README describing its responsibilities, exclusions, interactions, and hypothetical filenames.

## Documentation-only example

```text
POST /api/users
        |
        v
src/app/api/users/route.ts
        |
        v
src/validators/user.validator.ts
        |
        v
src/services/user.service.ts
        |
        v
src/repositories/user.repository.ts
        |
        v
src/models/User.ts
        |
        v
MongoDB
```

This hypothetical flow illustrates placement only. It is not implemented and does not define a sign-up feature: the requirements explicitly say there is no sign-up. The Route Handler would validate input, call the service, and map its result to a response. The service would enforce the applicable rules and call a repository; the repository would use the model and connection helper.

## Existing specification questions

Do not silently resolve these while implementing features:

- Student IDs: root instructions and the users field description say xx-xxxxx, while the database format regex permits four or five trailing digits and requirements 50-51 say XX-XXXX with a five-digit example.
- Timetable days: resolved 9 Oct 2026. Saturday is a valid slot day, so timetable days run Saturday through Thursday, matching the standardized enums.
- UI/UX sprint differences are already recorded in the requirements and root instructions.

Authentication (requirements 1–3): `POST /api/auth/login` verifies credentials through `AuthService` and issues the signed `guc_session` cookie; `src/lib/session.ts` signs and verifies tokens without database imports, and `src/lib/auth.ts` resolves the cookie to an active user for Route Handlers and pages. `src/proxy.ts` (the Next.js 16 name for middleware) redirects signed-out page requests to `/login` and keeps each role inside the prefixes listed in `src/constants/auth.ts`; it is a routing convenience, so every Route Handler must still call `getAuthenticatedActor`. Development-only demo identity headers are disabled in production.

Sign-out is enforced on the server. `POST /api/auth/logout` and its `GET` fallback resolve the cookie through `revokeSessionsFromRequest` in `src/lib/auth.ts`; when it belongs to an active account, `UserRepository.revokeSessions` stores `users.sessionsRevokedAt = now` before the cookie is cleared. `getActorFromSessionToken` rejects any token whose `issuedAt` is at or before `sessionsRevokedAt` (and, as before, before `passwordChangedAt`), so a copied cookie stops working immediately. Because the revocation is per account, signing out signs the user out on every device and browser. `AuthService.login` returns `sessionIssuedAt` from `nextSessionIssuedAt`, which is strictly after the last revocation, so a login straight after a sign-out is accepted. A missing, forged, expired or already revoked cookie skips the write and still gets 200 with a cleared cookie. If the revocation write fails, `POST` returns the error and keeps the cookie so the navigation's `GET` fallback can retry; the `GET` fallback logs the failure and always clears the cookie. `src/proxy.ts` only checks the signature, so a revoked cookie can still reach a page shell, but every page and Route Handler that resolves the actor rejects it.

## Verification

Database DNS (10 November 2026): `src/lib/db.ts` uses Node's system-configured DNS resolution. Do not force public DNS servers globally: the previous Google DNS override caused Atlas SRV lookup `ECONNREFUSED` on this network while the configured system resolver succeeded. Connection caching, URI handling, errors and repository boundaries are unchanged.

Course model index verification (27 November 2026): `Course.code` declares `unique: true` on the field only. Do not add a second `CourseSchema.index({ code: 1 })`; Mongoose 9.12 warns about the duplicate and may ignore options on one definition. The existing MongoDB unique index is unchanged, and `tests/courseCatalogue.test.ts` asserts one schema-level unique code index.

For local development, prefer the localhost URL printed by `npm run dev`. When opening the app through a LAN IP or another hostname, put that exact hostname in `DEV_ALLOWED_ORIGINS` in the ignored `.env.local` (comma-separated, no scheme or port) and restart the dev server. `next.config.ts` passes this explicit list to Next.js `allowedDevOrigins`; localhost remains allowed by default. Without this entry, Next.js 16.4.6 can serve the login HTML while blocking development resources, leaving the form non-interactive. Do not replace the list with a blanket wildcard. This setting applies only to development assets; it does not bypass login or change database permissions.

From the repository root, run npm run lint. For a TypeScript check with generated App Router types, run node node_modules/next/dist/bin/next typegen, then node node_modules/typescript/bin/tsc --noEmit --incremental false. The production build command is npm run build; the existing layout uses next/font/google, which may require network access during a build.
# Advisor directory display

The root layout mounts `src/components/navigation/scrollToTop.tsx` to reset page scroll on initial mount, pathname navigation, and browser page restoration. Browser scroll restoration is manual while mounted; explicit anchor links retain their target behavior, and same-page filtering does not reset scroll.

The shared advising-student directory hides its Previous/Next navigation when the results fit on one page, retaining navigation for multiple pages so all students remain accessible.

The advisor profile's Membership notifications section (`src/components/advisors/membershipNotifications.tsx`) also initially shows the latest three notifications, with Show all notifications / Show less controls when more are available.

The coordinator's advisor directory in `src/components/advisors/advisorWorkspace.tsx` initially shows up to three matching advisors. A shared secondary button expands all matches or collapses to three, independently of the notification toggle. Search covers the full directory and changing the search collapses the results again.

### Notification delivery regression fix (9 October 2026)

The cross-account coordinator-to-advisor/student path is now covered through actual transactional repositories and browser reception. See docs/NOTIFICATIONS.md for recipient rules, event keys, rollback behavior, polling lifecycle and the historical-data boundary. Default tests: 189 pass / 2 opt-in skip; local replica-set persistence: 10 pass; lint/build pass. Initial feed-only verification missed these producer connections. No shared database writes were performed by the fix.

Coordinator advisor management (9 Oct 2026): Removed the Recent membership notifications panel and Show all notifications control from `src/components/advisors/advisorWorkspace.tsx`, including its unused email-history fetch and state. Advisor directory expansion and membership controls remain available; notification delivery and the dedicated `/notifications` feed are unchanged.

Removed-advisor access (11 Oct 2026): an advisor with `users.inAdvisingSystem !== true` is denied every advising-workspace read and write in the service layer with 403 `You are no longer in the advising system. Contact your coordinator.` The shared message and `isRemovedAdvisor()` live in `src/services/advisor.errors.ts` and are used by `requireAdvisorRole` (`AdvisorService`), `authorizeRead` (`AcademicHistoryService`) and `ScheduleService.getWeeklySchedule`. `_http.ts` copies the flag onto `AdvisorActor`. Login, `/profile`, `/notifications` and the advisor's own membership notifications stay available. Administrators may call only the read endpoints `GET /api/advisors` and `GET /api/advising-students/[studentId]` (`requireAdvisingReader`); every other advising action still rejects them. Advising client requests throw `AdvisorRequestError` with the HTTP status; 401/403/404 hide Retry, and a 403 on `/advisor/students` replaces the directory with the error. Tests: `tests/advisorAccess.test.ts`.

Coordinator advisor management (10 Oct 2026): `/coordinator/advisors` now shows advisor membership management only, with a Student directory link. The duplicate advising-student search, filters, results and pagination are hidden and their directory request is skipped for this page. Requirement 8 filters remain on `/coordinator/students`; requirement 52 filters remain on `/advisor/students`. Requirement 14 assignment/reassignment remains in coordinator advising-student details. Keep these role-specific page responsibilities when changing the shared `AdvisorWorkspace`.

The coordinator advisor directory displays every matching advisor immediately; the three-advisor limit and Show all advisors / Show less toggle were removed. Name/email search and membership controls remain available.

# Calendar sync (requirement 116, 9 November 2026)

Students connect Google Calendar from the Calendar sync card on their own `/profile` page (moved from `/student/schedule` on 23 Nov 2026; `src/components/profile/profileCalendarSync.tsx` loads term/status/version through `useStudentSchedule` and renders `calendarSyncCard.tsx`) and sync their own **processed** schedule as weekly recurring events. The OAuth callback returns to `/profile?calendar=<outcome>`.

- Routes: `GET /api/calendar/google` (status), `DELETE /api/calendar/google` (disconnect), `GET /api/calendar/google/connect` (redirect to Google consent), `GET /api/calendar/google/callback` (OAuth redirect target), `POST /api/calendar/google/sync` (body `{ termId? }`). All resolve the student from the signed session only; POST/DELETE also require `isSameOriginMutation`.
- Layers: `src/lib/calendarApi.ts` (HTTP/error mapping) → `src/services/calendar.service.ts` (rules; injectable, unit-tested) → `src/repositories/calendar.repository.ts` and `src/lib/googleCalendarClient.ts` (Google OAuth/Calendar v3 over `fetch`, no `googleapis` dependency). Wiring is in `src/services/calendarRuntime.service.ts`. Pure event building is `src/utils/calendarEvents.utils.ts`.
- OAuth: scope `calendar.events` only, `access_type=offline` and `prompt=consent` so a refresh token is returned; a random `state` is kept in the httpOnly, SameSite=Lax `guc_calendar_oauth_state` cookie (path `/api/calendar/google`, 10 minutes) and compared in constant time. Only the encrypted refresh token is stored (see `calendar_connections` in `docs/DATABASE.md`).
- Events: one per assigned slot, starting on the first matching weekday on or after `terms.teachingStart`, `RRULE:FREQ=WEEKLY;UNTIL=<end of teachingEnd in Cairo, as UTC>`, `timeZone: "Africa/Cairo"`. Title `CODE Title · Type`, location = room, description lists course, type, time, room, instructors (only when the published offering has them) and term.
- Re-sync deletes the previous sync's events first; a failure part-way rolls back the events it created and remembers any it could not remove.
- Setup: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, optional `GOOGLE_REDIRECT_URI` in `.env.local` (see `.env.example`). In Google's Testing publishing status only listed test users can connect, and refresh tokens expire after about 7 days.

# Schedule activity history (requirements 123–126, 9 November 2026)

- Pages: `/coordinator/activity` and `/admin/activity` (both render `src/components/schedule-activity/scheduleActivityPage.tsx`), plus a "Schedule activity history" section for one student at the end of `src/components/advisors/advisingStudentDetails.tsx`, shown only in the Coordinator and Administrator workspaces (not to Advisors). Navigation gained "Activity history" for both roles in `src/utils/navigation.utils.ts`.
- API: `GET /api/schedule-activity` (`studentId?`, `action?` = `processSchedule|reopenSchedule`, `fromDate?`, `toDate?`, `search?`, `page`) and `GET /api/schedule-activity/export` (same filters + `format=csv|pdf`, no page). Session-only actor; authentication is checked before validation; 25 entries per page; export includes every matching entry (up to 10,000, otherwise 422) as a download with `private, no-store`.
- Layers: `src/lib/scheduleActivityApi.ts` → `src/services/scheduleActivity.service.ts` (Coordinator/Administrator only) → `src/repositories/scheduleActivity.repository.ts`. CSV/PDF in `src/utils/scheduleActivityExport.utils.ts` (formula-safe CSV with BOM; landscape `pdf-lib` table with filter summary and page numbers).
- Recording: `scheduleActivityRepository.record` runs inside the process/reopen transactions in `src/repositories/scheduleSlotAssignment.repository.ts` (Ahmed Salah's requirement 81/82 code; the user approved this small hook on 9 Nov 2026). `src/services/scheduleSlotAssignment.service.ts` passes `staff: toScheduleActivityStaff(actor)`. The recorder files must not import `server-only`, because the schedule slot tests import that repository directly.

# Advising-deadline reminders (requirement 121, 9 November 2026)

- `src/instrumentation.ts` starts `src/lib/advisingReminderScheduler.ts` on Node.js servers (`next dev` / `next start`): one check 30 s after start, then hourly, never overlapping. Opt out with `ADVISING_REMINDERS=disabled`.
- `src/services/advisingDeadlineReminder.service.ts` finds terms whose `advisingDeadline` is 0–7 Cairo days away and picks the most urgent stage (7, 3 or 1 day; stage 1 includes the deadline day). It publishes through the existing `notificationPublisherService` (category `schedule`; Advisors link to `/advisor/students`, Coordinators to `/coordinator/workflow`) and records each send in `advising_deadline_reminders`.
- Emails reuse `sendSmtpEmail` but only when `ADVISING_REMINDER_EMAILS=enabled` and SMTP is configured, so local runs against shared data do not email real staff.


Requirement 94 adds private owning-student JSON/PDF settlement documents at GET `/api/extra-hours/[id]/receipt?format=json|pdf`. The existing payment HTTP/service/repository layers validate the current approved settlement and matching recorded financial evidence inside a read transaction. New `ExtraHoursReceipt` DTO and pure pdf-lib utility produce paid receipts or explicitly unpaid deferred confirmations from stored installment snapshots. UI controls reuse SecondaryButton/Alert, handle load/download errors and do not create records or initiate payments. No new persistence schema. See PROFILE-MILESTONE-2 for checks/manual tests and built-in PDF font limitations.

Requirement 95: `/student/extra-hours/history` and `/advising/extra-hours/history` use a shared read-only client with decision filters, request paging and expandable separately paged financial outcomes. Thin history routes → strict history schemas → injected ExtraHoursHistoryService → server-only ExtraHoursHistoryRepository → existing User/FinancialRecord/native extra_hours_requests. Active student self-scope and active Advisor/Coordinator advising-student read scope are enforced in the service; removed Advisors and other roles denied. Cursors bind actor/target/filter/request. Stored Coordinator decisions/notes/dates and recorded financial outcomes remain evidence; missing/overwritten transitions are never invented. No writers or new collection. Details/manual checks: PROFILE-MILESTONE-2.

Requirement 97: `/student/payments` and GET `/api/extra-hours/payments/me` expose only the active owning Advising Student's request-linked financial records, with combined method/status filters and actor/filter-bound stable cursor paging. Layering: studentPaymentsView → studentPaymentsApi/validator → injected StudentPaymentsService → server-only StudentPaymentsRepository → User/FinancialRecord plus a bounded request-link ownership lookup. The existing requirement-95 record schema is reused; internal ownership evidence is removed. Broken/foreign links fail safely; general wallet movements without request links remain in Wallet. Page guard precedes generic student routing. Existing Wallet/Extra hours link to the feature; no persistence or payment mutations. Verification/manual data: PROFILE-MILESTONE-2.

Requirement 117 (12 Nov 2026): scheduleRequest, scheduleSlotAssignment, extraHoursPayment and extraHoursFinancialReversal compose StudentNotificationRepository in their domain transactions. Pure role/event mapping is in studentNotification.utils; active recipient lookup stays in repositories. Existing notification feed reused. Absent extra-hours decision/graduation-plan/exit-exam writers remain integration gaps, not completed features. See NOTIFICATIONS.md for hooks and verification.

Requirement 119 (12 Nov 2026): ScheduleRequestRepository composes AdvisorSlotNotificationRepository for committed pending submissions and withdrawals. It resolves the current active advising student/assigned Advisor, checks active advising membership and touches the Advisor revision inside the same transaction. Pure message mapping remains in advisingNotification.utils. Existing assignment producer and feed unchanged; missing recipients skip delivery, storage errors roll back domain writes. See NOTIFICATIONS.md for verification/manual tests.

15 Nov 2026: CoordinatorNotificationRepository provides a server-only transactional fan-out hook. Strict schema in validators, types in types, content constants and pure mapper separate; no API or background scan. See NOTIFICATIONS.md for integration scope and tests.
### Selected-requirement UI QA fixes - 15 November 2026

TermService.listTerms allows active Administrator/Advisor/Coordinator reads; term management remains Administrator-only. utils/selectedCourses.ts extracts codes from strings or objects; repository merges preserve metadata. Catalogue references cover both formats. Legacy extra-hours eligibility is nullable in list DTOs and explicitly unavailable in UI, while new-write validation and approval checks remain enforced. The server page supplies the Advisor-only submission capability. See STUDENT-SCHEDULE.md and EXTRA-HOURS-REQUESTS.md for browser evidence and compatibility boundaries.

Logout POST now takes a required Request for installed Next.js validation. Node reminder imports sit inside an explicit NEXT_RUNTIME === nodejs branch, excluding MongoDB from Webpack's Edge compilation. Webpack production build passes. All 12 selected requirements passed exercised production browser flows on an isolated database; shared-account read checks also passed without runtime errors.


### Pending financial reversals - 18 November 2026

See [Financial reversal requests](FINANCIAL-REVERSAL-REQUESTS.md). Three role workspaces use the layered financial-reversal-requests API, strict schemas, FinancialReversalRequestService and its repository/model. Active Students are self-scoped; active Advisors are assigned-student scoped; active Coordinators review all requests. Submission and all active Coordinator notifications share a transaction through the existing notification repository. Approval and the existing reversal executor share a session, so the decision rolls back if execution fails. Direct Administrator reversal remains supported and fulfills pending requests in the reversal transaction. Coordinators execute through pending-request approval. The existing reverseRecord(input) call remains supported, with optional external ClientSession for request approval. The new unique partial pending-charge index prevents duplicate requests. Shared source records need no migration. Default tests 440 passed / 5 skipped; dedicated production-browser/persistence checks 8 passed. See the feature context for exact integration and verification.

18 November permission clarification: direct refund/cancellation is Administrator-only at both HTTP and service boundaries. Coordinator financial-record dialogs expose read controls, and Coordinator reversals run only through approved pending requests. The Admin route supplies the direct-action UI capability. See FINANCIAL-REVERSAL-REQUESTS.md for verification.

# Graduation plans and exit exams (requirements 103–115, 10 November 2026)

In-app publication (20 November): graduation repository mutations publish through `graduationNotification.repository.ts` using the existing notification schema/repository and the same MongoDB session. Notification indexes are prepared before starting transactions. Failed/stale writes do not publish; failed publication rolls back domain writes. Private draft events are owner-only, while submitted/accepted/exit-request decisions target their documented active recipients with role-safe links. Stable entity/event/version keys provide idempotency; no email transport is involved.

Exit-exam candidate flow (11 November): the static `/api/exit-exam-requests/eligible-students` GET route delegates query validation/authentication/error mapping to graduation handlers and role/window checks to `GraduationService.exitCandidates`. Repository `planningTerms` supplies dates; a bounded `User` aggregation filters single-failure/catalogue/duplicate-request candidates before count/pagination and projects only the candidate DTO. The client debounces ID search, aborts outdated reads and automatically loads context on selection; no client-side scan of all students or per-student eligibility request loop is used. Existing request creation remains authoritative for live state/duplicate checks. No collection, index, schema or mutation contract changed.

Advisor plan searches use student ID/name/email only: `MongoGraduationRepository.plans` derives student-search mode from the server-created Advisor ownership scope. Matching student IDs are combined with the unchanged owner/privacy conditions. Coordinator plan searches keep student-ID/Advisor-name/email matching, and exit-exam filters retain their existing semantics. There is no client-controlled search-role override or schema change.

Graduation filtering uses escaped literal partial student-ID/name/email matching in the existing repository; explicit `studentId` lookup remains exact and role/privacy scopes are unchanged. The Coordinator filter's `/api/advisors` integration uses `advisorRequest` for that endpoint's `{data}` contract rather than `graduationRequest`'s `{success,data}` contract. List failures provide retry feedback; no shared API contract or database schema was changed.

Navigation correction (10 November): the student picker is now confined to the separate `/advisor/graduation-plans/new` page. The saved-plan landing page links there through Create graduation plan; it no longer embeds the picker. Automatic search and the existing student/plan resolution are preserved.

`GraduationStudentPicker` is a client directory integration on the Advisor plan landing page and empty create page. It reuses protected, paginated `/api/advising-students` and `advisorRequest`, with debounced name/ID/email search, AbortController cleanup and loading/error/empty/page states. Student links use the existing editor's owner-scoped plan resolution and planning context; no new backend query, permission or collection was introduced. The manual student-ID/Load form is removed. Existing plan-list filters and Coordinator/student workspaces remain intact.

Latest credit/submit interaction: `graduationSelectionIssue` performs the immediate per-course credit check in the editor, leaving rejected selections unchanged with an inline message. `GraduationService.draftTerms` independently rejects over-limit drafts using live context. The editor's Submit action awaits a protected create/update, then calls the existing submit endpoint with the saved version; a save failure stops the sequence, and a finalization failure preserves the saved private draft. This keeps optimistic concurrency and existing API/service/repository boundaries intact.

The later user-requested single-plan rule uses a unique student-ID index plus a service precheck. Student loading opens the creating Advisor's existing plan instead of constructing another draft; private-plan content and IDs remain owner-only. `scripts/ensure-graduation-plan-index.mjs` provides guarded, non-destructive index provisioning. `src/hooks/useGraduationAction.ts` supplies three-second button feedback, and success notices survive create/delete navigation. The delete confirmation reuses the larger existing native-dialog pattern. See `docs/GRADUATION.md` for the complete behavior and verification.

The new `/advisor/graduation-plans`, `/coordinator/graduation-plans`, `/student/graduation-plan` and role-specific `/exit-exams` pages use `src/components/graduation/` and the existing design primitives. Thin `/api/graduation-plans` and `/api/exit-exam-requests` Route Handlers delegate to `src/lib/graduationApi.ts`, strict validators, the injectable `GraduationService`, and the server-only `MongoGraduationRepository`/models. No existing feature layer was replaced. See [Graduation contracts and verification](GRADUATION.md).

Private drafts are creator-only, submitted plans are locked, Coordinator rejection returns the same plan to a private draft, and acceptance makes its recorded roadmap visible to the owning Advising Student. Finalization uses live academic requirements, exact published offerings, earlier-term prerequisites, one-year dates, semester/probation allowances, separate term/course-specific extra-hours approvals and exact approved exit exams. Repository-provided transactions plus version/status predicates protect edits, submission, deletion and decisions; list scopes are applied before counting/pagination. Per the user's 10 November request, Advisors and Advising Students show their navigation links at the top on desktop again (the student's longer link set wraps in a row below the brand/actions); their original mobile/tablet menus and the Coordinator's existing all-width menu are preserved. Reminder/email/notification and payment writers are unchanged.


## Notification writer composition ? 15 November 2026
GraduationRepository and AdvisingRulesRepository compose existing notification publishers inside domain transactions. Graduation transaction setup and mandatory-removal service prepare notification storage before starting the transaction. Result versions form event revisions; duplicate removal insertion does not publish. No new route, collection, email or public publisher. Build/TypeScript/lint and isolated persistence/browser verification pass; details in PROFILE-MILESTONE-2.md.
Publication integration (18 November): unified the schedule schema and navigation with origin/main's advising-rules/graduation additions. AdvisingRulesRepository reads both selected-course formats and preserves metadata when writing. The graduation candidate query captures optional search text before the aggregate callback for TypeScript narrowing. Two advising-rule fetch effects now clear errors in successful response callbacks, satisfying the existing React lint rule. Integration checks and publication outcome are recorded in AGENTS.md.

## 18 November notification composition
ExtraHoursRequestRepository owns transactions pairing create/conditional decision writes with existing Coordinator/student publishers. Existing service authorization is retained. Reviewed financial reversals pass their session to the reversal writer, which publishes the existing student event within that transaction. Notification preparation is outside the outer transaction; no duplicate Coordinator publisher was added. Verification and limits: PROFILE-MILESTONE-2.md.
