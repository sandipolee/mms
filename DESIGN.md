---
name: Bal Batika Montessori School MMS — Himalayan Lokta & Indigo Stamp
description: Calm, daytime-legible Nepali school accounting register grounded in unbleached lokta paper, deep Himalayan indigo navigation, and vermilion stamp actions.
colors:
  primary: "#b84a32"
  primary-hover: "#9d3b26"
  secondary: "#18294a"
  secondary-deep: "#101d36"
  tertiary: "#c99a3b"
  neutral-bg: "#f6f2e9"
  surface-sheet: "#fffdf8"
  surface-well: "#efe9db"
  ink-body: "#1f2a3e"
  ink-muted: "#4e5a70"
  border-hairline: "#ddd4c2"
  border-strong: "#c5b9a2"
  ledger-paid: "#1f7a5c"
  ledger-scholarship: "#a96209"
  ledger-advance: "#0f766e"
typography:
  display:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  title:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 700
    lineHeight: 1.4
  body:
    fontFamily: "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.3
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  xl: "16px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface-sheet}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-indigo:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.surface-sheet}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-secondary:
    backgroundColor: "{colors.surface-well}"
    textColor: "{colors.secondary}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  card-sheet:
    backgroundColor: "{colors.surface-sheet}"
    textColor: "{colors.ink-body}"
    rounded: "{rounded.lg}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.surface-sheet}"
    textColor: "{colors.secondary}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
    height: "36px"
---

# Design System: Bal Batika Montessori School MMS — Himalayan Lokta & Indigo Stamp

## Overview

**Creative North Star: "The Himalayan School Register"**

Designed specifically for daytime front-desk reception and fee counter work at Bal Batika Montessori School (Tulsipur-6, Dang, Nepal), this system trades generic royal-blue SaaS glare for an archival Nepali stationery grammar: warm unbleached lokta paper grounds, deep Himalayan indigo chrome for structural navigation, and restrained terracotta-vermilion stamp accents for high-priority counter actions.

Every screen operates as a crisp web productivity tool first. Typography, spacing, and 1px hairline grids ensure dense fee ledgers, Bikram Sambat (BS) monthly schedules, scholarship adjustments, and NPR settlements scan rapidly without visual noise, while printable A4 slips transition cleanly to plain ink-on-white receipts.

**Key Characteristics:**
- Warm daytime paper canvas paired with deep indigo structural rail (`#18294a`)
- High-legibility serif-to-sans hierarchy (`Source Serif 4` headings, `IBM Plex Sans` tables and forms)
- Tabular numeric alignment across all currency (`Rs.`), ledger Dr/Cr/Balance, and roll columns
- Default-hidden internal IDs (`student_code`, `invoice_number`, `receipt_number`) rendered in quiet small monospace when explicitly toggled visible
- Single proportional visual move (`SettlementBar`) decomposing Gross Charges, Scholarship, Advance Applied, Paid Cash, and Remaining Due

## Colors

The palette draws directly from handmade Nepali lokta stationery and official school ink stamps, reserving saturated accents strictly for primary actions and semantic ledger states.

### Primary
- **Vermilion Stamp** (`primary`): Anchors primary counter CTAs (such as "Generate Monthly Bills", "Record Payment", and "Open Accounting Register"), active tab underlines, active sidebar route highlight, text caret, and focus rings.
- **Pressed Seal** (`primary-hover`): Hover and active state for Vermilion Stamp controls and border definition.

### Secondary
- **Himalayan Indigo** (`secondary`): Powers the fixed left navigation rail, login masthead panel, formal headings, "Receive Advance" secondary counter action, and table header ink.
- **Midnight Indigo Edge** (`secondary-deep`): Grounds the bottom rail location/sign-out footer (`Tulsipur-6, Dang`) and modal backdrop overlays.

### Tertiary
- **Archival Crest Gold** (`tertiary`): Frames the circular `SchoolCrest` emblem, official counter seal details, and scholarship emphasis.

### Neutral
- **Unbleached Lokta** (`neutral-bg`): Warm page background engineered to minimize counter glare during extended daytime sessions.
- **Cream Sheet** (`surface-sheet`): Elevated card, dialog, and input surface over the warm canvas.
- **Linen Well** (`surface-well`): Table header rows, inactive chip toggles, secondary buttons, and subtle divider recesses.
- **Indigo Ink** (`ink-body`) & **Muted Indigo Slate** (`ink-muted`): High-contrast body copy and warm-tinted secondary metadata (≥4.5:1 on cream surfaces).
- **Lokta Hairline** (`border-hairline`) & **Strong Rule** (`border-strong`): 1px structural divisions replacing heavy card shadows.

### Semantic Ledger States
- **Settled Emerald** (`ledger-paid`): Verified fee collections, paid invoice badges, and collected receipt columns.
- **Merit Ochre** (`ledger-scholarship`): Scholarship discounts, partial invoice statuses, and discount deductions.
- **Advance Teal** (`ledger-advance`): Parent advance credit held, advance receipt badges, and pre-applied ledger deductions.

**The Stamped Accent Rule.** Vermilion Stamp is reserved for the active navigation route, active tab rule, and the single primary counter action per view. Never tint whole table surfaces or informational panels in red/vermilion unless indicating overdue balance due.

## Typography

**Display Font:** `Source Serif 4` (with `Georgia, serif` fallback)
**Body Font:** `IBM Plex Sans` (with `ui-sans-serif, system-ui, sans-serif` fallback)
**Label/Mono Font:** `IBM Plex Mono` (with `ui-monospace, monospace` fallback)

**Character:** Archival serif masthead and section authority paired with crisp geometric humanist sans legibility for long tables, dense filters, and Bikram Sambat forms.

### Hierarchy
- **Display** (`600`, `1.875rem`, `line-height: 1.2`, `letter-spacing: -0.02em`): Page titles (`h1`) across Dashboard, Students, Fees & Billing, Reports, Classes, and Settings.
- **Headline** (`600`, `1.25rem`, `line-height: 1.3`, `letter-spacing: -0.015em`): Print sheet mastheads, Student Ledger active student title, and Dialog headers.
- **Title** (`700`, `0.875rem`, `line-height: 1.4`): Card titles (`CardTitle`), subsection headings, and form group titles.
- **Body** (`400`, `0.875rem`, `line-height: 1.5`): Table cells, form labels, guardian metadata, and counter controls with `font-variant-numeric: tabular-nums` enforced on every table cell.
- **Label / Mono** (`500`, `0.6875rem`, `line-height: 1.3`): Strictly reserved for default-hidden internal identifiers (`student_code`, `invoice_number`, `receipt_number`, `ref`) and machine badges (`MMS Desk`).

**The No-Kicker Rule.** Headings state their surface directly (`Front-Desk Fee & Student Register`, `Fees & Billing`, `Staff Counter Sign In`) without small uppercase eyebrows or kickers stacked above them.

## Layout

Desktop-first responsive shell built around a fixed `256px` left indigo rail (`lg:pl-64`) with mobile slide-out drawer below `1024px` (`lg`), a sticky `64px` warm lokta topbar (`bg-[#fbf8f1]/95`) displaying live Bikram Sambat date (`YYYY Month DD BS`), `Official Counter` stamp pill, light/dark toggle, and authenticated staff badge. Content inside `<main>` is constrained to `max-w-7xl` with `24px` (`gap-6`) section spacing and `16px` (`gap-4`) grid gutters.

Master-detail views such as Student Ledger split `4 / 8` columns on desktop (`lg:col-span-4` searchable directory, `lg:col-span-8` active ledger & payment actions), while table customizations default to scannable columns via `TableColumnToggle`.

## Elevation & Depth

Surfaces follow a paper-and-hairline model rather than deep drop shadows. Structure is carried by `1px` hairline borders (`border-hairline`) and tonal step shifts between `neutral-bg`, `surface-well`, and `surface-sheet`. Ambient elevation (`--shadow-sheet: 0 1px 2px rgba(24, 41, 74, 0.04), 0 6px 18px rgba(24, 41, 74, 0.05)`) stays low and diffused; modal dialogs sit on `rgba(16, 29, 54, 0.60)` backdrop blur overlays.

**The Flat-Register Rule.** Never apply thick one-sided accent bars (`border-l-4`, `border-t-4`) to rounded cards or dashboard KPI boxes. Convey state via full `1px` borders, semantic tinted wells, badges, or icons.

## Shapes

Controlled, utilitarian stationery geometry: `6px` (`rounded-md`) for compact buttons and status badges, `8px` (`rounded-lg`) for inputs, primary buttons, and nav items, `12px` (`rounded-xl`) for cards, dialogs, and summary wells, and `9999px` (`rounded-full`) strictly for circular `SchoolCrest` marks, student avatars, and filter pills.

## Components

### Buttons
- **Shape:** Slightly softened counter buttons (`8px` radius; `6px` for `sm` table actions).
- **Primary (`primary`):** Vermilion Stamp fill with Cream Sheet ink (`36px` height, `8px 16px` padding), darkening cleanly on hover.
- **Secondary Counter (`indigo`):** Deep Himalayan Indigo fill paired with Archival Gold icon accents for "Receive Advance".
- **Tonal (`secondary` / `soft`) & Outline (`outline`):** Linen Well fills or Cream Sheet `1px` bordered buttons for non-destructive counter actions (`Single Bill`, `Export Excel`, `Print`).

### Cards / Containers
- **Corner Style:** `12px` radius (`rounded-xl`).
- **Background:** `surface-sheet` in light mode (`#152036` in dark toggle mode).
- **Border:** `1px` solid `border-hairline` with hairline `border-b` header dividers.
- **Internal Padding:** `20px` (`px-5 pt-5 pb-5`) for summary sheets; `0` horizontal bleed for table containers.

### Inputs / Fields & BSDatePicker
- **Style:** `36px` height, `8px` radius, `1px` `border-strong` stroke on `surface-sheet`.
- **Focus:** Smooth shift to Vermilion Stamp border with `2px` soft vermilion focus ring (`:focus-visible`).
- **BSDatePicker:** Synchronized 3-column selector (`Year BS`, `Month BS`, `Day`) outputting `BS: ... • AD: ...` conversion readout underneath.

### Navigation & Topbar
- **Rail:** `256px` fixed Deep Indigo vertical rail bounded by a `2px` Vermilion Stamp right rule (`border-r-2`), housing centered `SchoolCrest`, school motto, 6 role-filtered route links, Dang location badge, and Sign Out button.
- **Active State:** Full-width Vermilion Stamp pill fill with Cream Sheet text.

### SettlementBar (Signature Component)
- **Purpose:** Renders a proportional horizontal bar directly inside Student Ledger summaries and Single Bill Previews showing Paid Cash (`#1f7a5c`), Advance Applied (`#0f766e`), Scholarship/Discount (`#c99a3b`), and Remaining Due (`#b84a32`) against Gross Fee.

## Do's and Don'ts

### Do:
- **Do** default initial sessions to **Lokta Paper Light** (`#f6f2e9` / `#fffdf8`) for daytime front-desk counter legibility; honor explicit dark-mode toggle via `localStorage`.
- **Do** enforce `tabular-nums` and right-alignment on every NPR (`Rs.`) figure, discount deduction, advance balance, and ledger balance.
- **Do** keep all internal record IDs (`student_code`, `invoice_number`, `receipt_number`) hidden by default in `TableColumnToggle` and render them in `11px` muted monospace when enabled.
- **Do** preserve high-contrast plain white print styles inside `#printable-document` with `.no-print` hiding all dashboard chrome during A4 printing.

### Don't:
- **Don't** place kickers or eyebrows above page/card headings.
- **Don't** decorate rounded KPI cards or list rows with one-sided thick borders (`border-l-4` / `border-t-4`) or gradient text.
- **Don't** substitute Unicode emojis for `lucide-react` icons or `SchoolCrest` vector artwork.
- **Don't** omit discount, scholarship label, or advance applied lines from printable fee receipts (`FEE RECEIPT` / `ADVANCE RECEIPT`).
