# Application architecture

The Next.js application root is the repository root. This guide defines the intended layer boundaries. Implemented vertical slices currently include Course Offerings, Academic History, Academic Terms, and Course Catalogue; folder README examples remain documentation only and do not define additional features.

Before significant application work, read [root instructions](../AGENTS.md), [requirements](REQUIREMENTS.md), [database specifications](DATABASE.md), and [team assignments](TODO.md). These remain the project specifications. Folder README examples do not authorize new features or change those specifications.

## Technology stack

Versions below were checked against package.json and installed packages on 1 October 2026. Ranges are declarations; installed versions are a local snapshot.

| Area | Package / technology | package.json | Installed |
| --- | --- | --- | --- |
| Frontend / framework | Next.js App Router | 16.3.8 | 16.3.8 |
| Frontend | React / React DOM | 19.2.8 | 19.2.8 |
| Language | TypeScript | ^5 | 5.9.3 |
| Styling | Tailwind CSS / @tailwindcss/postcss | ^4 | 4.3.3 |
| Database ODM | Mongoose | ^9.10.3 | 9.10.3 |
| Validation | Zod | ^4.6.5 | 4.6.5 |
| Lint | ESLint | ^9 | 9.39.5 |
| Lint configuration | eslint-config-next | 16.3.8 | 16.3.8 |
| Compiler | babel-plugin-react-compiler | 1.0.0 | 1.0.0 |

Backend: Next.js Route Handlers using the Node.js runtime. No separate backend server is introduced. Database: MongoDB through the cached Mongoose connection helper in `src/lib/db.ts`. Implemented models include course offerings plus the shared user, course, term, and mandatory-course-removal records required by Academic History. The student directory at `/coordinator/students` is available to Coordinators and Administrators; only Administrators see account controls. Requirement 10 uses `PATCH /api/students/[studentId]/account-status`, `StudentAccountService`, and `UserRepository` to update only student-account status and clear pending reset OTPs on deactivation, retaining academic, scheduling, workflow, and audit history. Administrator term management uses `/admin/terms`, `/api/terms`, `TermService`, and `TermRepository`; term APIs authorize using the active user resolved from the signed `guc_session` cookie, and the admin page sends same-origin session credentials without caching term data. Administrators can update the six term dates at any time, with retroactive deadline changes taking effect immediately. Term dates are date-only and deadlines are inclusive through the selected calendar day in Cairo. Administrator course catalogue management uses `/admin/courses`, `/api/courses`, `CourseService`, and `CourseRepository`; course-code changes update all structured references, including historical records, in one MongoDB transaction, and deletion is blocked while references exist. The catalogue presents a responsive table with code/name, type, recommended majors, and credit hours; search combines with a single exact recommended-semester filter, and results are sorted by earliest recommended semester, then course code. Selecting a row opens the full details and course actions. Rows have a scoped token-based hover affordance and keyboard focus/activation. `npm run import:curriculum` prevalidates the complete MET/DMET data batch and transactionally upserts the concrete coded courses; it is a guarded developer data loader, not the requirement-128 administrator CSV-upload flow. MongoDB transactions require a replica set or sharded deployment. The MongoDB server version is not established by package.json.

Package manager: npm, with package-lock.json. Local tools are Node.js 20.19.6 and npm 10.8.2; these versions are not pinned by package.json. The @types/node declaration is a type package, not a runtime pin.

The app uses src/app, strict TypeScript, and the @/* import alias for src/*. React Compiler is enabled in next.config.ts. Tailwind is wired through PostCSS and app/globals.css. ESLint uses Next.js Core Web Vitals and TypeScript configurations. Request validation should normally use Zod schemas located in src/validators.

## Application flow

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

## Dependency rules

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
- Timetable days: database standardized enums include Saturday, while the schedules assignedSlots.day description says Sunday through Thursday.
- UI/UX sprint differences are already recorded in the requirements and root instructions.

Authentication (requirements 1–3): `POST /api/auth/login` verifies credentials through `AuthService` and issues the signed `guc_session` cookie; `src/lib/session.ts` signs and verifies tokens without database imports, and `src/lib/auth.ts` resolves the cookie to an active user for Route Handlers and pages. `src/proxy.ts` (the Next.js 16 name for middleware) redirects signed-out page requests to `/login` and keeps each role inside the prefixes listed in `src/constants/auth.ts`; it is a routing convenience, so every Route Handler must still call `getAuthenticatedActor`. Development-only demo identity headers are disabled in production.

## Verification

From the repository root, run npm run lint. For a TypeScript check with generated App Router types, run node node_modules/next/dist/bin/next typegen, then node node_modules/typescript/bin/tsc --noEmit --incremental false. The production build command is npm run build; the existing layout uses next/font/google, which may require network access during a build.
