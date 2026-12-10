import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Edit, Plus, Search, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useExpenses, useInvalidateAll, useProjects, useSuppliers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { exportToCSV, formatDate, formatINR, formatINRCompact } from '@/utils/formatters';
import { permissions } from '@/utils/permissions';
import type { Expense, ExpenseCategory } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageHeader } from '@/components/common/EmptyState';

const CATEGORIES: ('All' | ExpenseCategory)[] = [
  'All',
  'Labour',
  'Materials',
  'Equipment',
  'Transportation',
  'Contractor Payments',
  'Electricity',
  'Maintenance',
  'Miscellaneous',
];
const COLORS = ['#0f2042', '#f97316', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#64748b'];

export function ExpensesPage() {
  const navigate = useNavigate();
  const { activeCompany, activeRole, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: expenses = [] } = useExpenses();
  const { data: projects = [] } = useProjects();
  const { data: suppliers = [] } = useSuppliers();

  const [tab, setTab] = useState<'overview' | 'records' | 'variance'>('overview');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>('All');
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const canManage = permissions.canManageBudgetsAndExpenses(activeRole);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (projectFilter !== 'All' && e.project_id !== projectFilter) return false;
      if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
      if (!q) return true;
      return `${e.expense_code} ${e.description} ${e.category} ${e.project?.name || ''}`.toLowerCase().includes(q);
    });
  }, [expenses, search, projectFilter, categoryFilter]);

  const totals = useMemo(() => {
    const totalBudget = projects.reduce((s, p) => s + Number(p.total_budget), 0);
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const remainingBudget = totalBudget - totalExpenses;
    const utilization = totalBudget > 0 ? (totalExpenses / totalBudget) * 100 : 0;
    const outstandingPayables = suppliers.reduce((s, sup) => s + Number(sup.outstanding_balance), 0);
    const overruns = projects.filter((p) => p.actual_expenses > p.total_budget).length;
    return { totalBudget, totalExpenses, remainingBudget, utilization, outstandingPayables, overruns };
  }, [projects, expenses, suppliers]);

  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach((e) => map.set(e.category, (map.get(e.category) || 0) + Number(e.amount)));
    return Array.from(map.entries()).map(([name, value]) => ({ name, value: Math.max(0, value) }));
  }, [expenses]);

  const handleExportCSV = () => {
    exportToCSV(
      'buildtrack-expenses.csv',
      ['Code', 'Date', 'Project', 'Category', 'Description', 'Payment Method', 'Amount (INR)', 'Source PO'],
      filtered.map((e) => [
        e.expense_code,
        e.expense_date,
        e.project?.name || '',
        e.category,
        e.description,
        e.payment_method,
        e.amount,
        e.purchase_order?.po_number || 'Direct',
      ])
    );
    toast.success('Exported expenses CSV.');
  };

  const handleDelete = async () => {
    if (!deleteTarget || !activeCompany) return;
    try {
      await buildtrackService.deleteExpense(deleteTarget.id, activeCompany.id, deleteTarget.expense_code, user?.id, profile?.full_name);
      await invalidateAll();
      toast.success(`Deleted expense ${deleteTarget.expense_code}.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Budget & Expense Management"
        subtitle="Single-source-of-truth INR accounting linked directly to goods receipts, payroll runs, and project budgets."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={handleExportCSV}>
              Export CSV
            </Button>
            {canManage && (
              <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/expenses/new')}>
                Add Expense
              </Button>
            )}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Approved Budget</p>
          <p className="mt-1 text-xl font-extrabold">{formatINRCompact(totals.totalBudget)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Total Expenses</p>
          <p className="mt-1 text-xl font-extrabold text-accent-600">{formatINRCompact(totals.totalExpenses)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Remaining Budget</p>
          <p className={`mt-1 text-xl font-extrabold ${totals.remainingBudget < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {formatINRCompact(totals.remainingBudget)}
          </p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Budget Utilization</p>
          <p className="mt-1 text-xl font-extrabold">{totals.utilization.toFixed(1)}%</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Supplier Payables</p>
          <p className="mt-1 text-xl font-extrabold text-rose-600">{formatINRCompact(totals.outstandingPayables)}</p>
        </div>
      </div>

      <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[
          { id: 'overview', label: 'Financial Overview' },
          { id: 'records', label: `Expense Records (${filtered.length})` },
          { id: 'variance', label: 'Project Budget Variance' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.id ? 'bg-navy-900 text-white dark:bg-accent-500' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="bt-card p-5">
            <h3 className="text-base font-bold">Category-wise Expenses (₹)</h3>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={95} label>
                    {categoryData.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bt-card p-5">
            <h3 className="text-base font-bold">Project-wise Expenditure vs Approved Budget</h3>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projects.map((p) => ({ name: p.project_code, Budget: p.total_budget, Actual: p.actual_expenses }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis tickFormatter={(v) => formatINRCompact(v)} />
                  <Tooltip formatter={(val: number) => formatINR(val)} />
                  <Bar dataKey="Budget" fill="#0f2042" />
                  <Bar dataKey="Actual" fill="#f97316" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'records' && (
        <>
          <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search expenses..." className="bt-input pl-9" />
            </div>
            <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="bt-input sm:w-52">
              <option value="All">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as 'All' | ExpenseCategory)} className="bt-input sm:w-48">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>Category: {c}</option>
              ))}
            </select>
          </div>

          <div className="bt-card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3">Code & Date</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description & Source</th>
                  <th className="px-4 py-3">Amount (₹)</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((e) => (
                  <tr key={e.id} onClick={() => navigate(`/expenses/${e.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-bold">{e.expense_code}</p>
                      <p className="text-xs text-slate-500">{formatDate(e.expense_date)}</p>
                    </td>
                    <td className="px-4 py-3">{e.project?.name}</td>
                    <td className="px-4 py-3"><Badge>{e.category}</Badge></td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{e.description}</p>
                      <p className="text-xs text-slate-500">
                        {e.payment_method} {e.purchase_order ? `• Linked: ${e.purchase_order.po_number}` : ''} {e.is_reversal ? '• Reversal Entry' : ''}
                      </p>
                    </td>
                    <td className={`px-4 py-3 font-extrabold ${e.amount < 0 ? 'text-emerald-600' : 'text-navy-900 dark:text-white'}`}>
                      {formatINR(e.amount)}
                    </td>
                    <td className="px-4 py-3 text-right" onClick={(ev) => ev.stopPropagation()}>
                      {canManage && !e.goods_receipt_id && !e.is_reversal && (
                        <div className="inline-flex gap-1">
                          <button type="button" onClick={() => navigate(`/expenses/${e.id}/edit`)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                            <Edit className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => setDeleteTarget(e)} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'variance' && (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Approved Budget</th>
                <th className="px-4 py-3">Actual Expenses</th>
                <th className="px-4 py-3">Remaining Variance</th>
                <th className="px-4 py-3">Utilization %</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {projects.map((p) => {
                const rem = p.total_budget - p.actual_expenses;
                const util = p.total_budget > 0 ? (p.actual_expenses / p.total_budget) * 100 : 0;
                return (
                  <tr key={p.id} onClick={() => navigate(`/projects/${p.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-semibold">{p.name}</td>
                    <td className="px-4 py-3">{formatINR(p.total_budget)}</td>
                    <td className="px-4 py-3 font-bold">{formatINR(p.actual_expenses)}</td>
                    <td className={`px-4 py-3 font-bold ${rem < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{formatINR(rem)}</td>
                    <td className="px-4 py-3">{util.toFixed(1)}%</td>
                    <td className="px-4 py-3">
                      <Badge tone={rem < 0 ? 'red' : util > 85 ? 'amber' : 'green'}>
                        {rem < 0 ? 'Overrun' : util > 85 ? 'Near Limit' : 'Within Budget'}
                      </Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Expense Record"
        description={`Delete ${deleteTarget?.expense_code}? Project actual expenses will recalculate automatically.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
