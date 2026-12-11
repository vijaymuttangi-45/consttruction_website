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

## 11. Business Overview and Revenue Model

### What is BUILDTRACK?

BUILDTRACK is a web-based Smart Construction Project Management System intended to bring construction operations into one centralized platform. Its application includes modules for projects, workers, attendance, materials and inventory, procurement, suppliers, expenses and budgets, tasks and schedules, site monitoring, safety, documents, RFIs, submittals, change orders, punch lists, client access, reports, notifications, and activity history.

Construction teams often rely on paperwork and disconnected spreadsheets. BUILDTRACK is designed to help address:

- Manual paperwork and duplicated spreadsheets.
- Difficulty tracking site progress, schedules, and responsibilities.
- Poor worker assignment and attendance visibility.
- Material wastage and inventory mismanagement.
- Uncontrolled project expenses and budget overruns.
- Delayed communication, reviews, and approvals.
- Limited transparency between contractors and clients.

### Target Customers

Potential customers include:

- Small and medium construction companies.
- Independent contractors and builders.
- Real estate developers.
- Large construction companies.
- Infrastructure and civil engineering companies.
- Construction project managers managing work across teams or sites.

### Potential Revenue Streams

The following are possible future business models; they are not currently enabled payment features.

1. **SaaS subscriptions:** Companies could pay monthly or annually for access to BUILDTRACK.
2. **Company-based pricing:** Plans could vary by company size, number of users, storage needs, and enabled features.
3. **Project-based pricing:** Pricing could be tied to the number of active construction projects managed in the platform.
4. **Premium features:** Additional fees could cover advanced analytics, custom reports, workflow automation, additional storage, or third-party integrations.
5. **Enterprise plans:** Larger organizations could purchase customized access, onboarding, support, integrations, and organization-specific configuration.
6. **Supplier marketplace commission:** A future supplier marketplace could generate commission from purchases initiated through the platform.
7. **Additional services:** Paid onboarding, training, implementation assistance, and technical support could supplement subscription revenue.

### Illustrative Pricing Plans

These are hypothetical estimates for business planning only. They are **not actual prices charged by BUILDTRACK**.

| Plan | Proposed price | Intended users | Possible inclusions |
| --- | ---: | --- | --- |
| Starter | ₹999/month | Small contractors | Essential project, worker, attendance, material, and expense tracking for a small operation. |
| Professional | ₹2,999/month | Growing construction companies | Core workflows for growing teams, including procurement, scheduling, documents, and project-level budget visibility. |
| Business | ₹5,999/month | Companies managing multiple projects | Broader multi-project oversight, expanded reporting, analytics, client visibility, and workflow automation as those commercial entitlements are developed. |
| Enterprise | Custom pricing | Large construction organizations | A tailored package that could include organization-wide access, onboarding, support, integrations, and agreed service arrangements. |

The application does **not** currently implement subscription billing or plan-based access enforcement. Any feature limits or package inclusions above are proposals, not existing commercial entitlements.

### Example Illustrative Revenue

For illustration, consider this hypothetical customer mix:

- 20 Starter customers × ₹999 = **₹19,980/month**
- 15 Professional customers × ₹2,999 = **₹44,985/month**
- 5 Business customers × ₹5,999 = **₹29,995/month**

**Total illustrative monthly gross revenue: ₹94,960**

**Illustrative annual gross revenue: ₹11,39,520**

These are hypothetical calculations, not actual earnings, current revenue, or guaranteed projections. They are gross figures before expenses, taxes, payment-processing fees, hosting, support, sales, and other operating costs.

### Business Growth Strategy

BUILDTRACK could acquire early customers through free trials and product demonstrations, direct partnerships with construction companies, social media and digital marketing, referrals from existing customers, and partnerships with construction consultants and suppliers. A practical expansion path would start with small contractors, validate workflows and support needs, then add stronger administration, integrations, and enterprise support as larger construction businesses adopt the platform.

### Potential Competitive Advantages

BUILDTRACK's potential differentiation includes:

- One centralized platform for multiple construction workflows.
- Role-based access for company teams and project participants.
- More timely visibility into project activity and status.
- Connected financial, procurement, and material tracking.
- Client-facing transparency and communication.
- Digital construction records and documentation.
- Less paperwork and fewer operational hand-offs between disconnected tools.

### Current Application vs. Future Commercial Capabilities

The repository contains application modules and Supabase integration code for the construction workflows listed above. The advanced workflows (including RFIs, submittals, punch lists, and client access) also depend on the corresponding database schema being installed and verified in the target Supabase project; their presence in the interface alone does not establish that they are production-ready.

Subscription checkout, payment processing, plan enforcement, supplier marketplace commissions, and paid enterprise service delivery are **not claimed as implemented**. They would require additional product development, payment and billing integrations, operational processes, and appropriate customer agreements before BUILDTRACK could charge for them.
