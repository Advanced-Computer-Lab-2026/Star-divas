# Shared application components

- **Belongs here:** Reusable application-level presentation and composition.
- **Keep out:** Direct database access or business-rule enforcement.
- **Layer interactions:** Composes ui primitives; used by pages/layouts; requests data through the API.

| File | Use for |
| --- | --- |
| `pageShell.tsx` | Page wrapper: `px-4 md:px-6`, 40px section padding, 1280px column |
| `pageHeader.tsx` | Page title block (`kicker`, `title`, `description`, `meta`, `actions`). Workspace sub-navigation and demo-user lines go in `meta` |
| `sectionHeading.tsx` | Section h2 with optional `count`, `description`, and `actions` |
| `signInRequired.tsx` | The signed-out gate for student pages |
| `slotTypeBadge.tsx` | Neutral lecture / tutorial / lab label, the same on every screen |
| `workflowStatusBadge.tsx` | One label and tone map for workflow statuses |

```tsx
<PageShell>
  <PageHeader kicker="Administrator" title="Course offerings & slots" actions={<CreateSomethingButton label="Create course offering" />} />
  <section className="space-y-4 py-section" aria-labelledby="list-heading">
    <SectionHeading id="list-heading" title="Term course offerings" count={offerings.length} />
  </section>
</PageShell>
```
