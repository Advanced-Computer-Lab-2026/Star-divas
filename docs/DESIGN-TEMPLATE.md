# Design template — Purple (Material 3) theme

Status: **partly applied on branch `template` (23 Nov 2026), not on `main`.** Done: colour token values in `src/app/globals.css` and `COLORS` in `src/constants/design.ts` (§1.2), Inter + Plus Jakarta Sans via `next/font/google` in `src/app/layout.tsx`, and the type scale (§2; headings and `text-display-md`/`text-title-*` use the title font through a base rule in `globals.css`). Hardcoded Apple colours and blue focus rings in 15 components were replaced with tokens. New role tokens (`primary-container`, `secondary(-container)`, `tertiary(-container)`, their `on-` and fixed-dim pairs, `focus-ring`) were added to `globals.css`/`design.ts`. Slot types: Lecture = Primary, Tutorial = Secondary, Lab = Tertiary. `pageHeader` h1 now uses `text-display-md font-semibold`; Plus Jakarta is loaded only at 500/600, so never use `font-bold` on titles because the browser would fake the bold. The login slide panel (`authSlides`) now uses a `surface-hover` background, with class cards in Primary/Secondary/Tertiary containers and the "Up next" card filled `primary`. Profile, Wallet and Notifications summary cards: coral is now `primary` with `on-primary`, cream is now `primary-container` with an `info-pill-border` border. No component uses `signature-*` any more. Not done yet: radii (§4), the Apple glass nav/segmented styling (§7 step 4), and replacing `docs/DESIGN.md`.

Sources: the team's Material 3 colour sheet (purple baseline) and the ACL UI/UX workshop slides (Oct 2026: Atlassian spacing/radius, Material Theme Builder, USWDS cards).

---

## 1. Colour

One source colour (purple `#6750A4`) generates every role. Use a **role**, never a raw hex. Each fill colour has an `on-` colour for the text/icons on top of it; always use them as a pair.

### 1.1 Material roles

| Role | Hex | On-role | Hex |
| --- | --- | --- | --- |
| Primary | `#6750A4` | On Primary | `#FFFFFF` |
| Primary Container | `#EADDFF` | On Primary Container | `#21005D` |
| Secondary | `#625B71` | On Secondary | `#FFFFFF` |
| Secondary Container | `#E8DEF8` | On Secondary Container | `#1D192B` |
| Tertiary | `#7D5260` | On Tertiary | `#FFFFFF` |
| Tertiary Container | `#FFD8E4` | On Tertiary Container | `#31111D` |
| Error | `#B3261E` | On Error | `#FFFFFF` |
| Error Container | `#F9DEDC` | On Error Container | `#410E0B` |
| Primary Fixed / Fixed Dim | `#EADDFF` / `#D0BCFF` | On Primary Fixed / Variant | `#21005D` / `#4F378B` |
| Secondary Fixed / Fixed Dim | `#E8DEF8` / `#CCC2DC` | On Secondary Fixed / Variant | `#1D192B` / `#4A4458` |
| Tertiary Fixed / Fixed Dim | `#FFD8E4` / `#EFB8C8` | On Tertiary Fixed / Variant | `#31111D` / `#633B48` |
| Surface Dim | `#DED8E1` | | |
| Surface / Surface Bright | `#FEF7FF` | On Surface | `#1D1B20` |
| Surface Container Lowest | `#FFFFFF` | On Surface Variant | `#49454F` |
| Surface Container Low | `#F7F2FA` | Outline | `#79747E` |
| Surface Container | `#F3EDF7` | Outline Variant | `#CAC4D0` |
| Surface Container High | `#ECE6F0` | | |
| Surface Container Highest | `#E6E0E9` | | |
| Inverse Surface | `#322F35` | Inverse On Surface | `#F5EFF7` |
| Inverse Primary | `#D0BCFF` | | |
| Scrim / Shadow | `#000000` | | |

### 1.2 Mapping onto our existing tokens

Apply by editing these values in `globals.css` `:root` and `COLORS` in `design.ts`. Keep every value a 6-digit hex (except `overlay`/`focus-ring`) so the PDF exporters keep working.

| Our token | Material role | New value | Used for |
| --- | --- | --- | --- |
| `page-canvas` | Surface | `#FEF7FF` | Page background |
| `canvas` | Surface Container Lowest | `#FFFFFF` | Cards, tables, dialogs |
| `surface-soft` | Surface Container Low | `#F7F2FA` | Inset wells, filter bars |
| `surface-hover` | Surface Container | `#F3EDF7` | Row hover (catalogue table only) |
| `surface-strong` | Surface Container Highest | `#E6E0E9` | Segmented-control track, pressed |
| `surface-dark` | Inverse Surface | `#322F35` | Dark banners, toasts |
| `surface-dark-elevated` | — | `#49454F` | |
| `overlay` | Scrim at 40% | `rgba(0,0,0,0.40)` | Dialog backdrop |
| `ink` | On Surface | `#1D1B20` | Headings, primary text |
| `body` | On Surface Variant | `#49454F` | Body text |
| `muted` | Secondary | `#625B71` | Captions, helper text (≥ 4.5:1 on white and Surface) |
| `hairline` | Outline Variant | `#CAC4D0` | Dividers, card borders |
| `border-strong` | Outline | `#79747E` | Input borders |
| `primary` | Primary | `#6750A4` | The one main button per area, focus, active nav |
| `primary-active` | On Primary Fixed Variant | `#4F378B` | Pressed primary |
| `on-primary` / `on-dark` | On Primary | `#FFFFFF` | |
| `focus-ring` | Primary at 35% | `rgba(103,80,164,0.35)` | Keyboard focus |
| `link` / `link-active` | Primary / `#4F378B` | | Inline links |
| `info` / `info-border` / `info-surface` / `info-pill-border` | On Primary Container / Primary / Primary Container / Primary Fixed Dim | `#21005D` / `#6750A4` / `#EADDFF` / `#D0BCFF` | Info alerts, "in progress" pills |
| `error` / `error-border` / `error-surface` / `error-pill-border` | Error / Error / Error Container / `#F2B8B5` | `#B3261E` / `#B3261E` / `#F9DEDC` / `#F2B8B5` | Errors, rejected |
| `success*` | (Material has no success role) | keep `#1D7A34` / `#28A745` / `#E8F8EC` / `#BBE6C5` | Approved, processed |
| `neutral-pill-*` | Secondary Container / On Secondary Container / Outline Variant | `#E8DEF8` / `#1D192B` / `#CAC4D0` | Default pills |
| Secondary button | Secondary Container + On Secondary Container | | "Cancel", "Back", second actions |
| Tertiary accents | Tertiary Container + On Tertiary Container | | Highlights only (e.g. Lab slot badge, KPI accent) |

Slot-type badges: Lecture = Primary Container, Tutorial = Secondary Container, Lab = Tertiary Container (each with its `on-` text).

### 1.3 Colour rules

- **One primary (filled purple) button per area.** Everything else is secondary (tonal) or text. Destructive actions use Error colours and sit apart from the primary action.
- Never put plain `primary` text on `primary-container` for long text; use the `on-` pair.
- Status meaning never relies on colour alone: pills always carry a label (and a dot).
- Do not hardcode hex in components; use Tailwind tokens (`bg-primary`, `text-ink`) or `@/constants`.

---

## 2. Typography

Two families, loaded with `next/font/google` in `src/app/layout.tsx` (self-hosted at build time, no CDN request):

- **Titles:** Plus Jakarta Sans (`--font-display`) — page titles, section titles, card titles, KPI numbers.
- **Everything else:** Inter (`--font-sans`) — body, forms, tables, buttons, navigation, captions.

Weights allowed: 400 regular, 500 medium, 600 semibold (titles only). No 700+ in the UI.

### Type scale (the only sizes allowed)

| Token | Family | Size / line height | Weight | Use |
| --- | --- | --- | --- | --- |
| `display-md` | Plus Jakarta | 32 / 40px, `-0.02em` | 600 | One page title per page (`PageHeader`) |
| `title-lg` | Plus Jakarta | 22 / 28px, `-0.01em` | 600 | Section headings (`SectionHeading` h2) |
| `title-md` | Plus Jakarta | 16 / 24px | 600 | Card titles, dialog titles, h3 |
| `body-lg` (`text-base`) | Inter | 16 / 24px | 400 | Main reading text, form inputs |
| `body` (`text-sm`) | Inter | 14 / 20px | 400 | Table cells, secondary text |
| `label` | Inter | 14 / 20px | 500 | Buttons, field labels, nav links, tabs |
| `caption` | Inter | 12 / 16px, `+0.01em` | 500 | Pills, timestamps, table headers (uppercase allowed only here) |

Rules:
- Heading levels follow the page structure: one `h1` (display-md) → `h2` (title-lg) → `h3` (title-md). Never skip a level for looks.
- A page subtitle sits **directly under** its title (8px gap) in `body-lg` `muted`; it must never overlap or touch the title (workshop slide 13, mistake 1).
- Numbers (IDs, GPA, hours, times, money) use `tabular-nums`.
- Body text max line length ~70 characters (`max-w-prose`) for paragraphs.

---

## 3. Spacing

Base unit **4px**, built on an 8px rhythm (Atlassian). Only these values:

| Token | px | Tailwind | Use |
| --- | --- | --- | --- |
| `xxs` | 4 | `1` | Icon ↔ its text, pill dot ↔ label |
| `xs` | 8 | `2` | Label ↔ input, title ↔ subtitle, between chips |
| `sm` | 12 | `3` | Inside compact rows, between buttons in a group |
| `md` | 16 | `4` | Between fields in a group, between cards in a grid, card padding on mobile, page gutter on mobile |
| `lg` | 24 | `6` | Card padding on desktop, between field groups in a form |
| `xl` | 32 | `8` | Page gutter on desktop, PageHeader ↔ first section |
| `section` | 40 | `10` | Between page sections |
| `xxl` | 48 | `12` | Top/bottom page padding |

**The proximity rule:** related things closer, unrelated things farther. Inside a group < between groups < between sections (8 → 16 → 24 → 40). If two gaps look the same, the grouping is unclear.

Layout:
- Content max width 1280px, centred (`PageShell`), on every page; no page widens past it, so the app bar always lines up.
- Page gutter 16px under 768px, 32px at 768px and above (`PageShell` `px-4 md:px-8`).
- Touch targets ≥ 44×44px.

---

## 4. Shape and elevation

| Element | Radius |
| --- | --- |
| Inputs, dropdowns, buttons, chips | 8px (`rounded-sm`) |
| Cards, table containers | 12px (`rounded-lg`) |
| Dialogs, sheets | 16px |
| Pills, avatars | full |

One radius per element type; never mix pill-shaped and square buttons in the same app (slide 13, mistake 2). Cards are flat: `canvas` background + 1px `hairline` border; shadows only for popovers/dialogs.

---

## 5. Components (one look everywhere)

- **Buttons** — Primary: filled `primary`, `on-primary` text, 44px tall, 8px radius. Secondary: `secondary-container` fill, `on-secondary-container` text. Text button: no fill, `primary` text. Destructive: Error colours. Order in a row: destructive on the far left, then Cancel, then the primary action on the right.
- **Inputs** — same height (44px), border, radius and label placement on every page; label above the field (8px gap), helper/error text below. Placeholder shows an example (`e.g. 64-12345`), never repeats the label.
- **Search** — every search box uses the shared `SearchField` (`src/components/ui/searchField.tsx`): Material 3 contained search bar. It is 48px tall and fully rounded (`rounded-full`), with a `surface-container-high` (#ECE6F0) tonal fill and no border, a leading search icon, and a trailing clear (✕) button that appears only when there is text. Focus deepens it to `surface-strong` with the purple focus ring. The label stays above for alignment with neighbouring filters and doubles as the placeholder when none is given. Buttons that belong to the search (Search / Clear) go in its `action` slot so they sit on the bar's row, with the hint text below both. Never build a search box from `TextField`.
- **App bar** (every signed-in page, `src/components/navigation/topNav.tsx`): Material 3 small top app bar, 64px tall. Its column is the page's 1280px column plus 12px each side (`max-w-[1344px]`, 4px phone / 20px padding). Because icons sit 12px inside their 48px targets, the visible icons and the avatar line up with the page's 16px/32px gutter. On the left, a 48px menu button (☰) opens the drawer, then the 32px `G` logo with "GUC Advising" and the current page name (logo only on phones). On the right: Home (links to the role's home page, highlighted there), the notifications bell, and the account avatar (32px initials, `accountMenu.tsx`). The avatar opens a 288px account menu (`rounded-2xl`, hairline, `--shadow-popover`, scale-in over 200ms): a `primary-container` header with a 48px avatar, name, email and role chip, then "My profile" (plain `ink` row, no highlight even when current) and, after a hairline, "Sign out" in `error`. Sign out opens `signOutDialog.tsx`, a Material 3 basic dialog (`rounded-[28px]`, `surface-soft`, 24px padding, `error-surface` icon, one centred question "Are you sure you want to sign out?", M3 text-button Cancel (12px padding) + filled `error` Sign out (24px padding), both 40px tall). The dialog itself takes focus on open, so Enter cannot confirm and Cancel shows no ring; Escape/backdrop cancel. There is no standalone Sign out button. The background is `page-canvas`, turning `surface-soft` with a hairline border after scrolling. Page links never appear on the bar.
- **Navigation drawer** (`navigationDrawer.tsx`): `--nav-drawer-width` (300px) on `surface-soft`. Its header row is 64px, the same as the app bar: the `G` logo, "GUC Advising" and the portal name on the left, a 48px close (✕) on the right, then a hairline. It lists every page for the role (except Profile and Notifications, which are on the bar) as 48px full-pill items; the current page uses `secondary-container`. **Desktop (≥1024px):** a standard drawer fixed on the left. While open, TopNav sets `html[data-nav-open]` and the body gets `padding-left: var(--nav-drawer-width)` (300ms ease), so the app bar and page slide right and narrow without hiding anything. The bar's ☰ and brand hide because the drawer shows them. It stays open across page changes, and the open/closed choice is kept in `localStorage` (`guc-nav-drawer-open`). **Below 1024px:** a modal drawer with 16px right corners over the `overlay` scrim. The drawer itself takes focus on open (no ring on the first link), and choosing a page closes it.
- **Notifications bell** (`notificationsMenu.tsx`): a 48px link straight to `/notifications` with an `error` unread-count badge, refreshed on each page change and every 60 seconds. It is highlighted (`secondary-container`) on the notifications page. There is no dropdown, at the user's request.
- **Filters** (`src/components/ui/filterMenu.tsx`): a page's filters never sit loose on the page. They go in a "Filters" pill button in the search bar's `action` slot, which opens a panel (up to 640px, 2-column grid) with "Clear all" and "Done". Use `submitOnDone` when the page's form applies on submit, or `onApply` when the menu sits inside another form; either way the button reads "Apply". The button turns `secondary-container` and shows the number of active filters.

---

## 6. Mistakes to avoid (from the ACL UI/UX workshop)

Check every screen against this list before you finish it.

1. **Start from the user's goal.** Know who the user is, what they're trying to do and what their next step is. The main task has to be visible straight away, not hidden behind a "hero" banner or vague buttons like "Explore more".
2. **Don't wrap everything in cards.** A card is for an independent item people compare, select or open (one student, one request, one offering). Related details on one page belong in sections with headings, spacing and dividers. Don't box every field.
3. **Empty space must explain itself.** An empty state says what's missing and gives the next step ("No requests yet. Create one →"). Never show just "No data" or "Showing 0 of 0".
4. **One app, one visual language.** Headings, buttons, inputs and the nav use the same tokens on every page, with no page-specific colours, radii or title styles.
5. **Use tokens, not random values.** Every colour, size, gap and radius comes from §1–§4.
6. **One clear primary action per area.** Save/Cancel/Delete must not look equally important.
7. **Show the common filters first** (search plus 2–3 frequent filters). Put the rest under "All filters": a drawer on mobile, a panel on desktop. Show the active filters as removable chips with "Clear all" and the result count. Hide complexity, not capability.
8. **Horizontal scroll only when it means something.** A board of stages scrolling left to right is fine. Row actions pushed off-screen in a table is not: keep actions in a visible column.
9. **Modal or page?** Short confirmations ("Cancel this booking?") go in a dialog. Long or multi-section forms get a full page or steps.
10. **Group form fields** under small headings (e.g. "Student", "Request details") and give useful example hints.
11. **Row actions are always visible.** Show a labelled "Edit"/"View" button, not something that only appears on hover (touch and keyboard users can't find those).
12. **Design every state, not just the happy path:** default, loading (disable the button, say "Saving…"), success (say where the result went), error/conflict (say what happened and what to do next).
13. **Pick the right view for time data.** A timeline or grid shows the sequence; a list shows exact details. The weekly schedule should offer the view that fits the task on each screen size.
14. **Adapt the layout, don't just shrink it.** On mobile, summaries move above the form, actions span the full width, and side panels become stacked sections or drawers.
15. **AI suggests, you decide.** Ask for options with trade-offs, pick one and say why, then test real flows. Reject or change at least one AI suggestion and record why.

---

## 7. Applying this template (checklist for later)

1. Swap the colour values in `globals.css` (`:root`, plus the `prefers-contrast` override) and `COLORS` in `design.ts` per §1.2.
2. Add Plus Jakarta Sans + Inter through `next/font/google` in `layout.tsx` and point `--font-display` / `--font-sans` at them. Set the type tokens per §2.
3. Align radii (§4) and button styles (§5) in the `src/components/ui/` primitives.
4. Retire the Apple-specific pieces (glass nav blur, segmented-control grey) or restyle them with Surface Container tokens.
5. Run `bash .cursor/skills/ui-design-audit/scripts/audit.sh`, then fix the §6 mistakes one screen at a time.
6. Replace `docs/DESIGN.md` with this file and record the change in `AGENTS.md`.


## Page header without divider (27 Nov 2026)

At the user's request the shared `PageHeader` no longer draws a hairline divider or bottom padding: kicker, title, subtitle and right-aligned actions, then the page's normal section spacing. This applies to every page. On the student schedule the "Download PDF" button is the header action (beside the title on desktop, under the name on narrow screens). The profile header has no "Back to workspace" button.


## Font and spacing cleanup (27 Nov 2026)

- Plus Jakarta Sans is only for page and section titles: `h1`, `h2`, `.text-display-md`, `.text-title-lg` (with `word-spacing: 0.04em`). `h3`, `h4` and `.text-title-md` now use Inter, so sub-headings, labels and values never mix fonts on a page.
- Letter spacing: display-md `-0.01em` (was `-0.02em`), title-lg `0` (was `-0.01em`). Ad-hoc `tracking-[-…em]` classes were removed from all components; don't add them back.
- Nested sub-sections use `SectionHeading level="h3"` (16px), never a second 22px heading inside a 22px section.
- Summary values (profile academic details, academic history summary) use `text-base font-medium` Inter.


## Academic history and transcript redesign (27 Nov 2026)

Shared visuals live in `src/components/academic-history/academicVisuals.tsx`: `GradeBadge` (A green, B purple, C neutral, D tertiary, F red), `SeasonTag`, `GpaScale` (GUC scale 0.7 best to 5.0, probation line at 3.70), `SemesterProgress` (10 segments), `GradeDistribution` (stacked bar + legend) and `Stat`.
- Academic history: a summary card (gradient GPA panel with the scale, then completed hours, semester x of 10, major and advisor with initials), segmented tabs that stay on one line on phones, the shared course tables with grade badges, and a "N credit hours this term" pill on Current.
- Transcript: a summary card (courses, hours earned from passing grades, years, grade distribution) and one table grouped into academic-year sections with per-year course and earned-hour counts; on phones the Season column folds under the course name.


## Grouped navigation drawer (27 Nov 2026)

`NavigationLink` has an optional `group`. The drawer (`navigationDrawer.tsx`) shows ungrouped links at the top level and each group as one collapsible row with a chevron (`aria-expanded`), opening automatically when it contains the current page and showing a dot when it is collapsed over the current page. Groups per role are defined in `src/utils/navigation.utils.ts`: coordinator Requests / Planning / Records; advisor Requests; advising student Academics / Requests / Payments; administrator Courses / Records; normal students stay flat. Keep group members contiguous in the list.


## Back link (27 Nov 2026)

`PageHeader` takes `back={{ href, label? }}` and renders a small "← Back" link (`src/components/shared/backLink.tsx`) above the kicker. It returns to the previous in-app page (`useTrackNavigation` in `TopNav` counts page changes in `sessionStorage`) and otherwise follows `href`. Use it instead of "Back to student(s)" buttons; it is on staff schedule (advising and admin), academic history, transcript, advising rules, both student details pages and graduation plans opened with `?studentId`.


Note: `space-y-*` in Tailwind v4 sets the gap as `margin-bottom` on earlier children. To shrink the gap under a `PageHeader` inside such a wrapper use a positive margin (`className="mb-6"`), never a negative one, or the next element overlaps the title.
