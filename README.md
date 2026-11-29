# Montessori School Management System (MMS)

A production-quality **Montessori School Management System** built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase (PostgreSQL + Auth + RLS)**, **React Hook Form + Zod**, **Recharts**, and **Bikram Sambat (BS)** calendar support (`nepali-date-converter`).

## Features

- **Role-Based Authentication & RLS**: `Administrator`, `Teacher`, and `Accountant` roles enforced via Supabase Auth, Next.js Middleware, and PostgreSQL Row Level Security.
- **Dashboard**: Live database statistics (Total/Active Students, Classes, Today's Attendance, Monthly Fee Collection in NPR, Outstanding Fees), Recharts enrollment & collection charts, recent registrations, recent payments, and upcoming exams.
- **Student & Parent Management**: Auto-generated Student IDs, Bikram Sambat & Gregorian DOB/Admission dates, parent/guardian records, search/filter/sort/pagination, class promotion, transfer/deactivation, printable profiles, and CSV export.
- **Class Management**: Default classes (`Play Group (PG)`, `Nursery`, `Lower Kindergarten (LKG)`, `Upper Kindergarten (UKG)`, `Grade One`), teacher assignment, seat capacity, and academic sessions.
- **Attendance Management**: Bikram Sambat date picker, daily class attendance (`Present`, `Absent`, `Late`, `Leave`), Mark All Present, duplicate prevention, and monthly percentage reports.
- **Fee Management (NPR & BS)**: Configurable per-class fee structures, monthly BS invoice generation, partial/full payments, auto-calculated balances, printable payment receipts, and overdue tracking.
- **Examinations & Results**: Exam creation, class subjects, numerical marks & grading systems, totals/percentages, and printable student report cards.
- **Reports & Settings**: 8 filterable reports with Print/PDF and CSV export, plus configurable school settings and staff role management.

## Setup Instructions

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure Supabase**
   - Create a new project on [Supabase](https://supabase.com).
   - Open the **SQL Editor** in your Supabase dashboard and run `supabase/migrations/001_initial_schema.sql`.
   - Copy `.env.example` to `.env.local` and fill in your Supabase credentials:
     ```env
     NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
     NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
     SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
     ```

3. **Create First Administrator User**
   - In Supabase Dashboard → **Authentication → Users**, create a user (e.g. `admin@school.edu.np`).
   - In SQL Editor, promote that user to `Administrator`:
     ```sql
     UPDATE public.users SET role = 'Administrator' WHERE email = 'admin@school.edu.np';
     ```

4. **Run Development or Production Server**
   ```bash
   npm run dev
   # or
   npm run build && npm start
   ```
