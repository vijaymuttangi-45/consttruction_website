# BUILDTRACK – Smart Construction Project Management System

### Build Smarter. Manage Better. Deliver Faster.

**Problem Statement:** Construction companies need tools for tracking projects, workers, materials, costs, and schedules.

---

## About the Project

BUILDTRACK is a unified, full-stack construction project management platform designed to simplify and digitize construction operations.

Construction companies often depend on paperwork, spreadsheets, and disconnected tools to manage their projects. BUILDTRACK brings essential construction workflows together in one centralized platform.

Built using **React, TypeScript, Vite, Tailwind CSS, and Supabase**, the application provides a centralized platform for managing projects, workers, materials, suppliers, expenses, schedules, documents, and other construction activities.

Its database architecture uses PostgreSQL functions, triggers, and Row Level Security (RLS) to support connected operations, company-level data isolation, and controlled access.

## Project Objectives

- Digitize construction project management.
- Improve project progress tracking and monitoring.
- Simplify worker assignment and attendance management.
- Manage materials, inventory, and procurement.
- Monitor project expenses and budgets.
- Improve communication and approval workflows.
- Maintain centralized construction records.
- Improve transparency between contractors, teams, and clients.

---

## Key Features and Modules

### 1. Project Management
- Create and manage construction projects.
- Maintain project information and status.
- Monitor project progress.
- Track project timelines and milestones.
- View project-level information.

### 2. Workforce Management
- Manage worker records.
- Assign workers to projects.
- Track workforce availability.
- Manage worker details and responsibilities.

### 3. Attendance Management
- Record worker attendance.
- Monitor daily attendance.
- Maintain attendance history.
- Support workforce monitoring.

### 4. Material and Inventory Management
- Manage construction materials.
- Track available inventory.
- Monitor material consumption.
- Support material transfers and stock updates.
- Maintain material records.

### 5. Supplier Management
- Maintain supplier information.
- Manage supplier records.
- Connect procurement activities with suppliers.

### 6. Procurement and Purchase Orders
- Create purchase orders.
- Track procurement activities.
- Record received goods.
- Connect purchase activities with inventory and expenses.

### 7. Expense and Budget Management
- Record project expenses.
- Monitor project budgets.
- Track financial activities.
- Support budget revision workflows.
- Maintain expense records.

### 8. Task and Schedule Management
- Create and manage project tasks.
- Assign responsibilities.
- Track task progress.
- Monitor project schedules.

### 9. Site Monitoring
- Maintain site reports.
- Track construction activities.
- Support project monitoring.

### 10. Safety Management
- Maintain safety inspection records.
- Track site safety activities.
- Support construction safety monitoring.

### 11. Document Management
- Store project-related documents.
- Organize construction records.
- Support secure document access.

### 12. Advanced Construction Workflows

The application includes interfaces and integration code for advanced workflows such as:

- Requests for Information (RFIs).
- Submittal management.
- Change order management.
- Punch list management.
- Client project access.

These workflows depend on the corresponding database migrations and configuration being installed and verified in the Supabase project.

### 13. Reports and Notifications
- View project-related information.
- Maintain activity history.
- Support notifications.
- Provide visibility into construction operations.

### 14. Authentication and Access Control
- User registration and login.
- Company workspace creation.
- Role-based access control.
- Supabase authentication.
- Database-level Row Level Security.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript |
| Build Tool | Vite |
| Styling | Tailwind CSS |
| Routing | React Router |
| Backend Services | Supabase |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| File Storage | Supabase Storage |
| Realtime | Supabase Realtime |
| Charts | Recharts |
| Forms | React Hook Form, Zod |
| Notifications | Sonner |
| PDF Generation | jsPDF, jsPDF AutoTable |
| Version Control | Git, GitHub |
| Deployment | Vercel |

## System Architecture

BUILDTRACK follows a modern web application architecture.

1. **Frontend:** React and TypeScript provide the user interface.
2. **Application Services:** Supabase JavaScript client connects the frontend to backend services.
3. **Database:** PostgreSQL stores construction and company information.
4. **Authentication:** Supabase Auth manages user authentication.
5. **Security:** Row Level Security controls access to company data.
6. **Storage:** Supabase Storage manages project files and images.
7. **Database Logic:** PostgreSQL functions and triggers support transactional operations.
8. **Deployment:** Vercel hosts the frontend application.

---

## Installation and Setup

### Prerequisites

Install the following before starting:

- Node.js
- npm
- Git
- Visual Studio Code
- Supabase account

### 1. Clone the Repository

```bash
git clone https://github.com/vijaymuttangi-45/consttruction_website.git
```

Navigate into the project directory:

```bash
cd consttruction_website
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Configuration

Configure the required environment variables locally and in your deployment platform before running the application.

**Security Note:**
- Never commit private credentials or `.env.local` to GitHub.
- Never expose the Supabase service-role key in frontend code.
- Keep sensitive credentials secure and use the appropriate environment settings.

---

## Authentication Configuration

In the Supabase Dashboard:

1. Open Authentication.
2. Navigate to URL Configuration.
3. Set the Site URL to your local development URL or production domain.
4. Add the appropriate local and production redirect URLs.

When configured, the application uses its authentication workflow and database trigger to create the relevant user profile and company workspace.

### Optional: Custom SMTP

For production confirmation and password-reset emails, configure a trusted SMTP provider in Supabase Authentication settings.

Keep SMTP credentials inside Supabase settings. Never commit them to the repository.

---

## Storage Configuration

The storage migration provisions the following private buckets:

| Bucket | Purpose |
|---|---|
| `profile-images` | User profile images |
| `project-images` | Construction project images |
| `material-images` | Material images |
| `expense-receipts` | Expense receipt files |
| `project-documents` | Project documents |
| `site-photos` | Construction site photos |

Private documents and images should be accessed through authorized storage policies and short-lived signed URLs.

---

## Local Development

Start the development server:

```bash
npm run dev
```

Open the application in your browser:

```text
http://localhost:5173
```

Register a company account and sign in to access the application.

### Demo Data

If the demo-data functionality is enabled and configured in your database, use **Load Demo Construction Data** from the dashboard or Settings to populate a demonstration environment.

The documented sample dataset includes:

- 3 construction projects.
- 15 workers.
- 10 materials.
- 5 suppliers.
- 10 tasks.
- 10 expenses.
- Purchase orders.
- Attendance records.
- Site reports.
- Safety inspections.

Use demo data in a test environment rather than a live production workspace.

---

## Testing and Build Verification

Run the following commands when the corresponding scripts are configured in `package.json`.

### TypeScript Type Checking

```bash
npm run typecheck
```

### Unit Tests

```bash
npm test
```

### Production Build

```bash
npm run build
```

The production build generates the deployable application in the `dist` directory.

---

## Vercel Deployment

BUILDTRACK is deployed using Vercel.

### Deployment Configuration

| Setting | Value |
|---|---|
| Framework Preset | Vite |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm install` |

### Deployment Steps

1. Push the project to GitHub.
2. Sign in to Vercel.
3. Import the GitHub repository.
4. Select Vite as the Framework Preset.
5. Configure the required deployment environment settings.
6. Deploy the application.

The repository includes `vercel.json` for single-page application routing. This allows application routes to load correctly when users refresh or directly open a route.

---

## Business Overview and Revenue Model

### What is BUILDTRACK?

BUILDTRACK is a web-based construction project management platform intended to bring construction operations into one centralized digital system.

It aims to help contractors, builders, developers, and construction managers improve project visibility and operational efficiency.

### Problems We Aim to Solve

- Manual paperwork and duplicated spreadsheets.
- Difficulty tracking construction progress and schedules.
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
- Construction project managers managing multiple sites.

### Potential Revenue Streams

The following are proposed future business models, not currently implemented payment features.

1. **SaaS Subscriptions:** Monthly or annual subscriptions for companies using BUILDTRACK.
2. **Company-Based Pricing:** Pricing based on company size, users, storage, and enabled features.
3. **Project-Based Pricing:** Pricing based on the number of active construction projects.
4. **Premium Features:** Additional charges for advanced analytics, automation, reports, and integrations.
5. **Enterprise Plans:** Customized services for large construction organizations.
6. **Supplier Marketplace Commission:** Potential commission from future supplier marketplace transactions.
7. **Additional Services:** Paid onboarding, training, implementation assistance, and technical support.

### Illustrative Pricing Plans

These are hypothetical estimates for business planning only. They are not actual prices charged by BUILDTRACK.

| Plan | Proposed Price | Intended Users |
|---|---:|---|
| Starter | ₹999/month | Small contractors |
| Professional | ₹2,999/month | Growing construction companies |
| Business | ₹5,999/month | Companies managing multiple projects |
| Enterprise | Custom pricing | Large construction organizations |

Possible plan inclusions could vary by company size, project count, reporting needs, storage, and support requirements.

**Note:** The application does not currently implement subscription billing or plan-based access enforcement. These are proposed commercial capabilities, not existing entitlements.

### Example Illustrative Revenue

Consider this hypothetical customer mix:

| Plan | Customers | Monthly Price | Monthly Revenue |
|---|---:|---:|---:|
| Starter | 20 | ₹999 | ₹19,980 |
| Professional | 15 | ₹2,999 | ₹44,985 |
| Business | 5 | ₹5,999 | ₹29,995 |
| **Total** | **40** | | **₹94,960** |

**Illustrative monthly gross revenue:** ₹94,960

**Illustrative annual gross revenue:** ₹11,39,520

These are hypothetical calculations, not actual earnings or guaranteed projections. They represent gross revenue before expenses, taxes, payment-processing fees, hosting, support, marketing, and other operating costs.

### Business Growth Strategy

BUILDTRACK could acquire customers through:

- Free trials and product demonstrations.
- Direct partnerships with construction companies.
- Social media and digital marketing.
- Referrals from existing customers.
- Partnerships with construction consultants and suppliers.

A practical growth strategy would begin with small contractors, validate the product with real users, and gradually expand towards larger construction organizations.

### Potential Competitive Advantages

- Centralized construction management platform.
- Role-based access for company teams and project participants.
- Connected project, financial, procurement, and inventory workflows.
- Better visibility into project activity.
- Digital construction records and documentation.
- Improved client communication and transparency.
- Reduced paperwork and disconnected operational processes.

### Current Application vs. Future Commercial Capabilities

The repository contains application modules and Supabase integration code for the construction workflows described above.

Advanced workflows such as RFIs, submittals, punch lists, and client access require their corresponding database schemas and policies to be installed and verified in the target Supabase project.

Subscription checkout, payment processing, plan enforcement, supplier marketplace commissions, and paid enterprise service delivery are not claimed as implemented features.

---

## Security Considerations

BUILDTRACK uses Supabase security features to help protect application data.

- Supabase Authentication for user identity.
- PostgreSQL Row Level Security for data access control.
- Company-scoped access policies.
- Private storage buckets.
- Short-lived signed URLs for private files.
- Database functions for controlled transactional operations.
- Secure environment configuration.

Security policies should be reviewed and tested before production use.

---

## Future Enhancements

Potential future improvements include:

- Mobile-friendly field operations.
- Offline access and synchronization.
- Advanced construction analytics.
- Automated project alerts.
- Enhanced client portals.
- More detailed financial reports.
- Supplier marketplace integration.
- Subscription and payment integration.
- Advanced project forecasting.
- Third-party integrations.

---

## Project Vision

Our vision is to make construction project management smarter, more transparent, and more efficient through a centralized digital platform.

BUILDTRACK aims to reduce manual work, improve coordination, and provide construction teams with better visibility and