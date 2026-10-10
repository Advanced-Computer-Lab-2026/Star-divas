---
name: requirement-qa-swarm
description: Tests this repo's requirements end to end in real browsers by splitting them per team member (docs/TODO.md) and running one Haiku 5.5 tester subagent per member in parallel, each with its own production server and Playwright browser, across every user role. Use when the user asks to QA, test, verify or check readiness of requirements, TODO items, a sprint, or a member's features before an evaluation.
---

# Requirement QA swarm

Report-only: testers never edit code. The parent agent prepares accounts and tooling, launches the testers, spot-checks their claims and writes the final report.

## Workflow

```
QA progress:
- [ ] 1. Scope the requirements
- [ ] 2. Prepare one login per role
- [ ] 3. Prepare browser tooling
- [ ] 4. Build once and check servers
- [ ] 5. Write the shared tester brief
- [ ] 6. Launch one tester per member, in parallel
- [ ] 7. Spot-check results as they arrive
- [ ] 8. Write the report
```

### 1. Scope the requirements

Read `docs/TODO.md`. Each row is one member, so one tester per row. Testers read only their own rows in `docs/REQUIREMENTS.md`, plus `AGENTS.md` and feature docs for routes. Record anything the user excludes (for example "skip the password-reset email") and pass it to that tester.

### 2. Prepare one login per role

Roles: administrator, coordinator, advisor, advisingStudent, normalStudent.

- List users per role with a read-only Mongoose query (`node --env-file=.env.local`).
- For any role without known credentials, create a `test.<role>` account through the app's `User` model, so it is schema-validated and bcrypt-hashed. Run the one-off `tsx` script from `.next/`, which is git-ignored, then delete it. Never change existing passwords.
- Seed what the requirements need through the app's own APIs as coordinator (for example assign a group schedule to the normal student, assign the test advisor to the advising student), not raw DB writes.
- Create disposable `qa.*` accounts for destructive tests (deactivation, group assignment), so testers running in parallel don't break each other's accounts.
- If MongoDB times out ("ReplicaSetNoPrimary"), ask the user to add the current IP to Atlas network access.

### 3. Prepare browser tooling

Run `bash .cursor/skills/requirement-qa-swarm/scripts/setup-qa-tools.sh`. It installs Playwright in `/tmp/qa-tools` (never the repo) at the version matching the cached Chromium, and smoke-launches it. Each tester drives its own headless browser through Node scripts. Don't use the shared browser MCP or the browser-use subagent; they can't run in parallel.

### 4. Build once and check servers

`npm run build` once on the branch under test. Testers each run `npx next start -p <port>` (3101, 3102, …), because Next.js allows only one `next dev` per project folder. Before launching, confirm a scripted login works on one `next start` instance (production session cookies are `secure`, and localhost accepts them).

### 5. Write the shared tester brief

Copy the brief template in [reference.md](reference.md) to `/tmp/qa/brief.md` and fill in the accounts table, the disposable accounts and their owners, and the repo path.

### 6. Launch one tester per member, in parallel

Use the per-member prompt template in reference.md, one `Task` call per member in a single message:

- `subagent_type: generalPurpose`, `model: claude-haiku-5-5-thinking-high`, `run_in_background: true`.
- Give each tester: member name and slug, its own port, requirement numbers with key routes, known data facts (what each test account contains), exclusions, and an exact allowed-writes list with the end state to restore.

### 7. Spot-check results as they arrive

For every FAIL, High-impact issue or security claim, verify it yourself before reporting (for example `curl` the endpoint with a saved session cookie). Note when a tester's "not testable" is really missing seed data. Confirm all tester servers are stopped (`ps aux | rg "next start -p 31"`).

### 8. Write the report

Use the report template in reference.md:

- readiness table;
- fix-first list, ordered by demo risk;
- details per member;
- shared-data findings;
- what testing left behind: accounts with passwords, and records the app can't delete.

Offer it as a copyable markdown code block.

## Safety rules (shared database)

- Read-only by default. Each tester may only make the writes its prompt lists, and must restore stated end states.
- Created records start with `QA` and are deleted at the end when the app supports it; list any that can't be.
- Never change passwords, deactivate shared test accounts, edit other people's records, or trigger real emails.
- Never edit, commit or push repository files during QA.

## Additional resources

- Tester brief, per-member prompt and report templates: [reference.md](reference.md)
- Playwright setup: [scripts/setup-qa-tools.sh](scripts/setup-qa-tools.sh)
