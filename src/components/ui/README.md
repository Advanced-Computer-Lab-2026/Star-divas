# UI primitives

- **Belongs here:** Reusable low-level presentation controls.
- **Keep out:** Application workflows, database access, or feature-specific policy.
- **Layer interactions:** Composed by shared components and pages; accepts props and callbacks.

Every UI builds from these instead of hand-rolling equivalents. They implement `docs/DESIGN.md`; the full rule list is in `.cursor/skills/ui-design-audit/reference.md`.

| File | Use for |
| --- | --- |
| `createSomethingButton.tsx` | The single primary CTA per viewport (48px, `rounded-lg`). `showIcon={false}` for non-create actions |
| `secondaryButton.tsx` | Every other action. `size="md"` 48px or `sm` 44px, `tone="danger"`; `secondaryButtonClasses()` styles a `Link` |
| `iconButton.tsx` | Icon-only actions with a required `label`. Exports `CloseIcon`, `ArrowIcon`, `MenuIcon` |
| `textField.tsx` | Text inputs (44px, label, helper text, error) |
| `dropDown.tsx` | Selects. Never use a native `<select>`. `<option>` children must be single strings (use template literals) |
| `filterChip.tsx` | `FilterChip` and `ChipGroup` for status filters, presets, and tabs |
| `statusBadge.tsx` | Small neutral or semantic labels; signature colors stay on full cards |
| `alert.tsx` | Error, success, info (demo-data notices), and neutral (loading) messages |
| `emptyState.tsx` | Empty lists and panels |
| `passwordToggle.tsx` | Show/hide control for a password `TextField`'s `trailing` slot (44px) |
| `disclosureButton.tsx` | Text-only toggle in an expandable card's heading; stretches over the header row |
| `selectableTile.tsx` | Multi-line toggle card (`aria-pressed`), for example picking a slot |

```tsx
<ChipGroup framed={false} role="group" aria-label="Publication status">
  <FilterChip selected={status === "all"} aria-pressed={status === "all"} onClick={() => setStatus("all")}>
    All statuses
  </FilterChip>
</ChipGroup>
<Alert tone="error">{error}</Alert>
<SecondaryButton size="sm" tone="danger" onClick={remove}>Remove</SecondaryButton>
```
