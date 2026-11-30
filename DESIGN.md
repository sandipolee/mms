---
name: Bal Batika Montessori School — Design System
description: Clean, modern, professional navy-and-royal-blue Student Management System with Inter + Noto Sans Devanagari typography and neutral charcoal dark mode.
colors:
  primary: "#123778"
  secondary: "#2459C5"
  accent: "#4F8CFF"
  background: "#F7F8FA"
  surface: "#FFFFFF"
  surface-muted: "#F1F3F6"
  surface-hover: "#F5F7FA"
  text-primary: "#0F172A"
  text-secondary: "#64748B"
  text-muted: "#94A3B8"
  border: "#E5E7EB"
  border-strong: "#D1D5DB"
  success: "#22C55E"
  warning: "#F59E0B"
  danger: "#EF4444"
  info: "#3B82F6"
typography:
  display:
    fontFamily: "Inter, Noto Sans Devanagari, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.25
  headline:
    fontFamily: "Inter, Noto Sans Devanagari, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 600
    lineHeight: 1.3
  title:
    fontFamily: "Inter, Noto Sans Devanagari, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Inter, Noto Sans Devanagari, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, Noto Sans Devanagari, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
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
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.secondary}"
    rounded: "{rounded.md}"
    padding: "10px 16px"
    height: "40px"
  card-sheet:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
    height: "42px"
---

# Bal Batika Montessori School — Design System

**Product:** Student Management System  
**Institution:** Bal Batika Montessori School, Tulsipur-6, Dang, Nepal (`Learn • Grow • Excel`)  
**Brand Identity:** Original blue-and-white circular school logo (`/school-logo.jpg`), navy sidebar (`#123778`), royal blue primary actions (`#2459C5`), clean white cards on neutral light-grey canvas (`#F7F8FA`), and optional charcoal dark theme (`#212121` / `#171717` / `#2A2A2A`) with `Light / Dark / System` switching.

## Overview

A clean, consistent, trustworthy school accounting and administration workspace built with Inter and Noto Sans Devanagari typography, subtle `1px` borders, soft shadows, crisp tables with customizable columns, transparent fee breakdowns ("Monthly Fee", configurable fee categories, scholarships, discounts, and parent advance credit), and compact dual-copy quarter-A4 printable receipts.

## Colors

### Primary & Brand
- **Primary Navy** (`#123778`): Fixed desktop sidebar (`250px`), brand header anchors, and strong dark-ink print headers.
- **Royal Blue Action** (`#2459C5`): Primary CTA buttons (`Add Student`, `Generate Bills`, `Record Payment`), active sidebar highlight, and active tab underlines.
- **Sky Focus Accent** (`#4F8CFF`): Chart highlights, dark-mode primary button (`dark:#4F8CFF`), and keyboard `:focus-visible` outlines.

### Light Theme Surfaces & Borders
- **Canvas** (`#F7F8FA`): Neutral productivity background.
- **Surface / Header / Raised** (`#FFFFFF`): Cards, modal dialogs, inputs, and top header (`72px`).
- **Muted Well** (`#F1F3F6`): Table header backgrounds and secondary toggle tracks.
- **Hover Row** (`#F5F7FA`): Interactive row and control hover background.
- **Border / Strong Border** (`#E5E7EB` / `#D1D5DB`): `1px` card outlines, dividers, and input borders.

### Dark Theme Surfaces (`[data-theme="dark"]` / `.dark`)
- **Canvas** (`#212121`), **Sidebar** (`#171717`), **Cards** (`#2A2A2A`), **Raised/Inputs** (`#303030`), **Table Headers/Muted** (`#262626`), **Hover** (`#353535`), **Borders** (`#414141` / `#555555`), **Text** (`#F5F5F5` / `#B4B4B4` / `#8A8A8A`).

### Semantic Status
- **Success (`#22C55E`)**, **Warning (`#F59E0B`)**, **Danger (`#EF4444`)**, **Info (`#3B82F6`)**, **Muted (`#94A3B8`)** — always paired with text labels.

## Typography

- **Primary Sans:** `Inter` (`400, 500, 600, 700, 800`) + `Noto Sans Devanagari` (`400, 500, 600, 700`).
- **Monospace:** Reserved strictly for default-hidden internal IDs (`student_code`, `invoice_number`, `receipt_number`) when toggled visible.
- **Numerals:** `font-variant-numeric: tabular-nums` enforced across all NPR (`Rs.`), dates, and table columns.

## Layout & Print Rules

- Fixed `250px` sidebar (`lg:pl-[250px]`), `72px` header (`h-[72px]`), `24px` content padding, `16–24px` card gaps, `40px` buttons, `42px` inputs, `12px` card radius.
- Printed fee receipts (`PrintableReceipt`) output two identical **`SCHOOL COPY`** and **`PARENT COPY`** quarter-A4 blocks (`105mm × 148.5mm` each) stacked cleanly on one A4 sheet (`210mm × 297mm`) with black ink on pure white paper.
