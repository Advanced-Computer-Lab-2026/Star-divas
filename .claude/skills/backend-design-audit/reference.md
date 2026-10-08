# Backend rules and conventions

Rules marked **[ARCH]** come from `docs/ARCHITECTURE.md`, and **[DB]** from `docs/DATABASE.md`. Rules marked **[REPO]** are this repo's majority convention where those documents are silent. Report a [REPO] drift as an inconsistency, not a spec violation, and say the team can change the convention instead.

## Request flow [ARCH]

```text
Component -> HTTP -> Route Handler -> Zod validator -> Service -> Repository -> Mongoose model -> MongoDB
```

| Layer | Folder | Owns | Must not |
| --- | --- | --- | --- |
| Route Handler | `src/app/api/**/route.ts` | Parse the request, validate it with a schema from `src/validators`, resolve the actor (`getAuthenticatedActor`), call one service, and map the result or error to an HTTP response | Run Mongoose queries, import models or `@/lib/db`, make role or ownership decisions, or define Zod schemas |
| Validator | `src/validators/<feature>.validator.ts` | Zod schemas for bodies, query strings, and route params, plus inferred input types | Touch the database or services, or encode business rules such as deadlines or ownership |
| Service | `src/services/<feature>.service.ts` | Business rules, authorization (role, ownership, deadlines), workflow coordination, and calculations | Return `Response`/`NextResponse`, import `next/server`, or call Mongoose models directly |
| Repository | `src/repositories/<feature>.repository.ts` | Every Mongoose query. Call `await connectToDatabase()` first, and return plain data (`.lean()`) | Contain HTTP, React, or multi-step business workflows |
| Model | `src/models/<Entity>.ts` | Schema fields, types, required values, enums, indexes, timestamps, refs, and schema constraints | Contain workflows or HTTP logic |
| Infrastructure | `src/lib` | The DB connection (`db.ts`), session verification (`auth.ts`), email, and shared HTTP error mapping | Contain feature business rules |
| Types / utils / constants | `src/types`, `src/utils`, `src/constants` | Shared DTO types, pure helpers, and enum arrays (`as const`) | Contain secrets (constants) or server-only imports (utils used by the client) |

Other boundary rules:

- Components and hooks never import models, repositories, services, or `@/lib/db`; they call the API. [ARCH]
- Server modules that touch the database or secrets start with `import "server-only"`, so a client import fails the build. [ARCH: "keep database modules out of client imports"; the mechanism is REPO]
- `src/lib/auth.ts` reading users through `userRepository` is the documented exception: the session seam lives in lib. Do not copy this pattern into routes.

## Route Handler contract [REPO]

The majority pattern is Course Offerings and Academic History:

```ts
export async function GET(request: Request, context: RouteContext) {
  try {
    const params = paramSchema.safeParse(await context.params);
    if (!params.success) {
      return NextResponse.json({ error: "Validation failed", details: z.flattenError(params.error) }, { status: 400 });
    }
    const actor = await getAuthenticatedActor(request);
    const data = await featureService.doThing(params.data, actor);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return featureErrorResponse(error);
  }
}
```

- Use `NextResponse.json` rather than bare `Response.json`, except for binary or streaming bodies such as the transcript PDF.
- Success bodies are `{ success: true, data }`, and lists may add `count`. Don't use bare top-level keys such as `{ students }` or `{ workflow }`.
- Error bodies are `{ error: string }`. Validation errors add `details` (a flattened Zod error); don't use `issues`. `ZodError.flatten()` is deprecated in Zod 4, so use `z.flattenError(error)`.
- Invalid JSON returns 400 with a specific message.
- Status codes:

  | Status | Meaning |
  | --- | --- |
  | 400 | Invalid input |
  | 401 | No session |
  | 403 | Wrong role or not the owner |
  | 404 | Not found |
  | 409 | Uniqueness conflict |
  | 422 | Business rule or deadline failed |
  | 503 | Database unavailable |
  | 500 | Unexpected error, with the generic message "Internal server error" |
- Unexpected errors are logged with `console.error` on the server and never echoed to the client. Never log request bodies with `console.log`, because they can hold student data.
- Each feature maps its domain errors in one helper, such as `academicErrorResponse` in `src/lib/academicApi.ts` or `advisorResponse` in `src/app/api/advisors/_http.ts`. That helper is the one place a route imports `ZodError`.
- Services throw typed errors: classes extending `Error`, or one error class with a `status`. Routes map them to HTTP; services never pick an HTTP status by returning a response.
- Every route other than logout authenticates the actor (`getAuthenticatedActor`) and passes it to the service. The service decides whether that actor's role is allowed. Dev-only routes return 404 when `NODE_ENV === "production"`.
- Only add `export const runtime = "nodejs"` when the route uses Node-only APIs; Node is already the default.

## Services and repositories [REPO]

- Export a class plus a singleton instance, such as `export class CourseOfferingService {…}` and `export const courseOfferingService = new CourseOfferingService();`. Pure derivation helpers with no I/O belong in `src/utils/<feature>.utils.ts`, not loose functions in `src/services`.
- Services receive repositories by constructor injection when they need test doubles (as `AdvisorService` does), so tests don't need MongoDB.
- Repositories return lean objects or DTOs, never Mongoose documents that leak into routes.

## Naming [REPO]

| Kind | Pattern | Example |
| --- | --- | --- |
| Service / repository / validator / types | camelCase feature + layer suffix | `studentDirectory.service.ts`, `courseOffering.repository.ts` |
| Model | PascalCase entity | `CourseOffering.ts` |
| lib and utils | camelCase | `academicApi.ts`, `slot.utils.ts` |
| Route folders | kebab-case URL segments | `course-offerings/[id]/route.ts` |

## Models vs DATABASE.md [DB]

- Collection names are snake_case and match the `## <collection>` headings in `docs/DATABASE.md`. Every schema sets `collection` explicitly.
- Document fields are camelCase and match the documented field tables, with no undocumented fields. Don't use `strict: false`.
- **The model registration name must equal the collection name** (`mongoose.model("course_offerings", …)`). `DATABASE.md` refs use collection names (`ref: terms`, `ref: users`), and Mongoose resolves `ref` by model name.
- One model per collection. A second model over the same collection (such as a lightweight read model) is drift: reuse or extend the main model.
- Cross-collection fields are `Schema.Types.ObjectId` with `ref: "<collection>"`, as documented.
- Enums come from `src/constants` (`as const` arrays) and are reused in both the Mongoose `enum` and Zod `z.enum(CONSTANT)`, so validators never retype literal lists. Values must match DATABASE.md > Standardized Enums and Formats.
- Format patterns (student ID, emails, academic year) come from DATABASE.md > Format Patterns. Flag a regex that differs, but also note the open questions in ARCHITECTURE.md > Existing specification questions rather than resolving them.
- Timestamps: `timestamps: true` on every schema.

## Security and safety

- No secrets or connection strings in code. Use `process.env` in server modules only, and keep `.env.example` in sync. [ARCH]
- Authorization is enforced in services for every write and for every read of another person's data: student-owned resources check ownership, and staff reads check the role. [ARCH]
- Demo or mock fallbacks (`ADVISOR_DEMO_MODE`, the academic mock data, demo identity headers) must be disabled in production.
- No `any` in backend code; type Zod output with `z.infer`.

## Tests and verification

- Pure business rules (status derivation, validation helpers, calculations) have unit tests in `tests/` that run with `npm test` and don't need MongoDB.
- Verification commands: `npm run lint`, `node node_modules/next/dist/bin/next typegen`, `node node_modules/typescript/bin/tsc --noEmit --incremental false`, `npm test`, `npm run build`. [ARCH]

## Feature slices (as of the skill's creation)

Use this list as a starting map; re-derive it with the commands in SKILL.md step 1.

| Feature | Routes | Validator | Service | Repository | Models |
| --- | --- | --- | --- | --- | --- |
| Course Offerings (req 22–23) | `/api/course-offerings`, `/[id]` | `courseOffering` | `courseOffering` | `courseOffering` | `CourseOffering` |
| Academic History (req 54–58, 61) | `/api/students/[studentId]/{academic-history,transcript,transcript/pdf,preferences}` | `academicHistory` | `academicHistory` | `user`, `course`, `term`, `mandatoryCourseRemoval` | `User`, `Course`, `Term`, `MandatoryCourseRemovalRequest` |
| Advisors (req 11–14, 50–53) | `/api/advisors/**`, `/api/advising-students/**` | `advisor` | `advisor` (+ `advisor.errors`) | `advisor`, `advisor-demo` | `User`, `AdvisorEmail` |
| Student directory (req 6) | `/api/students`, `/api/workflow-test` (dev) | `student-directory` | `student-directory`, `student-workflow` | `student-directory` | `StudentWorkflow` |
| Auth | `/api/auth/logout` | — | — | `user` (via `lib/auth`) | `User` |
