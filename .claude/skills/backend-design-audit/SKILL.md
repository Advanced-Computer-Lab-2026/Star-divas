---
name: backend-design-audit
description: Audits this repo's backend (Next.js Route Handlers, Zod validators, services, repositories, Mongoose models) for inconsistencies between features and against docs/ARCHITECTURE.md and docs/DATABASE.md. Runs a layer-boundary and convention drift scan, traces each feature slice from route to model, compares API contracts across features, and reports findings per feature. Use when the user asks to audit, check, or review backend, API, architecture, layering, or database-model consistency, ARCHITECTURE.md compliance, or backend tech debt.
---

# Backend design audit

Report-only by default. Do not edit code unless the user asks for fixes.

`docs/ARCHITECTURE.md` (layers and placement) and `docs/DATABASE.md` (collections, fields, enums, formats) are the sources of truth. [reference.md](reference.md) is this repo's reading of them plus the majority conventions where they are silent. If a spec document and reference.md disagree, the spec wins; say so in the report.

## Workflow

```
Audit progress:
- [ ] 1. Map the feature slices
- [ ] 2. Run the drift scan
- [ ] 3. Trace each slice against the rules
- [ ] 4. Compare features with each other
- [ ] 5. Check models against DATABASE.md
- [ ] 6. (Optional) Verify behaviour
- [ ] 7. Write the report
```

### 1. Map the feature slices

```bash
rg --files src/app/api -g 'route.ts'
rg --files src/validators src/services src/repositories src/models src/lib
```

Group the files into vertical slices (route → validator → service → repository → model). Start from the slice table at the end of reference.md and update it from what you find. Note which requirement each slice implements (`docs/REQUIREMENTS.md`, `docs/TODO.md`).

### 2. Run the drift scan

From the repository root:

```bash
bash .cursor/skills/backend-design-audit/scripts/audit.sh
```

Every hit is a lead, not a verdict: open the file and confirm before reporting. Group repeated hits (for example, 12 files missing `server-only`) into one finding with a file list.

### 3. Trace each slice against the rules

Grep can't see intent. For each slice, read the route, then follow the calls down, checking against [reference.md](reference.md):

- Does the route only parse, validate, authenticate, call one service, and map the result? Is there business logic or a query hiding in it?
- Is every untrusted input (body, query, params) validated by a schema in `src/validators` before use?
- Is authorization decided in the service, and is it correct for the requirement (role, ownership, deadline)? Is any endpoint reachable without authentication?
- Do services throw typed errors and stay free of HTTP? Do repositories own every query and call `connectToDatabase()`?
- Can an unexpected error leak internals (raw `error.message`, stack traces, logged request bodies)?
- Are enums imported from `src/constants` rather than retyped?
- Are the pure rules unit-tested in `tests/`?

### 4. Compare features with each other

Build a matrix of the same concern across features: response envelope, error body and validation details, status codes, error-mapping helper, auth call, service/repository export style, file naming, demo/mock fallback, tests. Anything that differs without a reason is an inconsistency, even if each version is individually allowed by ARCHITECTURE.md.

### 5. Check models against DATABASE.md

For each model, open its `## <collection>` section in `docs/DATABASE.md` and compare collection name, field names and types, required fields, enums, refs (`ref` must match a registered model name, which must equal the collection name), indexes and uniqueness, and timestamps. Also flag documented collections that two models claim, and model fields the document doesn't list.

### 6. (Optional) Verify behaviour

Run the checks from ARCHITECTURE.md > Verification: `npm run lint`, `node node_modules/next/dist/bin/next typegen`, `node node_modules/typescript/bin/tsc --noEmit --incremental false`, `npm test`. If a dev server can run, probe a few routes with `curl` for the contract you are reporting:

- Invalid input should return 400 with `details`.
- No session should return 401.
- The wrong role should return 403.

Without `MONGODB_URI`, expect 503 or 500 from database-backed routes. `ADVISOR_DEMO_MODE=1 npm run dev` gives in-memory Advisor data.

### 7. Write the report

Use this structure:

```markdown
# Backend design audit: <date>

## Summary
<One paragraph: overall state, the count by severity, the single biggest theme.>

## Findings by feature
### <Feature> (requirements <n>)
| Severity | Issue | Where | Rule | Suggested fix |
| --- | --- | --- | --- | --- |
| High | POST creates offerings without authentication | `src/app/api/course-offerings/route.ts:16` | ARCH: authorization in services | Resolve the actor and enforce `administrator` in the service |

## Cross-feature inconsistencies
| Concern | Feature A | Feature B | Recommended standard |

## Models vs DATABASE.md
| Model | Collection | Issue | Fix |

## Scan output
<Total from audit.sh and anything dismissed as a false positive, with the reason.>
```

Severity:

- **High:** a security, data-integrity, or functional-correctness risk. Examples: an unauthenticated or wrongly authorized endpoint, unvalidated input reaching a query, internals leaked to clients, a model that contradicts DATABASE.md in a way that loses or corrupts data, or a `ref` that can't resolve.
- **Medium:** a layer-boundary violation (a query in a route or service, HTTP in a service, Zod outside validators), the same concern implemented differently across features, or an untested core rule.
- **Low:** naming, export style, deprecated API usage, or envelope and casing drift with no functional impact.

Requirements are graded all-or-nothing across front end, back end, and database. Call out any finding that could make a requirement fail its demo.

## Additional resources

- Rules, conventions, and the feature slice map: [reference.md](reference.md)
- Scan script: [scripts/audit.sh](scripts/audit.sh)
