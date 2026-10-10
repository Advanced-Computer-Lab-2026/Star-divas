# Templates

## Tester brief (/tmp/qa/brief.md)

```markdown
# QA tester brief

You test ONE team member's requirements end to end in a real browser, for EVERY user role. Do NOT edit repository files or commit.

## Paths
- Repo (read-only): `<repo path>` (production build already done).
- Requirement text: only your rows in `docs/REQUIREMENTS.md`; routes in `AGENTS.md` and feature docs.
- Work dir: `/tmp/qa/<member-slug>/` for scripts, logs and screenshots.

## Server (PORT given in your task)
    cd "<repo path>" && nohup npx next start -p $PORT > /tmp/qa/<slug>/server.log 2>&1 &
    for i in $(seq 1 30); do curl -s -o /dev/null -w '%{http_code}' http://localhost:$PORT/login | grep -q 200 && break; sleep 1; done
Stop with `pkill -f "next start -p $PORT"`. Never touch other ports.

## Browser
    NODE_PATH=/tmp/qa-tools/node_modules node /tmp/qa/<slug>/test.js
- Use a new browser context per role (fresh cookies).
- Log in via the form: label "GUC email", label "Password" (exact), button "Log in".
- `ctx.request` shares the session cookie; mutating calls need header `origin: BASE`.
- Wait for data before judging, take a screenshot per verdict, and read `main.innerText()` when a selector fails.

## Accounts
| Role | Email | Password | Notes |
| --- | --- | --- | --- |
(filled in by the parent agent, plus disposable accounts and which tester owns each)

## Shared-database safety
Read-only unless your task allows a write. Prefix created records with `QA`, clean them up, and restore stated end states. Never change passwords, deactivate shared accounts, edit other records, or trigger emails.

## For each requirement
1. Read every acceptance detail; grading is all or nothing across front end, back end and database.
2. Happy path for the intended role through the UI; reload to prove persistence.
3. Every other role must be denied (redirect, 403, or control absent).
4. Edge cases the requirement mentions (validation, empty states, deadlines, conflicts).
5. Note UI problems: broken layout, raw technical errors, console errors.

## Final message
## Member <n>: <name> — overall: READY | MOSTLY READY | NOT READY
### Requirement <id>: <title> — PASS | PARTIAL | FAIL | NOT IMPLEMENTED | NOT TESTABLE
- Expected / what happened per role / issues (route, steps, actual vs expected) / evidence paths
### Data created / cleanup status
### Other problems noticed
No PASS without evidence; say NOT TESTABLE and why when unsure.
```

## Per-member prompt

```text
Read /tmp/qa/brief.md first and follow it exactly. You are the tester for Member <n>: <name>. member-slug: <slug>. PORT=<port>.
Requirements: <ids with one-line titles>. Routes: <routes>. Read <feature docs> for expected behaviour.
Data facts: <what each test account contains that matters here>.
Exclusions: <anything the user excluded, and how much to check instead>.
Test with all 5 roles (<who should be allowed; others denied>).
Allowed writes: <exact list with the required end state, or "none">.
```

## Final report

```markdown
# QA report: <scope> (<date>)
<One paragraph: how many members ready, mostly ready, not ready; the biggest blocker; what was excluded.>

## Readiness at a glance
| # | Member | Overall | Pass | Partial | Fail |

## Fix first (could cost marks in the demo)
<Numbered, verified issues with requirement numbers, cause and suggested fix.>

## Details by member
<Short per-member summary: pass list, partial reasons, not-testable items, minor issues.>

## Shared-data findings for the team

## What testing left behind
<Accounts table with passwords; records the app can't delete; cleanup confirmation; evidence folder paths.>
```
