# BUILDTRACK — Smart Construction Project Management System

> **Tagline:** *"Build Smarter. Manage Better. Deliver Faster."*
> **Hackathon Team:** C3-15
> **Problem Statement:** *"Construction companies need tools for tracking projects, workers, materials, costs, and schedules."*

BUILDTRACK is a unified, full-stack construction operations platform built with **React, TypeScript, Vite, Tailwind CSS, and Supabase (PostgreSQL, Auth, Storage, Realtime)**. Every module shares a centralized database with atomic PostgreSQL RPCs and triggers so operations in one module automatically reflect across budgets, inventory, suppliers, schedules, dashboards, reports, notifications, and immutable audit logs.

---

## 1. Installation

```bash
git clone <your-repo-url>
cd CONSTRUCTION
npm install
```

## 2. Dependencies

- **Frontend:** `react`, `react-dom`, `react-router-dom`, `tailwindcss`, `lucide-react`, `recharts`, `react-hook-form`, `@hookform/resolvers`, `zod`, `date-fns`, `jspdf`, `jspdf-autotable`, `sonner`, `@tanstack/react-table`, `@tanstack/react-query`
- **Backend / Database:** `@supabase/supabase-js` (PostgreSQL, Auth, Storage, Realtime)
- **Tooling & Testing:** `vite`, `typescript`, `vitest`

## 3. Environment Variables

Copy `.env.example` to `.env.local`:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
VITE_APP_URL=http://localhost:5173
```

> **Security Note:** Never expose `SUPABASE_SERVICE_ROLE_KEY` in frontend code or `.env` variables prefixed with `VITE_`.

## 4. Supabase Setup

1. Create a new project in [Supabase](https://supabase.com).
2. Copy your Project URL and publishable key into `.env.local`.
3. Enable **Realtime** replication on your company-scoped tables in Supabase Dashboard → Database → Publications (`supabase_realtime`).

## 5. Database Migrations

Run the SQL migrations in order inside the **Supabase SQL Editor** (or via `supabase db push`):

1. `supabase/migrations/001_schema.sql` — Creates all 26 normalized PostgreSQL tables, indexes, and `updated_at` triggers.
2. `supabase/migrations/002_rls.sql` — Enables Row Level Security (RLS) across all 26 tables and enforces role-based policies (`admin`, `project_manager`, `site_engineer`, `supervisor`) plus immutable `audit_logs`.
3. `supabase/migrations/003_rpcs_and_triggers.sql` — Installs transactional RPCs (`receive_purchase_order_goods`, `reverse_purchase_order`, `consume_or_transfer_material`, `record_supplier_payment`, `assign_worker_to_project`, `process_attendance_payroll`, `revise_project_budget`, `seed_indian_demo_data`) and automatic expense/progress recalculation triggers.
4. `supabase/migrations/004_storage.sql` — Creates the 6 private storage buckets and company-isolated storage policies.
5. `supabase/migrations/005_security_hardening.sql` — Prevents self-assigned company roles, restricts direct execution of the project-progress recalculation function to its trigger path, and protects projects with linked financial/inventory history from cascading deletion.

## 6. Authentication Setup

1. In Supabase Dashboard → **Authentication → URL Configuration**:
   - Set **Site URL** to `http://localhost:5173` (or your Vercel production URL).
   - Add **Redirect URLs**:
     - `http://localhost:5173/**`
     - `https://your-vercel-app.vercel.app/**`
2. When a user registers via `/register`, the `on_auth_user_created` database trigger automatically creates their `profiles` row, `companies` workspace, and `company_members` record with the `admin` role.
3. To send production confirmation and password-reset emails through Gmail, configure **Authentication → SMTP Settings** in Supabase:
   - Enable custom SMTP.
   - Host: `smtp.gmail.com`
   - Port: `587` (STARTTLS)
   - Username and sender email: your authorized Gmail address.
   - Password: the account owner's Gmail App Password; keep it in Supabase Dashboard and never place it in this repository.
   - Sender name: `BUILDTRACK`

## 7. Storage Configuration

`004_storage.sql` provisions 6 private buckets:
- `profile-images`
- `project-images`
- `material-images`
- `expense-receipts`
- `project-documents`
- `site-photos`

All private documents and photos are accessed through short-lived **Signed URLs** (`supabase.storage.from(...).createSignedUrl(...)`).

## 8. Local Development

```bash
npm run dev
```

Open `http://localhost:5173`, register a company account, and click **Load Demo Construction Data** on the dashboard (or in Settings) to seed the realistic Indian construction demonstration dataset (3 projects, 15 workers, 10 materials, 5 suppliers, 10 tasks, 10 expenses, POs, attendance, site reports, and safety inspections).

## 9. Testing

Run TypeScript typechecking, unit tests, and production build verification:

```bash
npm run typecheck
npm test
npm run build
```

## 10. Vercel Deployment

1. Push the repository to GitHub.
2. Import the repository in **Vercel** (`Framework Preset: Vite`).
3. Configure Environment Variables in Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_APP_URL` (your Vercel domain)
4. `vercel.json` is already configured to rewrite all routes to `/index.html` so React Router deep links (e.g. `/projects/:projectId`) work cleanly on refresh.
5. Add your Vercel domain to Supabase **Authentication → Redirect URLs**.
