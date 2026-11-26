---
version: apple-hig-light-v1
name: Apple-Design-System-Light
description: Apple Human Interface Guidelines (Light) design system for the GUC University Schedule Management System (branch `ui/apple-hig-light`). Separates a translucent Liquid Glass functional chrome layer (`TopNav` and floating `DropDown` menus) from an elevated solid grouped content layer (`#F2F2F7` canvas, `#FFFFFF` grouped cards/tables, `#EFEFF4` inset wells), driven by Apple SF Pro optical typography, tabular numerals, System Blue (`#007AFF`) primary actions, and WCAG AA semantic status pills.

colors:
  page-canvas: "#f2f2f7"
  canvas: "#ffffff"
  surface-soft: "#efeff4"
  surface-hover: "#f7f7fa"
  surface-strong: "#e5e5ea"
  surface-dark: "#1c1c1e"
  surface-dark-elevated: "#2c2c2e"
  primary: "#007aff"
  primary-active: "#0062cc"
  on-primary: "#ffffff"
  on-dark: "#ffffff"
  ink: "#1c1c1e"
  body: "#3a3a3c"
  muted: "#636366"
  hairline: "#d1d1d6"
  border-strong: "#8e8e93"
  link: "#0066cc"
  link-active: "#004999"
  info: "#0055b3"
  info-border: "#007aff"
  info-surface: "#e5f1ff"
  info-pill-border: "#b8d9ff"
  success: "#1d7a34"
  success-border: "#28a745"
  success-surface: "#e8f8ec"
  success-pill-border: "#bbe6c5"
  error: "#d70015"
  error-border: "#d70015"
  error-surface: "#ffeceb"
  error-pill-border: "#ffc5c1"
  neutral-pill-text: "#48484a"
  neutral-pill-bg: "#efeff4"
  neutral-pill-border: "#d8d8df"
  signature-coral: "#c93424"
  signature-forest: "#1d5c2e"
  signature-cream: "#f5efe6"
  signature-peach: "#ffd9c2"
  signature-mint: "#d4f0df"
  signature-yellow: "#fae69e"
  signature-mustard: "#e5c158"
  pricing-ink: "#1c1c1e"

typography:
  font-family: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", system-ui, sans-serif'
  display-md:
    fontSize: "32px–34px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.022em"
  title-lg:
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title-md:
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.011em"
  body:
    fontSize: "14px–15px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "-0.008em"
  caption:
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0.006em"

rounded:
  xs: 4px
  sm: 8px
  md: 10px
  lg: 12px
  pill: 9999px
  full: 9999px

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  section: 40px
---

# Apple Design System (Light) — `ui/apple-hig-light`

> A purple Material 3 replacement theme (colours, Plus Jakarta Sans/Inter fonts, spacing rules, workshop mistakes to avoid) is proposed in [DESIGN-TEMPLATE.md](DESIGN-TEMPLATE.md). On branch `template` its colour tokens and fonts are already applied (the values in `globals.css`/`design.ts` there are the purple ones); everywhere else, the tokens below remain the source of truth.

## Design Principles Applied

1. **Two-Layer Architecture (`liquid-glass.md` & `materials.md`)**
   - **Functional Layer (Liquid Glass)**: Translucent blur is applied *only* to floating navigation and transient menus:
     - `TopNav` (`.apple-glass-nav`): `background-color: rgba(255, 255, 255, 0.74)`, `backdrop-filter: blur(24px) saturate(180%)`, subtle bottom border `rgba(60, 60, 67, 0.14)`, and scroll-edge shadow on scroll (`window.scrollY > 4`).
     - `DropDown` floating menu panel (`.apple-glass-popover`): `background-color: rgba(255, 255, 255, 0.88)`, `backdrop-filter: blur(28px) saturate(190%)`, `rounded-lg` (`12px`), subtle specular border `rgba(60, 60, 67, 0.16)`.
     - Accessibility fallbacks: `@media (prefers-reduced-transparency: reduce)` and `@media (prefers-contrast: more)` switch glass surfaces to opaque `#FFFFFF` with stronger borders and disable `backdrop-filter`.
   - **Content Layer (Grouped Surface Ladder, `color.md`)**: Liquid Glass is *never* used on cards, tables, or content containers.
     - Page backdrop (`body` in `layout.tsx`, `main` in `PageShell`): `#F2F2F7` (`--page-canvas`, `systemGroupedBackground`).
     - Elevated grouped cards, tables, and dialogs: `#FFFFFF` (`--canvas`, `secondarySystemGroupedBackground`) with `1px` hairline border `rgba(60, 60, 67, 0.14)` (`#D1D1D6` in `src/constants/design.ts` for PDF utilities) and crisp subtle elevation `--shadow-card`.
     - Inset secondary wells and segmented tracks: `#EFEFF4` (`--surface-soft`, `tertiarySystemGroupedBackground`), `#F7F7FA` input wells and table row hover.

2. **Optical Typography & Tabular Numerals (`typography.md` & `apple-design-fluid` §15)**
   - System SF Pro stack (`-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", system-ui, sans-serif`) without external font downloads.
   - Size-specific optical tracking and leading: tight negative tracking on Large Titles (`32px–34px`, `-0.022em`, `leading-[1.15]`), Section Titles (`22px`, `-0.015em`), and Subsections (`17px`, `-0.011em`); neutral `-0.008em` on body copy; slightly positive `+0.006em` on `12px` captions.
   - `tabular-nums` applied to KPI numerals, student IDs, GPAs, credit hours, semesters, request IDs, timestamps, preference priority badges, and weekly timetable times.

3. **Color System & WCAG AA Accessibility (`color.md`)**
   - **System Blue (`#007AFF`)** (`active #0062CC`, focus ring `0 0 0 3px rgba(0, 122, 255, 0.35)`) is reserved strictly for primary CTAs (`CreateSomethingButton`), the Apple monogram badge (`TopNav`), active selection accents, and keyboard focus rings.
   - **Links & Active Nav Text**: `#0066CC` (`--link`) and `#0062CC` on `#007AFF/10` active nav pills maintain >= 4.5:1 contrast.
   - **Labels**: Ink `#1C1C1E` (`15.25:1–17.01:1`), Body `#3A3A3C` (`10.17:1–11.35:1`), Muted `#636366` (`5.37:1–5.99:1` on `#F2F2F7`/`#FFFFFF`, `5.22:1` on `#EFEFF4`).
   - **Tinted Semantic Pills (`StatusBadge`, `WorkflowStatusBadge`)**: `rounded-full` tinted pills with high-contrast text and leading dots:
     - Success: `#1D7A34` on `#E8F8EC`, border `#BBE6C5` (`4.91:1`)
     - Info: `#0055B3` on `#E5F1FF`, border `#B8D9FF` (`6.22:1`)
     - Error: `#D70015` on `#FFECEB`, border `#FFC5C1` (`4.73:1`)
     - Neutral / Default: `#48484A` on `#EFEFF4`, border `#D8D8DF` (`7.96:1`)
   - **PDF Compatibility**: All `COLORS` values in `src/constants/design.ts` (except `overlay`) remain valid 6-digit `#rrggbb` hex strings so `schedulePdf.ts`, `extraHoursFinancialRecordsPdf.ts`, and `scheduleActivityExport.utils.ts` continue to render cleanly.

4. **Apple Controls & Fluid Tactile Response (`apple-design-fluid`, `buttons.md`, `lists-and-tables.md`)**
   - Instant pointer-down press feedback (`active:scale-[0.985]` in `100ms ease-out`, disabled under `prefers-reduced-motion: reduce)`) across buttons (`CreateSomethingButton`, `SecondaryButton`, `IconButton`), `FilterChip`, and `SelectableTile`.
   - `ChipGroup` + `FilterChip` styled as an authentic Apple **Segmented Control** (`bg-[#767680]/12 p-1 rounded-[10px]`), lifting the selected segment onto `#FFFFFF` with `--shadow-segment` (`0 1px 3px rgba(0,0,0,0.08)`).
   - Minimum `44px` (`min-h-11` / `h-11 w-11`) touch targets preserved across all interactive controls, table actions, and navigation items.

## Applied Components & Representative Workspaces

- **Tokens & Chrome**: `src/app/globals.css`, `src/constants/design.ts`, `src/app/layout.tsx`, `src/components/navigation/topNav.tsx`, `src/components/shared/pageShell.tsx`, `src/components/shared/pageHeader.tsx`, `src/components/shared/sectionHeading.tsx`, `src/components/shared/workflowStatusBadge.tsx`, `src/components/shared/slotTypeBadge.tsx`
- **UI Primitives**: `src/components/ui/createSomethingButton.tsx`, `src/components/ui/secondaryButton.tsx`, `src/components/ui/textField.tsx`, `src/components/ui/dropDown.tsx`, `src/components/ui/statusBadge.tsx`, `src/components/ui/filterChip.tsx`, `src/components/ui/alert.tsx`, `src/components/ui/emptyState.tsx`, `src/components/ui/selectableTile.tsx`, `src/components/ui/iconButton.tsx`
- **Student Directory** (`src/app/coordinator/students/page.tsx`, `src/components/students/studentDirectoryTable.tsx`):
  - Added a 4-card Apple Summary Metric Strip derived strictly from loaded `students` (`Total matching`, `Advising students`, `Normal students`, `Action / requests pending`) with `tabular-nums` and semantic indicator dots.
  - Upgraded the filter panel to an elevated `#FFFFFF` grouped card with soft gray input wells and refined the directory table with Apple `lists-and-tables.md` hierarchy and subtle row hover (`#F7F7FA`).
- **Pending Work / Workflow Dashboard** (`src/components/coordinator/coordinatorWorkflowDashboard.tsx`):
  - Added a 4-metric triage summary row (`Academic term`, `Students in scope`, `Pending items`, `Triage groups`) and an Apple Segmented Control filtering `All` / `Advising students` / `Normal students` client-side.
  - Grouped each Advisor/request cluster into elevated `12px`-rounded white table cards with hairline separators and tabular timestamps/IDs.
- **Academic History & Weekly Schedule Workspace** (`src/components/academic-history/academicHistoryView.tsx`, `src/components/academic-history/staffPreferencesPanel.tsx`, `src/components/student-schedule/scheduleHeader.tsx`, `src/components/student-schedule/weeklySchedule.tsx`, `src/components/student-schedule/scheduleSlotCard.tsx`):
  - Styled the 5-metric Academic Summary grid as an Apple inset grouped panel, switched section tabs (`Current`, `Completed`, `Remaining`) to the Apple Segmented Control, polished mandatory candidate cards with semantic `StatusBadge` reason pills (`Failed` / `Unattended`), refined priority preference rows, and added color-coded `SlotTypeBadge` pills + left-side 3px semantic accents (`#007AFF` Lecture, `#5856D6` Tutorial, `#34C759` Lab) on weekly timetable slot cards.
