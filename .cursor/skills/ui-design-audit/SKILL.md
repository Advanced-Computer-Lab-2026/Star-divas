---
name: ui-design-audit
description: Audits this repo's frontends for UI inconsistencies, both between UIs (Admin Course Offerings, Academic History, Transcript, Preferences, Advising, Advisors/Coordinator) and against docs/DESIGN.md. Runs a token-drift scan, checks shared-primitive usage, heading/spacing/radius rules, and reports findings per UI. Use when the user asks to audit, check, or review UI or design consistency, design drift, DESIGN.md compliance, or styling debt.
---

# UI design audit

Report-only by default. Do not edit code unless the user asks for fixes.

`docs/DESIGN.md` is the source of truth. The rules in [reference.md](reference.md) are this repo's reading of it plus the shared primitives that implement it. If DESIGN.md and reference.md disagree, DESIGN.md wins; say so in the report.

## Subagents

Prefer faster, cheaper subagents for audit work: the scan and file reading are mechanical, and a small model covers them well. Run the audit with **Haiku 5.5** subagents (`model: claude-haiku-5-5-thinking-high`, `subagent_type: explore`, read-only), one per route family, in parallel. Give each one this skill's rules (reference.md), the saved scan output, its exact scope, and the report format in step 6. Keep the cross-UI comparison, the severity calls, and the final report in the parent agent, and spot-check the subagents' High findings against the code before reporting them.

## Workflow

```
Audit progress:
- [ ] 1. Scope the UIs
- [ ] 2. Run the drift scan
- [ ] 3. Review each UI against the rules
- [ ] 4. Compare UIs with each other
- [ ] 5. (Optional) Look at it in the browser
- [ ] 6. Write the report
```

### 1. Scope the UIs

List routes with `rg --files src/app -g 'page.tsx'`. Treat each route family as a separate UI. `src/app/page.tsx` only redirects each role to its home, so leave it out of scope.

### 2. Run the drift scan

From the repository root:

```bash
bash .cursor/skills/ui-design-audit/scripts/audit.sh
```

Pass paths to narrow the scan, for example `bash .cursor/skills/ui-design-audit/scripts/audit.sh src/components/advisors`. Every hit is a lead, not a verdict: open the file and confirm before reporting. Comment lines are already filtered out.

### 3. Review each UI against the rules

Grep can't catch everything. For each UI, read the page and its components and check them against [reference.md](reference.md):

- Is it built from the shared primitives, or does it hand-roll an equivalent?
- Heading hierarchy, section rhythm, gutters, and the 1280px container
- Card radius and padding, and the selected state
- One primary CTA per viewport
- Semantic colors only for meaning; signature colors only on full cards
- Touch targets of at least 44px, with no hover-only affordances
- Loading, empty, error, and demo states use `Alert` and `EmptyState`

### 4. Compare UIs with each other

Build a short matrix of the same element across UIs (page header, filter bar, tabs or chips, tables, empty state, alerts, buttons). Anything that differs without a reason is an inconsistency, even if each version is individually allowed by DESIGN.md.

### 5. (Optional) Look at it in the browser

If a dev server can run, check each UI at about 1280px, about 900px, and 390px. Every page requires a session (`src/proxy.ts`), so sign in through `/login` with test accounts the user provides for each role; don't forge session cookies. The database is shared: view pages and open dialogs, but don't save, create, or delete anything. Check for layout wrap at mid widths (tables crushing their cells), the mobile menu, dialogs closing on Escape, and collapsed panels that stay focusable.

### 6. Write the report

Use this structure:

```markdown
# UI design audit: <date>

## Summary
<One paragraph: overall state, the count by severity, the single biggest theme.>

## Findings by UI
### <UI name> (`<route>`)
| Severity | Issue | Where | DESIGN.md rule | Suggested fix |
| --- | --- | --- | --- | --- |
| High | ... | `path/file.tsx:42` | Components > Buttons | Use `SecondaryButton` |

## Cross-UI inconsistencies
| Element | UI A | UI B | Recommended standard |

## Scan output
<Total from audit.sh and anything dismissed as a false positive, with the reason.>
```

Severity:

- **High:** it breaks a DESIGN.md rule users will notice. Examples: wrong colors or hover-only states, text under 14px, touch targets under 44px, missing focus states, or two primary CTAs in one viewport.
- **Medium:** the same element looks different across UIs, or a hand-rolled duplicate of a shared primitive.
- **Low:** off-scale spacing, radius drift, or copy and casing inconsistencies.

## Additional resources

- Rules, tokens, and primitives: [reference.md](reference.md)
- Scan script: [scripts/audit.sh](scripts/audit.sh)
