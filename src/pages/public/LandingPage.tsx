import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  HardHat,
  IndianRupee,
  Layers,
  Mail,
  MapPin,
  Moon,
  Package,
  Phone,
  ShieldCheck,
  Sun,
  Truck,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '@/components/common/Logo';
import { Button } from '@/components/common/Button';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';

export function LandingPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { session } = useAuth();
  const [contactForm, setContactForm] = useState({ name: '', email: '', company: '', message: '' });

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim() || !contactForm.message.trim()) {
      toast.error('Please fill in your name, email, and message.');
      return;
    }
    toast.success('Thank you! Your inquiry has been recorded for the BUILDTRACK Team C3-15.');
    setContactForm({ name: '', email: '', company: '', message: '' });
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* 1. Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="focus:outline-none">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-semibold text-slate-600 dark:text-slate-300 md:flex">
            <button type="button" onClick={() => scrollToSection('about')} className="hover:text-navy-900 dark:hover:text-white">
              About
            </button>
            <button type="button" onClick={() => scrollToSection('features')} className="hover:text-navy-900 dark:hover:text-white">
              Features
            </button>
            <button type="button" onClick={() => scrollToSection('analytics')} className="hover:text-navy-900 dark:hover:text-white">
              Analytics
            </button>
            <button type="button" onClick={() => scrollToSection('contact')} className="hover:text-navy-900 dark:hover:text-white">
              Contact
            </button>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-amber-400" />}
            </button>
            {session ? (
              <Button variant="accent" onClick={() => navigate('/dashboard')}>
                Open Dashboard
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => navigate('/login')}>
                  Login
                </Button>
                <Button variant="accent" onClick={() => navigate('/register')}>
                  Get Started
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* 3. Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-slate-900 py-20 text-white sm:py-28">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.18),transparent_45%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-accent-300">
              <HardHat className="h-3.5 w-3.5" />
              Build Smarter. Manage Better. Deliver Faster.
            </div>
            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
              Manage Every Construction Project in One Place.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-300">
              BuildTrack simplifies construction operations by bringing projects, workers, materials, expenses and schedules into one intelligent platform.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Button variant="accent" size="lg" onClick={() => navigate('/register')} icon={<ArrowRight className="h-4 w-4" />}>
                Get Started
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => navigate('/login')}
                className="bg-white/10 text-white hover:bg-white/20 dark:bg-white/10"
              >
                Login
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => scrollToSection('features')}
                className="border-white/25 bg-transparent text-white hover:bg-white/10"
              >
                Explore Features
              </Button>
            </div>
            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-white/10 pt-8 sm:max-w-lg">
              <div>
                <p className="text-2xl font-extrabold text-white">26</p>
                <p className="text-xs text-slate-400">Integrated DB Tables</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-accent-400">100%</p>
                <p className="text-xs text-slate-400">Real-Time Module Sync</p>
              </div>
              <div>
                <p className="text-2xl font-extrabold text-white">INR ₹</p>
                <p className="text-xs text-slate-400">Auditable Accounting</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-accent-300">Live Sync Architecture</p>
                  <p className="mt-0.5 text-lg font-bold text-white">Single Source of Truth</p>
                </div>
                <span className="rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                  PostgreSQL Atomic
                </span>
              </div>
              <div className="mt-5 space-y-3.5 text-sm">
                {[
                  { title: 'Goods Receipt → Inventory + Expense', desc: 'Receiving cement automatically updates stock, supplier payable, project spend & dashboard.' },
                  { title: 'Attendance → Payroll Control', desc: 'Daily muster rolls link to one-time wage runs with duplicate prevention.' },
                  { title: 'Task Weights → Project Progress', desc: 'Completing weighted tasks or milestones recalculates live project progress.' },
                  { title: 'Transparent Project Health Score', desc: 'Real-time rules evaluate Budget, Schedule, Progress, Inventory & Safety.' },
                ].map((item) => (
                  <div key={item.title} className="flex items-start gap-3 rounded-xl bg-white/5 p-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />
                    <div>
                      <p className="font-semibold text-white">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-300">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. About Section */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-accent-600">About BUILDTRACK</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy-900 dark:text-white">
              Built for Modern Construction Companies
            </h2>
            <p className="mt-4 text-base leading-relaxed text-slate-600 dark:text-slate-300">
              Construction teams often juggle disconnected spreadsheets for attendance, paper registers for cement deliveries, and delayed accounting reports. BUILDTRACK unifies every site operation into a centralized PostgreSQL & Supabase platform where every action updates budgets, stock, schedules, and audit logs automatically.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-4">
              <div className="bt-card p-4">
                <ShieldCheck className="h-6 w-6 text-navy-700 dark:text-accent-400" />
                <p className="mt-2 font-bold text-navy-900 dark:text-white">Role-Based RLS</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Admin, Project Manager, Site Engineer & Supervisor access enforced at database level.
                </p>
              </div>
              <div className="bt-card p-4">
                <Layers className="h-6 w-6 text-accent-600" />
                <p className="mt-2 font-bold text-navy-900 dark:text-white">Zero Double Counting</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Idempotent goods receipts, reversal entries, and separate supplier payment tracking.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="bt-card p-5">
              <Building2 className="h-7 w-7 text-navy-700 dark:text-accent-400" />
              <h3 className="mt-3 text-base font-bold">Multi-Project Control</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Compare residential, commercial, and corporate sites side-by-side with live health indicators.
              </p>
            </div>
            <div className="bt-card p-5">
              <Truck className="h-7 w-7 text-accent-600" />
              <h3 className="mt-3 text-base font-bold">End-to-End Procurement</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Material requests to PO approval, partial goods receipt, and supplier balance reconciliation.
              </p>
            </div>
            <div className="bt-card p-5">
              <ClipboardCheck className="h-7 w-7 text-emerald-600" />
              <h3 className="mt-3 text-base font-bold">Daily Site & Safety</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Site progress photos, safety inspections, incident logs, and corrective action tracking.
              </p>
            </div>
            <div className="bt-card p-5">
              <BarChart3 className="h-7 w-7 text-sky-600" />
              <h3 className="mt-3 text-base font-bold">Instant PDF & CSV</h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Generate 10 real-time operational and financial reports in PDF, CSV, or print-ready views.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5-9. Features & Module Overviews */}
      <section id="features" className="border-y border-slate-200 bg-slate-50 py-20 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-accent-600">Platform Capabilities</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-navy-900 dark:text-white">
              Four Pillars of Construction Intelligence
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {/* 6. Project Management Overview */}
            <div className="bt-card p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white">
                  <Building2 className="h-5 w-5 text-accent-400" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-navy-900 dark:text-white">Project Management Overview</h3>
                  <p className="text-xs text-slate-500">12-Tab Project Command Center & Comparison</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                Track milestones, Kanban tasks, Gantt timelines, site photos, safety observations, documents, and budget revisions per project with transparent health scoring.
              </p>
            </div>

            {/* 7. Worker Management Overview */}
            <div className="bt-card p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-600 text-white">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-navy-900 dark:text-white">Worker & Attendance Overview</h3>
                  <p className="text-xs text-slate-500">Workforce Directory, Transfers & Daily Muster</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                Manage engineers, masons, electricians, and supervisors. Mark Present, Half Day, or Absent with duplicate-date guards and single-run payroll expense posting.
              </p>
            </div>

            {/* 8. Material Management Overview */}
            <div className="bt-card p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-500 text-white">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-navy-900 dark:text-white">Material & Procurement Overview</h3>
                  <p className="text-xs text-slate-500">Inventory Valuation, POs & Partial Deliveries</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                Receive goods against approved Purchase Orders with automatic stock ledger updates, low-stock alerts, inter-site transfers, and strict negative-stock protection.
              </p>
            </div>

            {/* 9. Financial Management Overview */}
            <div className="bt-card p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
                  <IndianRupee className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-navy-900 dark:text-white">Financial Management Overview</h3>
                  <p className="text-xs text-slate-500">INR Budgets, Variance & Supplier Payables</p>
                </div>
              </div>
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                Monitor approved budgets, actual expenses recognized at goods receipt, supplier payments tracked separately, budget overruns, and auditable reversal trails.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 10. Analytics Preview */}
      <section id="analytics" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="bt-card overflow-hidden bg-gradient-to-br from-navy-900 to-navy-950 p-8 text-white sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="text-xs font-bold uppercase tracking-widest text-accent-400">Analytics Preview</p>
              <h2 className="mt-2 text-3xl font-extrabold">Real-Time Executive Visibility</h2>
              <p className="mt-3 text-sm text-slate-300">
                Every dashboard KPI, budget vs. actual chart, attendance trend, material consumption chart, and health indicator is computed directly from PostgreSQL records.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button variant="accent" onClick={() => navigate('/register')}>
                  Create Free Company Workspace
                </Button>
                <Button variant="outline" onClick={() => navigate('/login')} className="border-white/25 text-white hover:bg-white/10">
                  Sign In to Demo
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:w-[420px]">
              {[
                { label: 'Budget Utilization', val: 'Live %', icon: <IndianRupee className="h-4 w-4 text-accent-400" /> },
                { label: 'Site Attendance', val: 'Daily', icon: <CalendarCheck className="h-4 w-4 text-emerald-400" /> },
                { label: 'Low Stock Alerts', val: 'Auto', icon: <Package className="h-4 w-4 text-amber-400" /> },
                { label: 'Health Score', val: '5-Factor', icon: <ShieldCheck className="h-4 w-4 text-sky-400" /> },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between">
                    {stat.icon}
                    <span className="text-xs font-bold text-slate-300">{stat.val}</span>
                  </div>
                  <p className="mt-3 text-sm font-semibold text-white">{stat.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 11. Contact Section */}
      <section id="contact" className="border-t border-slate-200 bg-slate-50 py-20 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-accent-600">Contact Team C3-15</p>
            <h2 className="mt-2 text-3xl font-extrabold text-navy-900 dark:text-white">Get in Touch with BUILDTRACK</h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
              Questions about deploying BUILDTRACK for your construction sites or evaluating the hackathon architecture? Send us a message.
            </p>
            <div className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-accent-500" />
                <span>team.c315@buildtrack.in</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-accent-500" />
                <span>+91 80 4123 9000</span>
              </div>
              <div className="flex items-center gap-3">
                <MapPin className="h-4 w-4 text-accent-500" />
                <span>Bengaluru • Hyderabad • Pune, India</span>
              </div>
            </div>
          </div>

          <form onSubmit={handleContactSubmit} className="bt-card space-y-4 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="bt-label">Your Name</label>
                <input
                  type="text"
                  value={contactForm.name}
                  onChange={(e) => setContactForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Vijay Kumar"
                  className="bt-input"
                  required
                />
              </div>
              <div>
                <label className="bt-label">Email Address</label>
                <input
                  type="email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="vijay@company.in"
                  className="bt-input"
                  required
                />
              </div>
            </div>
            <div>
              <label className="bt-label">Construction Company</label>
              <input
                type="text"
                value={contactForm.company}
                onChange={(e) => setContactForm((f) => ({ ...f, company: e.target.value }))}
                placeholder="Apex Infra Developers"
                className="bt-input"
              />
            </div>
            <div>
              <label className="bt-label">Message</label>
              <textarea
                rows={3}
                value={contactForm.message}
                onChange={(e) => setContactForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="Tell us about your project sites..."
                className="bt-input"
                required
              />
            </div>
            <Button type="submit" variant="primary" className="w-full">
              Send Message
            </Button>
          </form>
        </div>
      </section>

      {/* 12. Footer */}
      <footer className="border-t border-slate-200 bg-navy-950 py-10 text-slate-400 dark:border-slate-800">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <Logo light size="sm" />
          <p className="text-xs">
            © {new Date().getFullYear()} BUILDTRACK — Smart Construction Project Management System (Team C3-15).
          </p>
          <div className="flex items-center gap-5 text-xs font-medium">
            <button type="button" onClick={() => scrollToSection('features')} className="hover:text-white">
              Features
            </button>
            <Link to="/login" className="hover:text-white">
              Login
            </Link>
            <Link to="/register" className="hover:text-white">
              Register
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
