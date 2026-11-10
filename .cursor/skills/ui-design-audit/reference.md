# UI rules and shared primitives

9 November application refinement: `docs/DESIGN.md` > Application refinement supersedes the older extraction exceptions below. All icon targets are at least 44px; token-based subtle hover/pressed/focus feedback is allowed on interactive controls; dropdown overlays may use the shared popover shadow while information cards stay flat. Motion uses 150/200/300ms tokens with global reduced-motion support. Auth carousel includes Pause/Resume. Preserve these accessibility improvements when auditing older examples.

Section names in brackets refer to `docs/DESIGN.md`.

## Tokens

- Colors come from Tailwind tokens in `src/app/globals.css` (`bg-canvas`, `text-ink`, `border-hairline`, …) or `COLORS` in `src/constants/design.ts`. No hex values, arbitrary color values, or opacity tints such as `text-muted/60`. [Colors]
- Text roles: `text-ink` for headings and strong values, `text-body` for running text, `text-muted` for captions and secondary info. `text-border-strong` is reserved for placeholders and disabled text.
- Semantic colors carry meaning only: `error`, `error-border`, and `error-surface`; `success` and `success-border`; `info` and `info-border`. [Colors > Semantic]
- Modal backdrops use the semantic `overlay` token, derived from `surface-dark`; do not add opacity modifiers to color utilities.
- Signature colors (`signature-*`) are for full signature cards only, never for badges, chips, dots, counters, text accents, or notices. [Colors > Signature Card Surfaces] Full information cards are allowed and user-confirmed on Profile, Notifications, and Wallet: `rounded-md border border-signature-coral bg-signature-coral p-6 text-on-primary` (coral) and `border-signature-cream bg-signature-cream p-6 text-ink` (cream).
- `surface-dark`, `on-dark`, and `signature-forest` are for marketing-style hero cards only; app pages, including the auth screens, don't use dark hero panels.

## Typography [Typography]

| Role | Class |
| --- | --- |
| Page title (h1) | `text-display-md font-normal text-ink` (via `PageHeader`) |
| Section title (h2) | `text-title-lg font-normal text-ink` (via `SectionHeading`) |
| Card or panel title (h2/h3 inside a card) | `text-title-md font-normal text-ink` or `text-base font-medium text-ink` |
| Sub-heading (h3/h4) | `text-base font-medium text-ink` |
| Body | `text-sm text-body` |
| Label / caption | `text-caption text-muted` or `text-sm text-muted` |

- 14px floor: no `text-xs` or arbitrary sizes below 14px.
- Only token sizes: `text-sm`, `text-base`, `text-caption`, `text-title-md`, `text-title-lg`, `text-display-md`. Tailwind defaults like `text-lg`, `text-xl`, and `text-4xl` are drift.
- One typeface family (Haas with system fallbacks). No `font-serif` or `italic` display text.
- Weights 400 to 500 only. No `font-semibold` or `font-bold`.
- No `uppercase` or letter-spacing utilities on labels.
- `TYPOGRAPHY` in `src/constants/design.ts` mirrors these classes.

## Layout [Layout]

- Pages render inside `PageShell`, which provides `px-4 md:px-6`, `py-section` (40px), and a `max-w-[1280px]` centred column. Use `md:px-6`, never `sm:px-6`.
- Exception: `/login` and `/forgot-password` use the split `AuthCard` frame. The `AuthSlides` panel on the right (`lg` and up) has:
  - a full cream surface;
  - a white week card filled with DESIGN.md demo-grid meeting cards (full peach, mint, yellow and mustard, uneven heights);
  - the next class highlighted as a full coral meeting card inside the grid;
  - Haas `text-display-md` phrases;
  - 44px dot controls, with no autoplay under `prefers-reduced-motion`.

  There's no Pause control. The dot buttons are a carousel control with no shared primitive.
- Demo-grid meeting cards (DESIGN.md `demo-grid-card`) count as full cards: `border-signature-X bg-signature-X` with X = peach, mint, yellow or mustard.
- `TopNav` collapses into the menu sheet below 1280px (`xl`), not 768px as DESIGN.md's marketing nav does, because the role link sets plus My profile and Notifications don't fit a tablet row. At the user's request (10 Nov 2026), Advisors, Advising Students and Coordinators show links at the top on desktop: Advisors use the original inline bar; Advising Students and Coordinators use a wrapping link row below the brand/actions so every expanded link remains visible. This supersedes the Coordinator's former all-width menu. Mobile/tablet menu behavior is unchanged. Links come from the signed-in role (`src/utils/navigation.utils.ts`) and remain stable on `/advising/students/[id]/*`; student-specific links belong on the student's pages.
- Timetable days run Saturday to Thursday. Saturday is a valid slot day (team decision, 9 Oct 2026); don't flag Saturday slots.
- Every page starts with `PageHeader`, which takes `kicker`, `title`, `description`, `meta`, and `actions`.
- Major sections sit 40px apart: either `space-y-section py-section` on a wrapper, or `py-section` per section. Don't mix the two in one page.
- Within a section, use `space-y-4` between the heading and the content.
- Spacing scale: 4, 8, 12, 16, 24, 32, 40, 48 (`1 2 3 4 6 8 10 12`). Flag `0.5`, `1.5`, `2.5`, `3.5`, `5`, `7`, `9`, and `11`. Legacy named spacing such as `p-md` or `mt-lg` is drift.
- Field grids use `gap-4`. Button groups use `gap-2`.

## Shapes and elevation [Shapes] [Elevation & Depth]

- Cards, panels, tables, alerts, and empty states use `rounded-md`. `rounded-lg` (12px) is for buttons only. `rounded-sm` is for inputs, chips, and badges. `rounded-full` is for icon buttons, dots, and the priority badge.
- Cards are flat: a hairline border and no shadows.
- Card padding is `p-6` for primary cards and forms, and `p-4` for list items and filter bars.
- Selected or active card: `border-border-strong bg-surface-soft`, plus `aria-pressed` or `aria-selected`.

## Interaction [Do's and Don'ts] [Responsive Behavior]

- Avoid hover utility classes and `onMouseEnter` highlighting. The administrator course-catalogue table has one scoped exception: its clickable rows use token-based hover feedback and a subtle transition in `globals.css`; all other surfaces use default, `active:`, and `focus-visible:` states.
- Touch targets are at least 44px: buttons are 48px, inputs and small buttons 44px. The one documented exception is the 40px `IconButton` circle (`button-icon-circular`). Its 32px `size="sm"` variant is only for remove controls nested inside a 44px chip.
- One primary CTA (`CreateSomethingButton`) per viewport. Filters, pagination, Cancel, Add-to-list, and Retry use `SecondaryButton`.
- Collapsed or animated-away regions get `inert` so they leave the tab order.
- Links use `text-link active:text-link-active`, with no underline by default.
- Modal forms use native `<dialog>` for focus containment and Escape handling, with a tokenized backdrop and a clear Cancel action.

## Shared primitives

Hand-rolled equivalents of these are findings.

| Need | Use | Notes |
| --- | --- | --- |
| Primary action | `ui/createSomethingButton` | 48px, `rounded-lg`, one per viewport, `showIcon={false}` for non-create actions |
| Secondary action | `ui/secondaryButton` | `size="md"` (48px) or `sm` (44px); `tone="danger"` for destructive actions; `secondaryButtonClasses()` styles a `Link` |
| Icon-only action | `ui/iconButton` | Required `label`; `CloseIcon`, `ArrowIcon`, `MenuIcon` |
| Text input | `ui/textField` | 44px, `rounded-sm`, label, helper text, and error |
| Select | `ui/dropDown` | Never a native `<select>`. `<option>` children must be single strings: use template literals, not `{a} {b}` |
| Filter pills / tabs | `ui/filterChip` + `ChipGroup` | `framed={false}` when the group already sits on a soft surface; `role="tab"` for tabs |
| Status label | `ui/statusBadge` | `neutral`, `default`, `success`, `error`, `info`; optional `dot`; `size="md"` (44px) only beside 44px controls |
| Expandable card header | `ui/disclosureButton` | Text-only toggle inside the card heading (`aria-expanded`, `aria-controls`); hit area stretches over the `relative` header row |
| Selectable card | `ui/selectableTile` | Multi-line toggle card (`aria-pressed`), `p-4`, selected = `border-border-strong bg-surface-soft`; content must be `span`s |
| File upload | Hidden `<input type="file" className="sr-only">` triggered by a `SecondaryButton` | The one allowed raw input (see `admin/courseCsvImport.tsx`) |
| Password show/hide | `ui/passwordToggle` | Goes in `TextField`'s `trailing` slot; 44px |
| Slot type label | `shared/slotTypeBadge` | Neutral `StatusBadge`; the same everywhere (Offerings, Templates, Schedule) |
| Workflow status | `shared/workflowStatusBadge` | One label and tone map for workflow statuses |
| Dates and enum labels | `@/utils/format.utils` | `formatCairoDateTime` ("6 Oct 2026, 12:15"), `formatCairoDate`, `humanizeLabel` (sentence case), `formatSeason` |
| Notice / error / success / loading | `ui/alert` | `tone="error"` (role alert), `success`, `info` (demo-data notices), `neutral` (loading) |
| Empty list | `ui/emptyState` | Optional `title`, `action`, `align` |
| Page wrapper | `shared/pageShell` | |
| Page title block | `shared/pageHeader` | Workspace sub-navigation and "demo user" lines go in `meta` |
| Section title | `shared/sectionHeading` | `count` replaces counter chips |
| Signed-out gate | `shared/signInRequired` | |
| Class joining | `@/utils/classNames` `cx()` | |

Don't override a primitive's display with `className="hidden …"`; wrap it in an element that has the responsive display classes.

## Standard patterns

- **Filter bar:** `rounded-md border border-hairline bg-surface-soft p-4`, containing `DropDown`, `TextField`, and `ChipGroup framed={false}`. Stay stacked until there is room (`lg:flex-row`), and keep counts `whitespace-nowrap`.
- **Table:** an `overflow-x-auto rounded-md border border-hairline` wrapper; `thead` is `bg-surface-soft text-muted`; cells are `px-4 py-3`; header cells are `font-medium`; the first column is `font-medium text-ink`; rows are `divide-y divide-hairline`.
- **Detail list:** `dt` is `text-caption text-muted`, `dd` is `mt-1 text-sm font-medium text-ink`.
- **Pagination:** `border-t border-hairline pt-4`, with `SecondaryButton` Previous and Next around a `text-sm text-muted` page label.
- **Demo-data notice:** an `Alert tone="info"` directly under the header, with the same wording pattern in every UI.
