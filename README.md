# GUC Advising — University Schedule Management System

A centralized academic advising and schedule management web application built for the German University in Cairo (GUC) as part of **CSEN 704 / DMET 706 (Winter 2026)**.

---

## Motivation

Academic advising, timetable construction, group swaps, extra credit-hour requests, and graduation planning at GUC traditionally rely on fragmented spreadsheets, emails, and paper forms across students, academic advisors, coordinators, and administrators. **GUC Advising** replaces these manual workflows with a single role-based platform where:

- **Normal & Advising Students** view their weekly schedules, export PDF timetables, sync to Google Calendar, submit group swaps or slot-change requests, track academic history and transcripts, manage their wallet, and follow graduation plans.
- **Advisors** manage assigned advising students, build and validate course-level draft schedules, request mandatory course removals or extra credit hours, and draft graduation plans and exit-exam requests.
- **Coordinators** oversee the advising workflow dashboard, manage advisor membership, assign study groups, review removal/extra-hours/slot-change/graduation/exit-exam requests, and audit schedule activity.
- **Administrators** manage academic terms and deadlines, maintain the course catalogue (including bulk CSV import), publish course offerings, activate/deactivate student accounts, and process financial record reversals.

---

## Build Status

> **Current state (Sprint 2):** Active development on `main`. `npm run lint` passes with 0 errors, and `npm test` passes **476 of 482** automated tests (with **6** opt-in MongoDB replica-set persistence tests skipped when no local replica-set URI is provided).

### Known Issues & Limitations

- **MongoDB Replica Set Required for Transactions:** Multi-document ACID transactions (used in course-code renames, seat reservations, schedule swaps, slot changes, and financial reversals) require a MongoDB replica set or sharded cluster; they will fail on a standalone MongoDB instance.
- **Manual Index Provisioning:** Several Mongoose models (such as `FinancialRecord` and request collections) set `autoIndex: false`, so production databases must provision declared indexes explicitly.
- **Optional External Integrations:** Google Calendar OAuth (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`) and Gmail SMTP (`SMTP_USER`, `SMTP_PASS`) are optional in local development. Without SMTP credentials, password-reset OTPs are logged to the server console instead of emailed.
- **Policy Assumptions:** The graduation-exception rule currently treats `currentSemester` 9 or 10 as graduating within one year; legacy records missing newer metadata fields are not automatically backfilled.
- **Convention-Based Layer Boundaries:** Architectural boundaries (`Route Handler → Validator → Service → Repository → Model`) are documented in `docs/ARCHITECTURE.md` rather than enforced by an automated ESLint import-boundary plugin.

---

## Code Style

The codebase uses **strict TypeScript** with the `@/*` import alias (`src/*`), **ESLint** (`eslint-config-next/core-web-vitals` and `eslint-config-next/typescript`), and the **React Compiler** (`babel-plugin-react-compiler`).

### Architecture & Naming Conventions

- **Layered Flow:** `Client / React Component → Next.js Route Handler (src/app/api) → Zod Validator (src/validators) → Service (src/services) → Repository (src/repositories) → Mongoose Model (src/models) → MongoDB`.
- **File Naming:**
  - `PascalCase` for Mongoose models (`User.ts`, `Course.ts`) and component names.
  - `camelCase` with role suffixes for backend modules (`auth.service.ts`, `course.repository.ts`, `wallet.validator.ts`, `schedule.types.ts`, `wallet.utils.ts`).
  - `kebab-case` for Next.js App Router route segments (`src/app/api/extra-hours-requests`, `src/app/coordinator/financial-records`).
- **Symbol Naming:**
  - `PascalCase` for React components, TypeScript interfaces/types, and custom error classes (`AuthService`, `WalletDataError`).
  - `camelCase` for functions, methods, hooks, and variables (`connectToDatabase`, `getOwnWallet`).
  - `UPPER_SNAKE_CASE` for constants, regex patterns, and environment variables (`ROLE_HOME_PATHS`, `FORMAT_PATTERNS`, `SESSION_COOKIE_NAME`).

---

## Screenshots

### 1. Login & Role-Based Entry (`/login`)
![Login Screen](docs/screenshots/01-login.png)

### 2. Normal Student Weekly Schedule (`/student/schedule`)
![Student Weekly Schedule](docs/screenshots/02-student-schedule.png)

### 3. Advisor — Advising Students Directory (`/advisor/students`)
![Advisor Students Directory](docs/screenshots/03-advisor-students.png)

### 4. Coordinator — Pending Work & Workflow Dashboard (`/coordinator/workflow`)
![Coordinator Workflow Dashboard](docs/screenshots/04-coordinator-workflow.png)

### 5. Administrator — Course Catalogue & CSV Import (`/admin/courses`)
![Administrator Course Catalogue](docs/screenshots/05-admin-courses.png)

### 6. Advising Student — Wallet & Transaction History (`/student/wallet`)
![Student Wallet](docs/screenshots/06-student-wallet.png)

---

## Tech / Framework Used

Built on a **TypeScript Next.js + MongoDB** stack (MERN-equivalent with Next.js App Router Route Handlers serving the Node.js backend):

| Layer | Technology | Version (`package.json`) |
| --- | --- | --- |
| Framework & Backend | Next.js (App Router + Route Handlers) | `16.3.8` |
| UI Library | React / React DOM | `19.2.8` |
| Language | TypeScript | `^5` |
| Styling | Tailwind CSS (`@tailwindcss/postcss`) | `^4` |
| Database & ODM | MongoDB + Mongoose | `^9.10.3` |
| Validation | Zod | `^4.6.5` |
| Authentication | `bcryptjs` + HMAC-SHA256 `HttpOnly` cookies | `^3.0.3` |
| PDF Generation | `pdf-lib` (transcripts, schedules, financial exports) | `^1.17.1` |
| Email Delivery | `nodemailer` (Gmail SMTP) | `^10.0.16` |
| Testing & Linting | `node:test` + `tsx`, Playwright, `axe-core`, ESLint | `^4.23.15` / `^1.64.1` |

---

## Features

All core Sprint 1 and Sprint 2 features across the five user roles (`normalStudent`, `advisingStudent`, `advisor`, `coordinator`, `administrator`):

- **Authentication & Security:** GUC email/password login, 6-digit OTP password reset via SMTP, server-side session revocation on logout, and administrator student account activation/deactivation.
- **Profile, Notifications & Wallet:** Role-scoped profile view, live-polled notification feed across all roles, and advising student wallet balance & movement ledger (EGP).
- **Student & Advisor Directories:** Searchable, multi-filter student directories with per-term schedule/request snapshots, coordinator advisor membership management (with SMTP notifications), and advisor assignment with audit history.
- **Terms, Course Catalogue & Offerings:** Academic term date management (inclusive Cairo-time deadlines), course catalogue CRUD with atomic course-code rename propagation, transactional CSV bulk import, course offerings & slot capacity management, and term offering duplication.
- **Schedules, Templates & Student Requests:** Weekly timetable viewer, processed schedule PDF download, Google Calendar OAuth sync, study-group templates and normal-student assignment, anonymous peer-to-peer group swap requests, and advising student slot-change requests with clash/capacity comparison.
- **Academic History, Advising Rules & Drafts:** Academic history, PDF transcript export, scheduling preferences, credit-hour allowance & probation/bachelor eligibility validation, mandatory course removal requests, course-level draft schedule builder, atomic slot assignment, and schedule lifecycle transitions (`draft` → `readyForStudentReview` → `processed` → `reopened`).
- **Extra Hours, Financial Operations & Audit:** Advisor extra-hours requests, Coordinator approval, student payment/installment settlement & receipts, financial record search/filter/CSV+PDF export, atomic administrator financial reversals/refunds, Coordinator pending-work workflow dashboard, and schedule activity audit log.
- **Graduation Plans & Exit Exams:** Multi-term graduation plan builder (private drafts and submitted plans), Coordinator review, student accepted-plan view, and exit-exam request/approval workflows.

---

## Code Examples

### 1. Cached MongoDB Connection (`src/lib/db.ts`)
```ts
/** Reuses one Mongoose connection across Next.js development reloads and requests. */
export async function connectToDatabase(): Promise<typeof mongoose> {
  if (cached.conn) return cached.conn;

  if (!cached.promise) {
    cached.promise = mongoose.connect(getMongoUri()).catch((error: unknown) => {
      cached.promise = null;
      throw new DatabaseConnectionError(error);
    });
  }

  try {
    cached.conn = await cached.promise;
    return cached.conn;
  } catch (error) {
    cached.conn = null;
    throw error;
  }
}
```

### 2. Timing-Safe Login & Domain Enforcement (`src/services/auth.service.ts`)
```ts
/** Requirement 1: GUC email + password, active accounts only. */
async login(input: LoginInput): Promise<LoginResult> {
  const user = await this.users.findByEmail(input.email);
  const passwordMatches = await bcrypt
    .compare(input.password, user?.passwordHash ?? DUMMY_HASH)
    .catch(() => false);
  if (!user || !passwordMatches || !emailMatchesRole(user)) {
    throw new AuthError(INVALID_CREDENTIALS, 401);
  }
  if (user.accountStatus !== "active") {
    throw new AuthError(
      "This account is inactive. Contact the administration to reactivate it.",
      403
    );
  }
  return {
    user: toSessionUser(user),
    sessionIssuedAt: nextSessionIssuedAt(
      user.sessionsRevokedAt,
      this.now().getTime()
    ),
  };
}
```

### 3. Thin Route Handler with Auth & Zod Validation (`src/app/api/courses/route.ts`)
```ts
export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor(request);
    courseService.authorizeCatalogueManagement(actor);
    const parsedBody = await parseJsonBody(request);
    if ("response" in parsedBody) return parsedBody.response;
    const parsed = courseCatalogueSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: z.flattenError(parsed.error) },
        { status: 400 }
      );
    }

    const data = await courseService.createCourse(parsed.data, actor);
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (error) {
    return courseErrorResponse(error);
  }
}
```

### 4. Cursor-Paginated Wallet Movement Mapping (`src/services/wallet.service.ts`)
```ts
function toMovement(record: WalletFinancialRecord, studentId: string): WalletMovement {
  const amount = normalizeWalletAmount(record.amount);
  const balance =
    record.resultingWalletBalance == null
      ? null
      : normalizeWalletAmount(record.resultingWalletBalance);
  if (
    record.studentId !== studentId ||
    record.currency !== "EGP" ||
    record.settlementOption !== "wallet" ||
    !WALLET_MOVEMENT_RECORD_TYPES.some((type) => type === record.recordType) ||
    !WALLET_SETTLED_STATUSES.some((status) => status === record.status) ||
    amount === null ||
    amount <= 0
  ) {
    throw new WalletDataError();
  }
  return {
    id: record.id,
    type: record.recordType as WalletMovementType,
    direction:
      record.recordType === "refund" || record.recordType === "walletCredit"
        ? "credit"
        : "debit",
    amount,
    createdAt: record.createdAt.toISOString(),
    referenceNumber: record.referenceNumber,
    relatedRequestId: record.extraHoursRequestId,
    resultingBalance: balance,
    status: record.status,
  };
}
```

### 5. Transactional Group Swap Submission (`src/services/scheduleSwap.service.ts`)
```ts
async submit(actor: RequestActor, input: { term: string; desiredGroups: number[] }) {
  return this.repository.transaction(async (store) => {
    const student = await requestPerson(store, actor, ["normalStudent"]);
    const term = requireValue(await store.term(input.term), "Term not found.");
    requireDeadline(term, "swapDeadline", this.clock());
    const { schedule, offerings } = await completeSchedule(store, student, term, "processed");
    if (!schedule.studyGroup) throw new ScheduleRequestError("A current standard group is required.");

    const templates = await store.templates(term.id);
    for (const group of input.desiredGroups) {
      const candidates = templates.filter(
        (template) =>
          template.studyGroup === group &&
          haveSameCourseCodeSet(
            template.slots.map((slot) => slot.courseCode),
            courseCodes(schedule)
          )
      );
      if (group === schedule.studyGroup || candidates.length !== 1) {
        throw new ScheduleRequestError("Choose eligible destination groups from your schedule preview.");
      }
      validateSlots(candidates[0].slots, offerings, term);
    }

    const record: SwapRecord = {
      id: store.newId(),
      requesterStudentId: student.studentId!,
      requesterScheduleId: schedule.id,
      term: term.id,
      academicYear: term.academicYear,
      season: term.season,
      currentGroup: schedule.studyGroup,
      desiredGroups: input.desiredGroups,
      registeredCourseCodes: courseCodes(schedule),
      status: "open",
      matchedWithStudentId: null,
      matchedScheduleId: null,
      matchedGroup: null,
      completedAt: null,
      submittedAt: this.clock().toISOString(),
    };
    await store.lockTerm(term.id);
    await store.touchPerson(student);
    await store.insertSwap(record);
    return record;
  });
}
```

---

## Installation

### Prerequisites

- **Node.js** `>= 20` and **npm** `>= 10`
- **MongoDB** (MongoDB Atlas or a local replica set — required for multi-document transactions)

### Setup Steps

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/Advanced-Computer-Lab-2026/Star-divas.git
   cd Star-divas
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and fill in at least the required values:
   ```bash
   cp .env.example .env.local
   ```
   Required in `.env.local`:
   - `MONGODB_URI` — MongoDB connection string
   - `SESSION_SECRET` — long random string for signing `guc_session` cookies

   Optional in `.env.local`:
   - `SMTP_USER` / `SMTP_PASS` — Gmail address and App Password for OTPs, advisor membership emails, and deadline reminders
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` — Google Calendar OAuth sync

3. **Run the development server (or production build):**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

   For a production build:
   ```bash
   npm run build
   npm start
   ```

---

## API References

All API routes live under `src/app/api/` and validate inputs with Zod before delegating to services.

| Method | Endpoint | Access / Role | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | Authenticates GUC email/password and issues `guc_session` cookie |
| `POST` | `/api/auth/logout` | Authenticated | Revokes server-side sessions (`sessionsRevokedAt`) and clears cookie |
| `GET` / `POST` | `/api/courses` | Administrator | Lists all catalogue courses or creates a new course |
| `POST` | `/api/courses/import` | Administrator | Validates and atomically imports courses from CSV |
| `GET` / `POST` | `/api/terms` | Staff (GET) / Admin (POST) | Lists academic terms or creates a new term with Cairo deadlines |
| `POST` | `/api/course-offerings/duplicate` | Administrator | Copies source-term offerings into a target term as unpublished drafts |
| `GET` / `POST` | `/api/advising-schedules/[studentId]` | Advisor / Coordinator | Reads or saves a student's course-level draft schedule |
| `GET` / `POST` | `/api/schedule-swaps` | Normal Student | Lists open/own swap requests or submits a new group swap |
| `GET` / `POST` | `/api/slot-change-requests` | Advising Student / Staff | Lists slot-change requests or submits a new slot-change request |
| `GET` / `POST` | `/api/extra-hours-requests` | Advisor / Coordinator | Lists or submits extra credit-hour requests |
| `GET` | `/api/financial-records/extra-hours` | Coordinator / Admin | Searches, filters, and cursor-paginates extra-hours financial records |
| `POST` | `/api/financial-records/extra-hours/[id]/reverse` | Administrator | Atomically refunds a paid charge or cancels an unpaid deferred charge |
| `GET` | `/api/wallet/me` | Advising Student | Returns the student's wallet balance and paginated movement history |
| `GET` / `POST` | `/api/graduation-plans` | Advisor / Coordinator | Lists or creates multi-term graduation plans |
| `GET` | `/api/notifications` | All Authenticated Roles | Returns recipient-scoped notifications and unread count |

---

## Tests

The repository includes both a **Jest** test suite (`tests-jest/core.test.ts`) and the full **Node.js (`node:test` + `tsx`)** integration/unit suite (`tests/**/*.test.ts`).

### 1. Jest Suite (`tests-jest/core.test.ts`)

```bash
npm run test:jest
```

Includes **5 passing Jest tests** (`5 passed, 0 failed`):

1. `loginSchema accepts GUC student/staff emails and rejects external domains` — verifies `@student.guc.edu.eg` and `@guc.edu.eg` domain rules in `src/validators/auth.validator.ts`.
2. `newPasswordSchema enforces minimum length, letter, and number rules` — verifies password strength validation.
3. `normalizeWalletAmount accepts valid two-decimal EGP amounts and rejects invalid values` — verifies nonnegative 2-decimal EGP normalization in `src/utils/wallet.utils.ts`.
4. `formatWalletAmount formats amounts in EGP with two decimal places` — verifies currency formatting (`EGP 1,800.00`).
5. `session tokens sign, verify, and reject tampered payloads` — verifies HMAC-SHA256 signing and tamper rejection in `src/lib/session.ts`.

### 2. Full `node:test` Suite (`tests/**/*.test.ts`)

```bash
npm test
```

Latest verified run on `main`: **482 tests** — **476 passed**, **0 failed**, **6 skipped** (opt-in MongoDB replica-set persistence tests).

### Example Test Cases

1. **`tests/auth.test.ts` — Session & Password Reset Security:**
   - `"login returns the session user and role home for valid credentials"` — verifies bcrypt verification and role home routing.
   - `"signing out revokes the session on the server, so a copied cookie stops working"` — verifies `sessionsRevokedAt` invalidates reused cookies.
   - `"password reset locks the code after five wrong attempts"` — verifies OTP brute-force lockout.
2. **`tests/courseCatalogue.test.ts` — Catalogue Integrity & CSV Import:**
   - `"course-code updates are sent through the atomic repository update"` — verifies cascading renames across structured references.
   - `"deletion is blocked while existing academic or schedule records refer to a course"` — prevents orphaned historical references.
3. **`tests/scheduleSwapRequests.test.ts` — Atomic Peer Swaps:**
   - `"36: open browse is anonymous, includes the complete timetable, and enforces group, subjects and status"` — ensures requester identity is never leaked in open swap listings.
   - `"37/38: complete exchanges all meetings, preserves seats/subjects, records both participants and withdraws accepter's open request"` — verifies atomic swap execution.
4. **`tests/wallet.test.ts` — Wallet Isolation & Precision:**
   - `"wallet rejects deleted, inactive, replaced and role-changed users"` — enforces live account revalidation.
   - `"money stays in EGP and only binary representation noise is normalized"` — verifies EGP formatting and validation.
5. **`tests/graduation.test.ts` — Graduation Planning Rules:**
   - Tests advisor draft creation, prerequisite/offering validation, coordinator approval/rejection, and student accepted-plan visibility.

---

## Contribute

1. Sync `main` and create a **feature branch** (do not commit directly to `main`, do not force-push, and do not rebase shared history):
   ```bash
   git switch main
   git pull origin main
   git switch -c feat/your-feature-name
   ```
2. Follow the architectural boundaries in `docs/ARCHITECTURE.md` (keep Mongoose queries in `src/repositories`, business rules in `src/services`, and Zod schemas in `src/validators`).
3. Run linting and tests before opening a Pull Request:
   ```bash
   npm run lint
   npm test
   ```
4. Open a Pull Request into `main` for team review and merge via merge commit.

---

## Credits

### Team Members (Star-divas — CSEN 704 / DMET 706)
- **Nouran** (Authentication, Calendar OAuth, Reminders & Activity Audit)
- **Omar Shereef** (Profile, Notifications, Wallet & Student Settlement)
- **Yahia** (Student Directory, Financial Records & Coordinator Workflow Dashboard)
- **Seif** (Student Schedule, Group Swaps & Slot-Change Requests)
- **Tawfik** (Academic History, Advising Rules & Mandatory Course Removals)
- **Mazen** (Advisors, Graduation Plans & Exit Exams)
- **Omar Khaled** (Terms, Course Catalogue, CSV Import, Offering Duplication & Extra Hours)
- **Ahmed Salah** (Course Offerings, Schedule Templates, Slot Assignments & Schedule Lifecycle)

### External Documentation & Learning Resources
- [Next.js App Router Documentation](https://nextjs.org/docs)
- [Mongoose Transactions & Schema Guide](https://mongoosejs.com/docs/transactions.html)
- [Zod Validation Documentation](https://zod.dev/)
- [Tailwind CSS v4 Documentation](https://tailwindcss.com/docs)
- [`pdf-lib` Documentation](https://pdf-lib.js.org/)
- [Nodemailer & Gmail SMTP Guides](https://nodemailer.com/usage/using-gmail/)
- [Google Calendar API OAuth 2.0 Guide](https://developers.google.com/calendar/api/guides/overview)
- Next.js App Router & MongoDB full-stack architecture tutorials (YouTube / Vercel official channels)

---

## License

This project is developed for academic coursework (**CSEN 704 / DMET 706**, German University in Cairo) under the **MIT License**.

### Third-Party Open-Source Licenses
- **Next.js, React, React DOM, Mongoose, Zod, Tailwind CSS, `bcryptjs`, `pdf-lib`:** MIT License
- **Nodemailer:** MIT-0 License
- **Playwright:** Apache 2.0 License
