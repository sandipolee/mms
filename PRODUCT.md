# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary daily operators are the school **Accountant** and **Receptionist** at **Bal Batika Montessori School** (Tulsipur-6, Dang, Nepal), working primarily on desktop/laptop computers at the front desk during school hours. **Principal** and **Administrator** roles use the system for executive financial oversight, fee structure setup, academic session management, and staff access control. **Coordinator**, **Teacher**, and **Staff** roles have scoped read/directory access.

## Product Purpose

Bal Batika Montessori School MMS manages student admissions, class rosters, and complete school fee accounting in **Bikram Sambat (BS)** dates and **Nepalese Rupees (NPR / `Rs.`)**. Success means front-desk staff can locate any student's exact financial position in seconds, generate accurate monthly or custom bills (including Tuition, Admission, Examination Fee, Other Charges, and Custom Line Items), apply scholarships/fixed discounts and parent advance balances without double-counting, and print official receipts and ledger statements cleanly.

## Positioning

A Bikram Sambat–native Montessori student accounting and operations system where class fee structures, student scholarships/discounts, multi-bill monthly runs, and parent advance wallets reconcile automatically into a single zero-double-counting student ledger.

## Operating Context

- **Environment:** Busy school front-desk office on desktop/laptop under bright daylight/office lighting, often with parents waiting for receipts or balance checks.
- **Calendar & Currency:** All visible dates, pickers, billing periods, and printed statements use Bikram Sambat (BS); database stores AD dates (`YYYY-MM-DD`) and BS period integers. All monetary values use NPR (`Rs.`).
- **Documents & Rituals:** Printable Official Fee Receipts, Official Advance Payment Receipts, Student Account Ledger Statements, Student Profile sheets, and bulk `.xlsx`/`.csv` Excel student imports and exports.
- **Active Modules (7 routes):** `/login`, `/` (Dashboard), `/students` (Directory, Profile, Excel Import/Export), `/classes` (Classes & Academic Sessions), `/fees` (Student Ledger, Generate Bills, Invoices, Receipts, Advance Payments, Fee Structures), `/reports` (Fee & Student Analytics), `/settings` (School Settings & 7-Role Staff Access). Attendance and Examinations/Results grading modules are intentionally excluded.

## Capabilities and Constraints

- **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4, Supabase (PostgreSQL + Auth + RLS), Recharts, `nepali-date-converter`, `read-excel-file` / `write-excel-file`.
- **Accounting Invariants (must be preserved):**
  - Cash/bank collections live in `fee_payments` (`payment_type = 'Invoice' | 'Advance'`, nullable `invoice_id` for Advance).
  - Advance settlements live in `fee_invoices.advance_applied` (no duplicate cash rows).
  - Deleting an invoice restores `advance_applied` back to available advance; deleting an Advance receipt is blocked if already applied to invoices.
- **Data Table Constraint (user-mandated):** Every data table (Students, Ledger, Invoices, Receipts, Reports) must support column visibility & density customization (`TableColumnToggle`), with all internal ID columns (`student_code`, `invoice_number`, `receipt_number`, `ref`) **hidden by default** and rendered in small muted monospace when shown.
- **Print Constraint:** Printable receipts, ledgers, and reports rely on `#printable-document` and `.no-print` print rules.

## Brand Commitments

- **School Name:** `Bal Batika Montessori School` (dynamic from `school_settings`, defaulting to `Bal Batika Montessori School`).
- **Location:** `Tulsipur-6, Dang`, Nepal.
- **Motto:** `Learn • Grow • Excel`.

## Evidence on Hand

- Live Supabase database (`kexhtfruvtvsbygsldjl`) with 25 active enrolled students (UKG and Grade One), 5 Montessori classes (`PG`, `NUR`, `LKG`, `UKG`, `G1`), active session `2083 BS`, and configured `school_settings` (`Bal Batika Montessori School`, `BMS-REC` receipt prefix).
- All UI metrics, charts, tables, and printed documents are bound to live Supabase data; no fabricated statistics or testimonials.

## Product Principles

1. **Counter-Speed Clarity:** Every balance, due amount, scholarship, and advance credit must be scannable in under two seconds while a parent stands at the desk.
2. **Accounting Truth First:** Debit, credit, discount, and advance polarity must be unmistakable and mathematically reconciled across Dashboard, Ledger, Receipts, and Reports.
3. **Calm Operational Precision:** Prioritize tabular alignment, crisp hierarchy, and predictable workflows over decorative clutter.
4. **Print-Ready Institutional Authority:** Every receipt and ledger statement must look official, complete, and immediately legible on A4/thermal print.
