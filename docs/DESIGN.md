---
version: alpha
name: Editorial-design-analysis
description: A sober, editorial workflow-software interface anchored on white canvas and dark-ink type, where brand voltage comes from full-bleed signature cards in coral, dark green, peach, and dark navy that punctuate long-scroll explainer pages. Primary actions use a near-black pill CTA; secondary actions sit in a white outlined button. Type runs Haas Grotesk in modest weights — never bold for its own sake.

colors:
  primary: "#181d26"
  primary-active: "#0d1218"
  ink: "#181d26"
  body: "#333840"
  muted: "#41454d"
  hairline: "#dddddd"
  border-strong: "#9297a0"
  canvas: "#ffffff"
  surface-soft: "#f8fafc"
  surface-strong: "#e0e2e6"
  surface-dark: "#181d26"
  surface-dark-elevated: "#1d1f25"
  signature-coral: "#aa2d00"
  signature-forest: "#0a2e0e"
  signature-cream: "#f5e9d4"
  signature-peach: "#fcab79"
  signature-mint: "#a8d8c4"
  signature-yellow: "#f4d35e"
  signature-mustard: "#d9a441"
  on-primary: "#ffffff"
  on-dark: "#ffffff"
  link: "#1b61c9"
  link-active: "#1a3866"
  info: "#254fad"
  info-border: "#458fff"
  success: "#006400"
  success-border: "#39bf45"
  pricing-ink: "#1d1f25"

typography:
  display-xl:
    fontFamily: "Haas Groot Disp, Haas, sans-serif"
    fontSize: 48px
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: 0
  display-lg:
    fontFamily: "Haas Groot Disp, Haas, sans-serif"
    fontSize: 40px
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: 0
  display-md:
    fontFamily: "Haas Groot Disp, Haas, sans-serif"
    fontSize: 32px
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: 0
  title-lg:
    fontFamily: "Haas, sans-serif"
    fontSize: 24px
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: 0.12px
  title-md:
    fontFamily: "Haas Groot Disp, Haas, sans-serif"
    fontSize: 20px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  title-sm:
    fontFamily: "Haas, sans-serif"
    fontSize: 18px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0
  label-md:
    fontFamily: "Haas, sans-serif"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0
  button:
    fontFamily: "Haas, sans-serif"
    fontSize: 16px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0
  body-md:
    fontFamily: "Haas, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: 0
  caption:
    fontFamily: "Haas, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: 0.16px
  legal:
    fontFamily: "Haas, sans-serif"
    fontSize: 13.12px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0
  pricing-display:
    fontFamily: "Inter Display, system-ui, sans-serif"
    fontSize: 44.8px
    fontWeight: 475
    lineHeight: 1.1
    letterSpacing: 0
  pricing-section:
    fontFamily: "Inter Display, system-ui, sans-serif"
    fontSize: 28px
    fontWeight: 475
    lineHeight: 1.2
    letterSpacing: 0
  pricing-card-title:
    fontFamily: "Inter Display, system-ui, sans-serif"
    fontSize: 20px
    fontWeight: 475
    lineHeight: 1.3
    letterSpacing: 0

rounded:
  xs: 2px
  sm: 6px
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

components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.button}"
    rounded: "{rounded.lg}"
    padding: 16px 24px
  button-primary-active:
    backgroundColor: "{colors.primary-active}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.lg}"
  button-secondary:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.lg}"
    padding: 16px 24px
  button-secondary-on-dark:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.lg}"
    padding: 16px 24px
  button-legal:
    backgroundColor: "{colors.link}"
    textColor: "{colors.on-primary}"
    typography: "{typography.legal}"
    rounded: "{rounded.xs}"
    padding: 12px 10px
  button-icon-circular:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    size: 40px
  button-pricing-pill:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.pricing-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.pill}"
    padding: 12px 24px
  text-link:
    backgroundColor: transparent
    textColor: "{colors.link}"
    typography: "{typography.body-md}"
  top-nav:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    height: 64px
  hero-band:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.display-lg}"
    padding: 40px
  signature-coral-card:
    backgroundColor: "{colors.signature-coral}"
    textColor: "{colors.on-primary}"
    typography: "{typography.display-md}"
    rounded: "{rounded.lg}"
    padding: 24px
  signature-forest-card:
    backgroundColor: "{colors.signature-forest}"
    textColor: "{colors.on-primary}"
    typography: "{typography.display-md}"
    rounded: "{rounded.lg}"
    padding: 24px
  hero-card-dark:
    backgroundColor: "{colors.surface-dark}"
    textColor: "{colors.on-dark}"
    typography: "{typography.display-md}"
    rounded: "{rounded.lg}"
    padding: 24px
  feature-card-tabbed:
    backgroundColor: "{colors.surface-soft}"
    textColor: "{colors.ink}"
    typography: "{typography.title-lg}"
    rounded: "{rounded.lg}"
    padding: 32px
  cream-callout-card:
    backgroundColor: "{colors.signature-cream}"
    textColor: "{colors.ink}"
    typography: "{typography.title-lg}"
    rounded: "{rounded.md}"
    padding: 16px 20px
  demo-grid-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 10px 12px
  logo-strip:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.muted}"
    typography: "{typography.body-md}"
    padding: 32px
  article-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.md}"
    padding: 16px
  topic-filter-rail:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.body}"
    typography: "{typography.body-md}"
    width: 240px
  text-input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px 16px
    height: 44px
  text-input-focus:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
  pricing-tier-card:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.pricing-ink}"
    typography: "{typography.pricing-card-title}"
    rounded: "{rounded.md}"
    padding: 32px
  pricing-tier-card-featured:
    backgroundColor: "{colors.surface-soft}"
    textColor: "{colors.pricing-ink}"
    typography: "{typography.pricing-card-title}"
    rounded: "{rounded.md}"
    padding: 32px
  pricing-comparison-row:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.body}"
    typography: "{typography.body-md}"
    padding: 12px
  cta-band-light:
    backgroundColor: "{colors.surface-strong}"
    textColor: "{colors.ink}"
    typography: "{typography.display-md}"
    rounded: "{rounded.lg}"
    padding: 24px
  footer:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.body}"
    typography: "{typography.body-md}"
    padding: 20px 0 12px
---

## Overview

These marketing surfaces are quietly editorial. The base atmosphere is white canvas, dark ink type, generous whitespace, and a near-black pill CTA — nothing is fighting for attention until a section needs to. The brand voltage doesn't come from gradient washes or accent walls; it comes from **full-bleed signature cards** in `{colors.signature-coral}`, `{colors.signature-forest}`, and `{colors.surface-dark}` that punctuate long-scroll explainer pages every two or three screens. Between those signature bands, the page reads like a print magazine: a headline, supporting copy, a small image cluster, then breathing room.

Type voice is Haas Grotesk at modest weights (400 for display, 500 for sub-titles and buttons). Display headlines never go bolder than 500 — emphasis comes from size and color contrast, not from weight. Body copy stays at 14px / 400 throughout. The pricing surface runs its own dialect: **Inter Display** at unusual mid-weights (475 / 575) and **pill-shaped buttons** (`{rounded.pill}`) that don't appear on any other page — a deliberate sub-system signaling "this page is about commercial precision."

**Key Characteristics:**
- Primary CTA is `{colors.primary}` (near-black ink) with white text and a `{rounded.lg}` (12px) corner — it reads as confident and final, never decorative.
- Secondary CTA is a `{colors.canvas}` button with `{colors.ink}` text and a hairline outline. The two together form the signature button pair.
- Hero is white canvas. There is no atmospheric gradient, no mesh, no background flourish. The brand strength comes from the type and the buttons sitting in clean whitespace.
- Brand voltage lives in **signature surface cards**: `{colors.signature-coral}`, `{colors.signature-forest}`, and `{colors.surface-dark}` carry full-bleed product callouts every few screens.
- Demo-card grids carry product UI fragments on `{colors.signature-peach}`, `{colors.signature-mint}`, `{colors.signature-cream}` and other warm pastel surfaces.
- Section rhythm: white canvas → coral signature card → white body → cream callout band → dark navy CTA → light gray CTA banner → footer. The canvas resets between every signature surface.
- Border radius is hierarchical: `{rounded.lg}` (12px) for primary CTAs and large signature cards, `{rounded.md}` (10px) for content cards and demo grids, `{rounded.sm}` (6px) for inputs, `{rounded.full}` for icon buttons. Pricing buttons jump to `{rounded.pill}` to mark themselves as a separate dialect.
- Vertical rhythm is `{spacing.section}` (40px) of padding on the top and bottom of every major band.

## Colors

### Brand & Accent
- **Primary** (`{colors.primary}` — #181d26): The dominant brand color. Used for the primary CTA background, h1/h2 display type, and the `{component.surface-dark}` band. Not "blue, then black" — black IS the primary throughout the marketing system.
- **Primary Active** (`{colors.primary-active}` — #0d1218): The press state on primary buttons.

### Surface
- **Canvas** (`{colors.canvas}` — #ffffff): The default page surface; the floor of every editorial body.
- **Surface Soft** (`{colors.surface-soft}` — #f8fafc): Tabbed feature cards and the featured pricing tier.
- **Surface Strong** (`{colors.surface-strong}` — #e0e2e6): The light gray "Start building" CTA banner near the footer.
- **Surface Dark** (`{colors.surface-dark}` — #181d26): The dark navy CTA cards used mid-page (for example "The path to 10× every person in your organization").
- **Surface Dark Elevated** (`{colors.surface-dark-elevated}` — #1d1f25): The articles-page hero base behind the rainbow-stripe overlay.
- **Hairline** (`{colors.hairline}` — #dddddd): The 1px border tone for input outlines, table dividers, secondary-button outlines.

### Text
- **Ink** (`{colors.ink}` — #181d26): The strongest text — h1/h2 display type and primary button text-on-light. Same hex as `{colors.primary}` because they are the same role expressed at type and button layers.
- **Body** (`{colors.body}` — #333840): The default running-text color.
- **Muted** (`{colors.muted}` — #41454d): Footer links, breadcrumbs, captions.
- **Border Strong** (`{colors.border-strong}` — #9297a0): The 1px outline color on disabled secondary buttons.
- **On Primary / On Dark** (`{colors.on-primary}` — #ffffff): The text color on primary buttons and dark surfaces.

### Signature Card Surfaces
These are the colors that carry the brand voltage. They appear as full-bleed, full-card surfaces — never as accents on a small element.
- **Coral** (`{colors.signature-coral}` — #aa2d00): The largest signature card on the homepage ("Production apps in prototype speed"). Full-bleed dark coral with white type.
- **Forest** (`{colors.signature-forest}` — #0a2e0e): A deep-green signature card used in the homepage demo-grid cluster.
- **Cream** (`{colors.signature-cream}` — #f5e9d4): The cream callout band ("The path to 10× every person in your organization") — a soft beige surface holding dark type and product UI fragments.
- **Peach** (`{colors.signature-peach}` — #fcab79), **Mint** (`{colors.signature-mint}` — #a8d8c4), **Yellow** (`{colors.signature-yellow}` — #f4d35e), **Mustard** (`{colors.signature-mustard}` — #d9a441): Demo-card surfaces that carry small product UI fragments inside the multi-card grid sections.

### Semantic
- **Link** (`{colors.link}` — #1b61c9): Inline body links and anchor text. Darker on press to `{colors.link-active}` (#1a3866). Despite the `--theme_button-background-primary` CSS-variable name, this color is **not** the primary button color — it is the link color.
- **Info** (`{colors.info}` — #254fad) and **Info Border** (`{colors.info-border}` — #458fff): Inline info badges and focused-input outline.
- **Success** (`{colors.success}` — #006400) and **Success Border** (`{colors.success-border}` — #39bf45): Confirmation states.

## Typography

### Font Family
The system runs **Haas / Haas Groot Disp** (the licensed display + text type). Haas Groot Disp covers display sizes (h1 / h2); Haas Grotesk covers everything 24px and below. The fallback stack walks `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif`.

The pricing surface runs a separate **Inter Display** stack at mid-weights (475 / 575) — a deliberate sub-system signaling commercial precision.

### Hierarchy

| Token | Size | Weight | Line Height | Letter Spacing | Use |
|---|---|---|---|---|---|
| `{typography.display-xl}` | 48px | 500 | 1.1 | 0 | Articles page h2 — second-tier editorial headline |
| `{typography.display-lg}` | 40px | 400 | 1.2 | 0 | Homepage h1 hero |
| `{typography.display-md}` | 32px | 400 | 1.2 | 0 | Platform-page h2 — feature-section headlines |
| `{typography.title-lg}` | 24px | 400 | 1.35 | 0.12px | Section titles |
| `{typography.title-md}` | 20px | 400 | 1.5 | 0 | Sub-section titles in tabbed feature cards |
| `{typography.title-sm}` | 18px | 500 | 1.4 | 0 | Article-card titles |
| `{typography.label-md}` | 16px | 500 | 1.4 | 0 | Demo-card titles, list labels |
| `{typography.button}` | 16px | 500 | 1.4 | 0 | Standard CTA button labels |
| `{typography.body-md}` | 14px | 400 | 1.25 | 0 | Body copy, footer links, top-nav items |
| `{typography.caption}` | 14px | 500 | 1.35 | 0.16px | Light captions and meta text |
| `{typography.legal}` | 13.12px | 600 | 1.2 | 0 | Cookie/legal CTA buttons |
| `{typography.pricing-display}` | 44.8px | 475 | 1.1 | 0 | Pricing-page h1 |
| `{typography.pricing-section}` | 28px | 475 | 1.2 | 0 | Pricing-page section heads |
| `{typography.pricing-card-title}` | 20px | 475 | 1.3 | 0 | Pricing tier card plan name |

### Principles
The Haas system prefers weight 400 for display sizes — a 40px h1 is **not** bold. Visual emphasis is delegated to size, color contrast, and the signature surface cards. Where the system does want weight, it pivots to 500 (sub-titles, buttons, article titles), never 600 or 700 in the editorial body. The only true bold (600) lives in `{typography.legal}` — a sign that boldness is reserved for terms-of-service surfaces, not marketing.

The pricing-page sub-system uses Inter Display at `font-weight: 475` — a custom mid-weight between regular (400) and medium (500), shipped as a variable font.

### Note on Font Substitutes
If Haas Groot Disp and Haas Grotesk are unavailable, **Inter Display** (variable) is the closest open-source substitute for both — adjust line-height down by ~5% to match Haas's tighter cap-height. For the pricing sub-system, use Inter Display directly. On macOS / iOS, **system-ui** is sufficient; on Windows, the chain falls through to Segoe UI, which is a usable but slightly cooler substitute.

## Layout

### Spacing System
- **Base unit:** 4px (all spacing snaps to 4-multiples, except the 6px week-cell padding, the 10px legal-row padding, and the 2px badge padding).
- **Tokens:** `{spacing.xxs}` 4px · `{spacing.xs}` 8px · `{spacing.sm}` 12px · `{spacing.md}` 16px · `{spacing.lg}` 24px · `{spacing.xl}` 32px · `{spacing.xxl}` 48px · `{spacing.section}` 40px.
- **Section padding (vertical):** `{spacing.section}` (40px) on the top and bottom of every major band. That is the gap between the hero, signature cards, week grid, cream callout, dark card, submit band, and footer.
- **Card internal padding:** 24px inside signature coral, forest, and dark cards, and inside the light submit band. The cream callout is 16px 20px. Meeting cards in the week grid are 10px 12px.
- **Gutters:** 24px page gutter on each side at desktop, 16px below 768px. Footer columns are 16px apart. The content column maxes at 1280px.

### Spacing between elements
These are the gaps on the schedule screen.

- **Nav:** 64px tall. 24px between the wordmark and the links, and between links. 8px extra after the wordmark. 16px between the actions on the right.
- **Hero stack:** 8px from kicker to headline, 8px from headline to lede, 8px from lede to the meta row. Meta items gap 4px vertically and 12px horizontally. 16px from the meta row to the buttons. 8px between the two buttons. Buttons themselves pad 16px 24px.
- **Signature, forest, dark, and submit cards:** 8px between the heading and the paragraph. 16px between the paragraph and the button.
- **Week block:** 12px under the section heading. 4px between that heading and its supporting line. 8px between the filter label and the field. 12px between the filter and the grid.
- **Week cells:** 6px padding, 72px minimum row height. Day headers pad 8px 10px. 4px between the course code, title, and detail inside a meeting.
- **Course register:** 20px below the grid. 8px under its heading. Each row pads 12px, with a 12px gap between columns.
- **Cream callout:** 12px between the copy and the stat row. 16px between stats. 4px between a stat number and its label.
- **Footer:** 20px top padding, 12px bottom padding. 6px under each column heading. 4px between links. 16px above the legal line, then 10px of padding under its top border.

### Grid & Container
- **Max content width:** 1280px centered, with 24px of horizontal breathing room on each side (16px below 768px).
- **Editorial body:** Single 8/12-column at large breakpoints, collapsing to single-column on mobile.
- **Demo-card grids:** 3 or 4 columns at desktop, 2 at tablet, 1 at mobile. Card sizes are deliberately uneven within the grid to dodge a uniform "spec sheet" feel.
- **Logo strip:** 6 monochrome partner logos in a single row at desktop; wraps to 3-up on mobile.

### Whitespace Philosophy
Whitespace separates sections, and it stays short. Each major band has 40px of padding above and below its content. The hero is calm — there is no gradient, no aurora, no atmospheric mesh behind the type — and the headline stack inside it uses 8px gaps, then 16px before the buttons.

## Elevation & Depth

| Level | Treatment | Use |
|---|---|---|
| Flat | No shadow, no border | Body sections, top nav, footer |
| Soft hairline | 1px `{colors.hairline}` border | Inputs, sub-nav rails, comparison-table dividers, secondary buttons |
| Button rest | Soft drop with subtle blue-tinted glow at low alpha | Primary CTA buttons (the blue tint is a holdover from the link color and reads as a faint accent under the dark button) |
| Button focus | Outer 2px blue ring at higher alpha | Keyboard focus state on primary buttons |
| Card flat | No shadow; relies on color contrast against the surface band | Signature coral / forest / dark cards, cream callouts, demo-grid cards |

The elevation philosophy is **color-block first, shadow second**. Shadows are minimal; depth is delegated to the contrast between white canvas and signature surface cards. There is no soft-glow / atmospheric-shadow / heavy-elevation language anywhere in the marketing system.

### Decorative Depth
- **Vertical rainbow stripes** appear on the articles hero only — multi-color vertical bands sitting on `{colors.surface-dark-elevated}`. This is a single-page treatment, not a system-wide signature.
- **Photography-as-depth** in the demo-card grid: every card carries a real product UI screenshot or mockup, contributing depth through legible artifact density rather than decorative effects.

## Shapes

### Border Radius Scale

| Token | Value | Use |
|---|---|---|
| `{rounded.xs}` | 2px | Cookie-consent and legal CTA buttons — system-required surfaces |
| `{rounded.sm}` | 6px | Text inputs, small inline buttons |
| `{rounded.md}` | 10px | Secondary content cards, article cards, cream callouts |
| `{rounded.lg}` | 12px | Primary CTA buttons, signature surface cards, tabbed feature cards |
| `{rounded.pill}` | 9999px | Pricing-page CTA buttons (sub-system only) |
| `{rounded.full}` | 9999px / 50% | Circular icon buttons, avatar surfaces |

### Photography Geometry
Product UI screenshots inside demo-card grids retain native aspect ratios (typically 4:3 or 16:10) and crop into `{rounded.md}` containers. Hero illustrations bleed full-width with no rounding. Article-card thumbnails use 16:9 with `{rounded.md}` corners. Avatars in testimonials use `{rounded.full}` (perfect circles). Pricing comparison table images stay rectangular with no rounding.

## Components

> Hover states are not used by default. The administrator course-catalogue table is a scoped exception: its interactive rows receive a subtle token-based surface transition so pointer users can identify them as clickable. Other component specs document Default and Active/Pressed states. Variants live as separate entries in the `components:` front matter.

**`top-nav`** — A 64px-tall white bar pinned to the top of every page. The wordmark sits at left; primary horizontal menu (Platform, Solutions, Resources, Enterprise, Pricing) sits center-left in `{typography.body-md}`; the right cluster carries a "Book Demo" outline link, "Sign up for free" `{component.button-primary}`, and "Log In" text link. The nav stays light on every page — it does not invert over dark sections.

### Buttons

**`button-primary`** — The signature primary CTA. Background `{colors.primary}` (near-black), text `{colors.on-primary}`, type `{typography.button}`, padding 16px × 24px, rounded `{rounded.lg}` (12px). This is the "Get started for free" / "Sign up for free" button visible on every hero. It reads as confident and final — not decorative — which is why the system uses it sparingly (one per viewport).
- Active state: `button-primary-active` darkens to `{colors.primary-active}` (#0d1218).

**`button-secondary`** — White outline button (e.g. "Book demo"). Background `{colors.canvas}`, text `{colors.ink}`, type `{typography.button}`, rounded `{rounded.lg}` (12px), 1px hairline outline. Sits next to `{component.button-primary}` as the "less-committed" choice.

**`button-secondary-on-dark`** — Same shape as `{component.button-secondary}` but used on signature coral / forest / dark surfaces. Background `{colors.canvas}`, text `{colors.ink}` — the white button stays white over dark surfaces because the system never inverts to a translucent on-dark style on the marketing site.

**`button-pricing-pill`** — The pricing-page CTA family. Background `{colors.canvas}`, text `{colors.pricing-ink}`, rounded `{rounded.pill}` (9999px), padding 12px × 24px. The only place pill-shape appears in the marketing system. Treat it as part of the pricing sub-system signaling.

**`button-legal`** — Cookie-consent and legal-banner CTAs. Background `{colors.link}`, text `{colors.on-primary}`, type `{typography.legal}` (13.12px / 600), rounded `{rounded.xs}` (2px), padding 12px × 10px. The 2px corner radius and 600 weight signal "this is a required system surface," not a designed brand surface.

**`button-icon-circular`** — 40px × 40px circular button with `{colors.canvas}` background, hairline border, and `{colors.ink}` icon. Used for carousel controls, "share", and "back" affordances.

**`text-link`** — Inline body links in `{colors.link}` (#1b61c9, the actual link blue). No underline by default. Type inherits `{typography.body-md}`.

### Cards & Containers

**`hero-band`** — The full-page-width white-canvas hero. No surface card, no border, no shadow, no atmospheric gradient. Vertical padding `{spacing.section}` (40px). Inside it: 8px between the kicker, headline, lede, and meta row, then 16px before the button row, with 8px between the two buttons.

**`signature-coral-card`** — The large coral card. Background `{colors.signature-coral}` (#aa2d00, a dark coral / oxide red), text `{colors.on-primary}`, rounded `{rounded.lg}` (12px), internal padding 24px. 8px between the heading and the paragraph. 16px between the paragraph and the button.

**`signature-forest-card`** — A deep green signature card (`{colors.signature-forest}` — #0a2e0e). Internal padding 24px, with the same 8px and 16px inner gaps as the coral card.

**`hero-card-dark`** — The dark mid-page card. Background `{colors.surface-dark}` (#181d26), text `{colors.on-dark}`, rounded `{rounded.lg}` (12px), internal padding 24px. Same inner gaps as the coral card: 8px under the heading, 16px before the button.

**`feature-card-tabbed`** — Light-cream cards (e.g. the "Coke / Pelosi / Conde Nast / Time Inc" tabbed feature card on the homepage). Background `{colors.surface-soft}`, rounded `{rounded.lg}` (12px), internal padding `{spacing.xl}` (32px). Left rail carries vertically-stacked tab labels in `{typography.title-md}`; right pane shows the active tab's content (illustration + body copy + small CTA).

**`cream-callout-card`** — Beige callout cards (`{colors.signature-cream}`). Rounded `{rounded.md}` (10px), internal padding 16px 20px. 12px between the copy and the stat row. 16px between stats. 4px between a stat number and its label.

**`demo-grid-card`** — Meeting cards in the week grid. Background is one of the demo surfaces (`{colors.signature-peach}`, `{colors.signature-mint}`, `{colors.signature-yellow}`, `{colors.signature-mustard}`, `{colors.signature-cream}`), rounded `{rounded.md}` (10px), internal padding 10px 12px. 4px between the code, title, and detail. The cell around a card pads 6px and is at least 72px tall.

**`logo-strip`** — Horizontal monochrome partner-logo row (HBO, Netflix, Amazon, Time, Conde Nast). Logos render in `{colors.muted}`, surface is `{colors.canvas}`, vertical padding `{spacing.xl}` (32px). 6 logos at desktop, 3 at mobile.

**`article-card`** — The trending-stories grid on the articles page. Background `{colors.canvas}`, rounded `{rounded.md}` (10px), internal padding `{spacing.md}` (16px). Each card carries a colorful illustrated thumbnail (16:9), a small uppercase category tag, an `{typography.title-sm}` title, and a meta line. 3-up at desktop.

**`topic-filter-rail`** — The left rail on the articles page. 240px wide, `{colors.canvas}` background, `{typography.body-md}`, vertically grouped category headings ("Marketing", "Product", "Project management", "Operations") with sub-bullets. Active item carries a small numeric count badge.

### Inputs & Forms

**`text-input`** — Standard text input. Background `{colors.canvas}`, text `{colors.ink}`, type `{typography.body-md}`, rounded `{rounded.sm}` (6px), padding 12px × 16px, height 44px. 1px hairline border in `{colors.hairline}`.

**`text-input-focus`** — Focus state. Border thickens or recolors to `{colors.info-border}`.

### Pricing Sub-System

**`pricing-tier-card`** — Standard tier card. Background `{colors.canvas}`, text `{colors.pricing-ink}`, type `{typography.pricing-card-title}` for the plan name, rounded `{rounded.md}` (10px), internal padding `{spacing.xl}` (32px). Carries the plan name, a price block in `{typography.pricing-display}` (44.8px / 475), feature checklist, and a `{component.button-pricing-pill}` at the bottom.

**`pricing-tier-card-featured`** — The featured tier (typically "Team" or "Business"). Background shifts to `{colors.surface-soft}`. No accent border, no badge — the background tone shift is the only signal.

**`pricing-comparison-row`** — Each row of the long comparison table at the bottom of the pricing page. Labels in the left column; checkmarks or values across 4 plan columns. 12px vertical padding per row, hairline divider between rows.

### Navigation Variants

**`footer`** — Light surface (`{colors.canvas}`), 6-column link list. Padding 20px on top and 12px on the bottom. Columns gap 16px. 6px under each column heading, 4px between links. 16px above the legal line, with 10px of padding under that line's top border.

**`cta-band-light`** — The light gray "Start building" CTA strip near the footer. Background `{colors.surface-strong}` (#e0e2e6), text `{colors.ink}`, rounded `{rounded.lg}` (12px), padding 24px. 8px between the heading and the paragraph, 16px before the button.

### Signature Components

**Articles Vertical Rainbow Stripe Hero** — The articles-page hero treatment. Multi-color vertical bands at varying widths sitting on `{colors.surface-dark-elevated}`. The h1 + sub-head + CTA cluster sits center-left on top of the stripes. This is a single-page hero treatment, not a system-wide signature — do not promote it to a multi-page pattern.

## Do's and Don'ts

### Do
- Keep `{component.button-primary}` near-black. The brand's primary CTA is `{colors.primary}`, not the link blue. Mixing them up turns a confident hero into a confused one.
- Reserve `{component.button-primary}` for one primary action per viewport. The system is designed for scarcity at the brand-action layer.
- Use `{component.button-secondary}` (white with hairline outline) as the natural pair with `{component.button-primary}`. The two together form the signature button row.
- Trust whitespace as the hero atmosphere. Hero bands are intentionally calm — no gradient, no mesh, no atmospheric backdrop. Going against this reads as off-brand.
- Use `{component.signature-coral-card}`, `{component.signature-forest-card}`, and `{component.hero-card-dark}` to break editorial monotony. These are the brand's voltage moments.
- Keep `{component.demo-grid-card}` heights uneven within a grid. Uniform heights feel like a spec sheet.
- Treat the pricing surface as its own dialect: keep `{typography.pricing-display}`, `{typography.pricing-card-title}`, and `{component.button-pricing-pill}` together. Mixing them with Haas Grotesk button type breaks the sub-system's voice.
- Anchor every editorial band with `{spacing.section}` (40px) vertical padding.

### Don't
- Don't make `{colors.link}` (#1b61c9) the primary button color. It is the link color. The primary button is `{colors.primary}` (#181d26, near-black). Treating link-blue as the brand action is the most common mistake when reading the CSS variables.
- Don't add a gradient backdrop to the hero. The hero is white, full stop. Mesh, aurora, spotlight gradients all read as "another SaaS template" — not this system.
- Don't bold display-weight type. `{typography.display-xl}` and `{typography.display-lg}` are intentionally weight 400 / 500 — going to 700 reads as marketing-page-template.
- Don't use `{rounded.pill}` outside the pricing surface. It's a sub-system signal, not a general radius option.
- Don't repeat the same surface mode in two consecutive bands. The editorial pacing depends on rhythm: white → signature card → white → cream → dark → white. Two whites in a row read as a typography blog.
- Keep hover styling scoped to explicitly interactive affordances: role-navigation controls/links and administrator course-catalogue table rows. Use subtle token-based surface/text changes; role navigation transitions over `--motion-fast` (150ms) and reduces to no transition when requested. Other components continue to use Default and Active/Pressed only.
- Don't introduce additional accent colors beyond the documented signature card palette. The system's voltage already uses coral, forest, dark navy, cream, peach, mint, yellow, and mustard.

## Responsive Behavior

### Breakpoints

| Name | Width | Key Changes |
|---|---|---|
| Mobile | < 768px | Single-column body; top nav collapses to hamburger; demo-grid drops to 1-up; signature cards stay full-bleed; logo strip wraps to 2 rows; footer collapses to single-column |
| Tablet | 768–1024px | 2-up demo-grid; top nav stays horizontal but tightens; cream-callout cards stack 2-up; pricing comparison table becomes horizontally scrollable |
| Desktop | 1024–1440px | 3-up demo-grid (and 4-up for tighter content); full top-nav with all menu items visible; pricing tier cards render 4-across |
| Wide | > 1440px | Same as Desktop with more outer breathing room; max content width caps at ~1280px and the page adds outer margin rather than scaling type up |

### Touch Targets
- `{component.button-primary}` and siblings render at 48 × 48px minimum (16px vertical padding + 16px line-height) — comfortably above WCAG AAA's 44 × 44.
- `{component.button-icon-circular}` is exactly 40 × 40px — slightly under WCAG's recommended 44, but the centered icon and dot-radius compensate visually.
- `{component.text-input}` height is 44px.

### Collapsing Strategy
- Top nav collapses to a hamburger at < 768px; the menu opens as a full-screen sheet rather than a dropdown.
- Card grids reduce columns rather than scaling cards down.
- The `{component.feature-card-tabbed}` re-stacks the tab rail above the content pane on mobile.
- The pricing comparison table converts to horizontally-scrollable swipe at < 1024px; the four plan headers stay visible while body rows scroll.

### Image Behavior
- Demo-card UI screenshots crop to fit their container rather than scaling up.
- Hero illustrations bleed full-width on mobile, losing horizontal margin.
- Signature card images (inside coral / forest / dark cards) compress to their card width without cropping.

## Iteration Guide

1. Focus on ONE component at a time. Reference its YAML key directly (`{component.button-primary}`, `{component.signature-coral-card}`).
2. When adding a new component, decide first which sub-system it belongs to: the main editorial system (Haas, `{rounded.lg}`/`{rounded.md}`) or the pricing sub-system (Inter Display, `{rounded.pill}`).
3. Variants of an existing component (`-active`, `-disabled`, `-focus`) live as separate entries in `components:` — never as nested state objects.
4. Use `{token.refs}` everywhere prose mentions a color, a radius, a typography role, or a spacing value. Hex codes appear at most once next to the reference.
5. Document hover only for a specific, justified interaction exception; the role navigation and administrator course-catalogue table are the current scoped exceptions. The system otherwise documents Default and Active/Pressed states only.
6. Run `npx @google/design.md lint DESIGN.md` after edits — `broken-ref`, `contrast-ratio`, and `orphaned-tokens` warnings flag issues automatically.
7. When in doubt about emphasis: bigger type before bolder type, signature surface card before solid accent.

## Implementation in this repo

### Application refinement — 9 November 2026

The user's application-wide accessibility/polish request refines the older extraction rules above: every icon control, including compact remove controls, now has a 44px target. Interactive controls may use subtle pointer feedback alongside keyboard focus and pressed states. Information cards remain flat; only dropdown overlays use the shared `--shadow-popover` elevation. The existing light palette, Haas/system family, 400–500 weights, 4/8px spacing and brand information cards remain the baseline. No dark theme or remote font download was added.

The initial audit covered 32 page routes: authentication, student schedule/requests/history/transcript/preferences/wallet, profile/notifications, Advisor/Coordinator directories/workflow, templates/offerings, Administrator catalogue/terms and shared financial records. Tailwind v4 consumes CSS variables in `globals.css`; matching non-CSS colors remain in `constants/design.ts`. Existing PageShell/PageHeader, buttons, inputs, dropdowns, badges, alerts, empty states and native dialogs provide the shared foundation. The scan returned 120 leads, concentrated in the slot editor: tiny controls/text, undefined surface colors, signature colors used for errors, and hand-built actions. Shared gaps included faint field boundaries/placeholders, 32/40px icon targets, no skip link, missing dropdown error associations and limited reduced-motion support. These were quick wins; larger work concerns dense table/selector usability and comprehensive real-role visual verification.

Graduation/exit-exam addition (10 Nov 2026): the new role workspaces reuse those same primitives, typography, tokenized colors, 40px section spacing and flat cards; there are no new theme overrides. At the user's request, Advisor and Advising Student desktop navigation again displays links at the top: Advisors keep the original inline bar, and Advising Students have a wrapping link row beneath the brand/actions to fit every destination. Below 1280px they retain the existing mobile/tablet menu; the Coordinator's pre-existing menu at every width is unchanged. Browser verification covered 14 new/existing page states at 1280/900/390px (42 states): no detected WCAG A/AA axe violations, no page overflow, and visually reviewed desktop/mobile screenshots. This includes plan creation/private/submitted/accepted/review states (including an accepted exit-exam roadmap), exit request/decision/history, and existing Advisor/Coordinator directories plus student academic history. The exit-exam decision link uses the shared secondary-button style after an inline-link contrast finding was corrected. Evidence lives in ignored `.cache/graduation-qa/`; see [Graduation verification](GRADUATION.md).

Coordinator navigation restoration (10 November): Coordinators now display all desktop links in the existing wrapping top row beneath the brand/account controls, matching the Advising Student layout. Coordinator links use existing `gap-x-2` spacing so Notifications fits beside the others; a local Edge layout check with the same labels/font/spacing at 1280px verified all 12 links share a row without overflow. Other roles retain their existing spacing. The menu button is hidden at 1280px and above; below that width the existing accessible mobile/tablet sheet remains. This supersedes earlier references to the Coordinator's all-width menu. The shared role links, theme, sign-out and focus styles are preserved. Targeted ESLint, full TypeScript and diff checks passed; browser assertions now require Coordinator desktop links and test its sheet at tablet width.

Coordinator spacing follow-up (10 November): only the Coordinator desktop header uses a wider 1536px maximum, including the brand/actions and link containers. Links distribute across the available row with `justify-between` and the existing minimum spacing; Notifications remains beside the others. Page-content widths and other role navigation are unchanged. Local Edge layout checks at 1280/1536/1920px confirm all 12 links stay on one row without overflow; targeted ESLint passed. Full TypeScript was blocked by existing malformed generated development route declarations.

Coordinator UX refinement (24 November): the desktop and mobile Coordinator navigation keeps Students and Pending work visible, while Requests, Operations, Records, and Account links use keyboard-accessible, mutually exclusive disclosure groups. Their panels use a 150ms tokenized opacity/position transition on desktop and a grid reveal on mobile; reduced-motion preferences remove spatial movement. The student directory keeps search, student type, Advisor, major, and semester filters visible; less-frequent standing/workflow/account/blocking-step filters are collapsed under More filters with an active-filter count. Automatic filtering now reports the matching result count or loading/error state beside Clear filters. Other roles, route destinations, and filter behavior remain unchanged.

Role navigation follow-up (24 November): applied the same compact, mutually exclusive animated disclosures to all five roles. Each role keeps its main task links visible and groups secondary links: Advising Students use Requests/Records/Planning/Account; Advisors use Requests/Planning/Account; Administrators use Operations/Records/Account; Coordinators retain their existing groups; Normal Students have Schedule and an Account group. All roles now use one compact 64px desktop header row with a 1280px content maximum; the existing full-screen menu handles tablet and mobile. Every panel uses the same 150ms motion token, focus treatment and reduced-motion behavior. No destinations or role permissions changed. Browser checks exercised every role at 1280px, 900px and 390px, including keyboard opening, exclusive groups and horizontal overflow.

The graduation credit-cap warning reuses the shared `DropDown.error` presentation and a live status announcement; over-limit choices retain their previous value. Submit remains the existing primary button and now saves changes automatically. The final rerun, including the enlarged native delete dialog and inline credit warning, passed 48 axe/responsive checks at 1280/900/390px with zero violations or overflow; the mobile warning screenshot was visually checked. No new theme tokens or global styles were needed.

Graduation student picker (10 November): the separate Advisor create page reuses `SectionHeading`, `TextField`, `Alert`, `EmptyState` and secondary pagination controls. Student cards are full keyboard-accessible links with tokenized hairline borders, existing typography/spacing and visible focus; no new theme colors or global styles are introduced. Automatic search uses existing directory permissions and loading/error/empty states. The old manual student-ID/Load form is removed. The saved-plan landing page retains its filters and links to the separate create page. Verification evidence is recorded in `GRADUATION.md`.

Later 10 November refinements preserve the same theme: mutation buttons show pending labels and three-second result labels with polite announcements, and the delete confirmation uses the existing larger `max-w-2xl` native-dialog pattern with viewport gutters and responsive actions. This avoids the named `lg` spacing collision that made the previous dialog tiny. The expanded browser run covers 45 states at 1280/900/390px, including the open deletion dialog, with zero detected axe violations or page overflow; desktop/mobile modal screenshots were visually inspected. See `docs/GRADUATION.md` for the complete checks and single-plan behavior.

Direction and implementation priorities:
1. Preserve the restrained white/ink editorial identity and coral/cream information cards.
2. Keep one Haas/system type family, modest weights and readable line spacing.
3. Strengthen field boundaries and focus indicators; keep hairlines for decorative divisions.
4. Unify actions and slot-selection cards through existing primitives with 44px targets.
5. Preserve generous section rhythm while allowing controls and preference grids to wrap on phones.
6. Use 150/200/300ms motion tokens, a shared easing curve, and global reduced-motion overrides.
7. Make loading, failures and retries explicit; provide pause/resume for the auth carousel.
8. Verify routes, dialogs, keyboard access and axe findings at 360/768/1024/1280/1536px.

`--border-strong`/`COLORS.borderStrong` is now `#767d88`, and the focus `info-border` token is `#1b61c9`; these supersede their original sampled values above. Text placeholders use muted ink. Global motion tokens are `--motion-fast`, `--motion-standard`, `--motion-slow`, `--motion-ease`; reduced motion disables animations/transitions. The auth carousel has a visible pause control and stops for keyboard/manual interaction. Shared main landmarks provide a skip-link destination. Dropdown errors are linked programmatically and empty options retain valid listbox semantics. The protected-page loading boundary supplies a labelled skeleton without changing routes or data contracts.

The slot editor uses shared controls and pressed selection tiles; verification-script selectors follow that accessibility contract. Failed schedule reads now display an error/retry rather than a clean-draft state; academic-term loading also offers a retry. These are UI error-state corrections, with existing requests and business rules preserved. Academic-history tables expose a named keyboard-scroll region; preference grids/actions wrap on small screens.

Browser findings also led to a focus wrap in the native academic-term dialog, a named keyboard-scroll region for advisor assignment history, and `position: relative` on main-content horizontal scroll containers. The latter contains absolutely positioned screen-reader labels inside wide tables instead of allowing them to increase document width; table content remains scrollable. Primary actions can shrink/wrap at tablet widths. Offering/template transitions now consume the same motion tokens. Existing favicon/system fonts remain; Open Graph title and description identify the portal without exposing student data.

Opt-in full-route QA: set `UI_UPGRADE_QA=1` alongside the existing `SCHEDULE_REQUEST_TEST_CONFIRM=isolated-database` and `SCHEDULE_REQUEST_BROWSER=1` flags when running the schedule persistence suite against `.env.local`. `tests/support/uiUpgradeBrowser.ts` uses real fixture logins, axe-core and five viewport widths, records missing-data states, checks native dialog focus/Escape, and saves screenshots/report to ignored `.cache/ui-upgrade-qa/`. No existing project database records are used as write fixtures. Empty/error-state coverage does not imply populated coverage for every unrelated feature.

Final verification on 9 November: production build, ESLint, `tsc --noEmit --incremental false` and `git diff --check` passed; `npm test` passed 395 tests with four opt-in skips. The enabled MongoDB/production-browser suite passed all 12 checks, including concurrent swaps, final-seat approval/rollback, processing guards, role permissions, request forms/actions, filters and PDF download. Its expanded UI audit inspected 32 routes plus course/term create dialogs at 360, 768, 1024, 1280 and 1536px (170 states), with zero detected axe WCAG A/AA violations, page overflows, unexpected redirects or uncaught browser errors. Dialog Tab containment, Escape and focus restoration passed. Screenshots were reviewed across mobile/tablet/desktop, including populated academic history/transcripts and the preferences form. Financial, notification and wallet feeds exercised their empty states; this is not an exhaustive populated-data audit of those unrelated features. All disposable databases were cleaned up after the runs. The final design drift scan has 13 dismissed leads: two intended button radii, eight primitive button implementations, the accessible carousel-dot controls, and two primitive input implementations; no unexplained styling drift remains from that scan.

- Tokens live in `src/app/globals.css` (`@theme`) and `src/constants/design.ts` (`COLORS`, `ROUNDED`, `SPACING`, `TYPOGRAPHY`). The app adds `title-lg` (24px), `title-md` (20px), and `caption` (14px / 500) text tokens for section and card headings, plus `error`, `error-border`, and `error-surface` for form and alert errors.
- Components map to primitives in `src/components/ui/` (`button-primary` → `CreateSomethingButton`, `button-secondary` → `SecondaryButton`, `button-icon-circular` → `IconButton`, `text-input` → `TextField` / `DropDown`) and page structure to `src/components/shared/` (`PageShell`, `PageHeader`, `SectionHeading`).
- App-specific choices: cards and panels use `{rounded.md}` with hairline borders and no shadow, and selected cards use `{colors.border-strong}` on `{colors.surface-soft}`. App pages have one primary CTA per viewport and no dark hero panels.
- Profile visual reference confirmed by the user on 9 Oct 2026: follow `schedule-screen-ui.jpg` with a compact two-column desktop composition, full coral assigned-advisor card and cream current-schedule card. Keep account/academic fields on white cards, stack on phones, and retain the existing type, spacing and radius tokens. These are full information-card surfaces; do not reduce them to small color accents or replace them with the earlier all-neutral layout. See `docs/PROFILE.md`.
- Auth screens (`/login`, `/forgot-password`) keep a split layout: the form on the left and, from `lg`, a light brand panel on the right (`{colors.surface-soft}` with a hairline border, a white timetable-preview card, and Haas display phrases in `{colors.ink}` / `{colors.muted}`). The earlier dark `signature-forest` panel, serif type, and mustard accents were removed on 9 Oct 2026 because they didn't suit the established design.
- Saturday is a valid timetable day; timetables run Saturday through Thursday.
- Audit drift with the `ui-design-audit` skill (`.cursor/skills/ui-design-audit/`); its scan script is `scripts/audit.sh`.

## Known Gaps

- The exact hex values of pastel demo-grid surfaces (`{colors.signature-peach}`, `{colors.signature-mint}`, `{colors.signature-yellow}`, `{colors.signature-mustard}`) are inferred from screenshot pixel sampling. Some product launches may swap these surfaces seasonally.
- Hover behavior is intentionally limited to role-navigation controls/links and the administrator course-catalogue table's interactive rows; other components follow the global no-hover policy.
- Other animation timing is not broadly standardized beyond the role-navigation transitions.
- Form validation states beyond `text-input-focus` are not extracted — error and success states for inputs would need a dedicated form page to confirm.
- The pricing comparison table's checkmark glyph and column-divider widths are described structurally but not formalized as tokens.
- The CSS variable `--theme_button-background-primary: #1b61c9` exists at `:root` but is not used as the primary CTA color anywhere on the marketing site. It maps to the link/info color role instead. Documented here so future extractions don't re-trip over the misleading variable name.
