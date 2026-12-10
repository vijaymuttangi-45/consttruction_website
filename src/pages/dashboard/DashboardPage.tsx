import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarCheck,
  CheckCircle2,
  CheckSquare,
  Clock,
  Database,
  FolderKanban,
  IndianRupee,
  Package,
  Plus,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  useAttendance,
  useAuditLogs,
  useExpenses,
  useInvalidateAll,
  useMaterials,
  useMaterialTransactions,
  useNotifications,
  useProjects,
  usePurchaseOrders,
  useSafetyIncidents,
  useSafetyInspections,
  useSiteReports,
  useTasks,
  useWorkers,
} from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, formatINR, formatINRCompact, isTaskOverdue } from '@/utils/formatters';
import { computeProjectHealth } from '@/utils/healthScore';
import { StatCard } from '@/components/common/StatCard';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

const CHART_COLORS = ['#0f2042', '#f97316', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444'];

export function DashboardPage() {
  const navigate = useNavigate();
  const { activeCompany } = useAuth();
  const invalidateAll = useInvalidateAll();
  const [seeding, setSeeding] = useState(false);

  const { data: projects = [], isLoading: loadingProjects } = useProjects();
  const { data: workers = [] } = useWorkers();
  const { data: attendance = [] } = useAttendance();
  const { data: materials = [] } = useMaterials();
  const { data: materialTx = [] } = useMaterialTransactions();
  const { data: purchases = [] } = usePurchaseOrders();
  const { data: expenses = [] } = useExpenses();
  const { data: tasks = [] } = useTasks();
  const { data: inspections = [] } = useSafetyInspections();
  const { data: incidents = [] } = useSafetyIncidents();
  const { data: notifications = [] } = useNotifications();
  const { data: auditLogs = [] } = useAuditLogs();
  const { data: siteReports = [] } = useSiteReports();

  const today = new Date().toISOString().slice(0, 10);

  const stats = useMemo(() => {
    const totalProjects = projects.length;
    const activeProjects = projects.filter((p) => p.status === 'In Progress').length;
    const completedProjects = projects.filter((p) => p.status === 'Completed').length;
    const delayedProjects = projects.filter((p) => p.status === 'Delayed').length;

    const totalWorkers = workers.length;
    const workersPresentToday = new Set(
      attendance
        .filter((a) => a.attendance_date === today && (a.status === 'Present' || a.status === 'Half Day'))
        .map((a) => a.worker_id)
    ).size;

    const totalMaterials = materials.length;
    const lowStockItems = materials.filter((m) => m.quantity <= m.minimum_stock).length;

    const totalBudget = projects.reduce((sum, p) => sum + Number(p.total_budget || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const remainingBudget = totalBudget - totalExpenses;
    const pendingTasks = tasks.filter((t) => t.status !== 'Completed').length;

    return {
      totalProjects,
      activeProjects,
      completedProjects,
      delayedProjects,
      totalWorkers,
      workersPresentToday,
      totalMaterials,
      lowStockItems,
      totalBudget,
      totalExpenses,
      remainingBudget,
      pendingTasks,
    };
  }, [projects, workers, attendance, materials, expenses, tasks, today]);

  // Chart 1: Project Completion
  const projectCompletionData = useMemo(
    () =>
      projects.map((p) => ({
        name: p.name.length > 18 ? p.name.slice(0, 18) + '…' : p.name,
        progress: Number(p.progress_percentage),
      })),
    [projects]
  );

  // Chart 2: Monthly Expenses
  const monthlyExpensesData = useMemo(() => {
    const map = new Map<string, number>();
    expenses.forEach((e) => {
      const m = e.expense_date.slice(0, 7);
      map.set(m, (map.get(m) || 0) + Number(e.amount));
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amount]) => ({ month, amount }));
  }, [expenses]);

  // Chart 3: Budget vs Actual Expenses
  const budgetVsActualData = useMemo(
    () =>
      projects.map((p) => ({
        name: p.project_code,
        Budget: Number(p.total_budget),
        Actual: Number(p.actual_expenses),
      })),
    [projects]
  );

  // Chart 4: Worker Attendance by Date
  const attendanceChartData = useMemo(() => {
    const map = new Map<string, { date: string; Present: number; 'Half Day': number; Absent: number }>();
    attendance.forEach((a) => {
      const entry = map.get(a.attendance_date) || {
        date: formatDate(a.attendance_date, 'dd MMM'),
        Present: 0,
        'Half Day': 0,
        Absent: 0,
      };
      entry[a.status] += 1;
      map.set(a.attendance_date, entry);
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([, v]) => v);
  }, [attendance]);

  // Chart 5: Material Consumption by Category
  const materialConsumptionData = useMemo(() => {
    const map = new Map<string, number>();
    materialTx
      .filter((tx) => tx.transaction_type === 'Consumption')
      .forEach((tx) => {
        const cat = tx.material?.category || 'Other';
        map.set(cat, (map.get(cat) || 0) + Number(tx.total_cost || 0));
      });
    if (map.size === 0) {
      // Fall back to stock valuation by category when no consumption logged yet
      materials.forEach((m) => {
        map.set(m.category, (map.get(m.category) || 0) + Number(m.stock_value || 0));
      });
    }
    return Array.from(map.entries()).map(([category, value]) => ({ category, value }));
  }, [materialTx, materials]);

  // Chart 6: Project Status Distribution
  const statusDistributionData = useMemo(() => {
    const counts = new Map<string, number>();
    projects.forEach((p) => counts.set(p.status, (counts.get(p.status) || 0) + 1));
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [projects]);

  // Chart 7: Monthly Procurement
  const monthlyProcurementData = useMemo(() => {
    const map = new Map<string, number>();
    purchases
      .filter((po) => po.status !== 'Cancelled')
      .forEach((po) => {
        const m = po.order_date.slice(0, 7);
        map.set(m, (map.get(m) || 0) + Number(po.total_amount));
      });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amount]) => ({ month, amount }));
  }, [purchases]);

  // Chart 8: Project Performance Comparison (Progress vs Budget Utilization vs Health)
  const performanceComparisonData = useMemo(
    () =>
      projects.map((p) => {
        const util = p.total_budget > 0 ? Math.round((p.actual_expenses / p.total_budget) * 100) : 0;
        const health = computeProjectHealth(p, tasks, materials, inspections, incidents);
        return {
          name: p.project_code,
          Progress: Math.round(p.progress_percentage),
          BudgetUsed: util,
          HealthScore: health.overallScore,
        };
      }),
    [projects, tasks, materials, inspections, incidents]
  );

  const overdueTasks = useMemo(
    () => tasks.filter((t) => t.status === 'Overdue' || isTaskOverdue(t.due_date, t.status)),
    [tasks]
  );
  const upcomingDeadlines = useMemo(
    () =>
      tasks
        .filter((t) => t.status !== 'Completed' && t.due_date >= today)
        .slice(0, 5),
    [tasks, today]
  );
  const lowStockList = useMemo(
    () => materials.filter((m) => m.quantity <= m.minimum_stock),
    [materials]
  );

  const handleLoadDemo = async () => {
    if (!activeCompany) return;
    setSeeding(true);
    try {
      const inserted = await buildtrackService.seedIndianDemoData(activeCompany.id);
      if (inserted) {
        toast.success('Indian construction demo data loaded across all modules!');
        await invalidateAll();
      } else {
        toast.info('Your workspace already has project data.');
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Operations Dashboard"
        subtitle={`Live synchronized metrics for ${activeCompany?.name || 'your company'}`}
        actions={
          projects.length === 0 && !loadingProjects ? (
            <Button variant="accent" icon={<Database className="h-4 w-4" />} loading={seeding} onClick={handleLoadDemo}>
              Load Demo Construction Data
            </Button>
          ) : (
            <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/projects/new')}>
              New Project
            </Button>
          )
        }
      />

      {/* Quick Actions */}
      <div className="bt-card p-4">
        <p className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">Quick Actions</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="primary" icon={<FolderKanban className="h-3.5 w-3.5" />} onClick={() => navigate('/projects/new')}>
            Create Project
          </Button>
          <Button size="sm" variant="outline" icon={<Users className="h-3.5 w-3.5" />} onClick={() => navigate('/workers/new')}>
            Add Worker
          </Button>
          <Button size="sm" variant="outline" icon={<CalendarCheck className="h-3.5 w-3.5" />} onClick={() => navigate('/attendance')}>
            Mark Attendance
          </Button>
          <Button size="sm" variant="outline" icon={<Package className="h-3.5 w-3.5" />} onClick={() => navigate('/materials/new')}>
            Add Material
          </Button>
          <Button size="sm" variant="outline" icon={<ShoppingCart className="h-3.5 w-3.5" />} onClick={() => navigate('/procurement')}>
            Create Purchase
          </Button>
          <Button size="sm" variant="outline" icon={<IndianRupee className="h-3.5 w-3.5" />} onClick={() => navigate('/expenses/new')}>
            Record Expense
          </Button>
          <Button size="sm" variant="outline" icon={<CheckSquare className="h-3.5 w-3.5" />} onClick={() => navigate('/tasks/new')}>
            Create Task
          </Button>
          <Button size="sm" variant="accent" icon={<BarChart3 className="h-3.5 w-3.5" />} onClick={() => navigate('/reports')}>
            Generate Report
          </Button>
        </div>
      </div>

      {/* 12 Statistics Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Projects" value={stats.totalProjects} icon={<Building2 className="h-5 w-5" />} tone="navy" onClick={() => navigate('/projects')} />
        <StatCard title="Active Projects" value={stats.activeProjects} icon={<TrendingUp className="h-5 w-5" />} tone="sky" onClick={() => navigate('/projects')} />
        <StatCard title="Completed Projects" value={stats.completedProjects} icon={<CheckCircle2 className="h-5 w-5" />} tone="emerald" onClick={() => navigate('/projects')} />
        <StatCard title="Delayed Projects" value={stats.delayedProjects} icon={<AlertTriangle className="h-5 w-5" />} tone="rose" onClick={() => navigate('/projects')} />

        <StatCard title="Total Workers" value={stats.totalWorkers} icon={<Users className="h-5 w-5" />} tone="navy" onClick={() => navigate('/workers')} />
        <StatCard title="Workers Present Today" value={stats.workersPresentToday} subtitle={`Out of ${stats.totalWorkers} workforce`} icon={<CalendarCheck className="h-5 w-5" />} tone="emerald" onClick={() => navigate('/attendance')} />
        <StatCard title="Total Materials" value={stats.totalMaterials} icon={<Package className="h-5 w-5" />} tone="sky" onClick={() => navigate('/materials')} />
        <StatCard title="Low Stock Items" value={stats.lowStockItems} icon={<AlertTriangle className="h-5 w-5" />} tone={stats.lowStockItems > 0 ? 'amber' : 'emerald'} onClick={() => navigate('/materials')} />

        <StatCard title="Total Budget" value={formatINRCompact(stats.totalBudget)} subtitle={formatINR(stats.totalBudget)} icon={<Wallet className="h-5 w-5" />} tone="navy" onClick={() => navigate('/expenses')} />
        <StatCard title="Total Expenses" value={formatINRCompact(stats.totalExpenses)} subtitle={formatINR(stats.totalExpenses)} icon={<IndianRupee className="h-5 w-5" />} tone="orange" onClick={() => navigate('/expenses')} />
        <StatCard title="Remaining Budget" value={formatINRCompact(stats.remainingBudget)} subtitle={formatINR(stats.remainingBudget)} icon={<Wallet className="h-5 w-5" />} tone={stats.remainingBudget < 0 ? 'rose' : 'emerald'} onClick={() => navigate('/expenses')} />
        <StatCard title="Pending Tasks" value={stats.pendingTasks} subtitle={`${overdueTasks.length} overdue`} icon={<Clock className="h-5 w-5" />} tone={overdueTasks.length > 0 ? 'rose' : 'amber'} onClick={() => navigate('/tasks')} />
      </div>

      {/* 8 Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Project Completion */}
        <div className="bt-card p-5">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">1. Project Completion (%)</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={projectCompletionData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => `${val}%`} />
                <Bar dataKey="progress" fill="#0f2042" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Monthly Expenses */}
        <div className="bt-card p-5">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">2. Monthly Expenses (₹)</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyExpensesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatINRCompact(v)} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Area type="monotone" dataKey="amount" stroke="#f97316" fill="#fed7aa" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Budget vs Actual Expenses */}
        <div className="bt-card p-5">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">3. Budget vs Actual Expenses (₹)</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetVsActualData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatINRCompact(v)} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Legend />
                <Bar dataKey="Budget" fill="#0f2042" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Actual" fill="#f97316" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Worker Attendance */}
        <div className="bt-card p-5">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">4. Worker Attendance Trend</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendanceChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Present" stackId="a" fill="#10b981" />
                <Bar dataKey="Half Day" stackId="a" fill="#f59e0b" />
                <Bar dataKey="Absent" stackId="a" fill="#ef4444" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Material Consumption / Valuation */}
        <div className="bt-card p-5">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">
            5. Material {materialTx.some((t) => t.transaction_type === 'Consumption') ? 'Consumption Value' : 'Stock Valuation'} by Category (₹)
          </h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={materialConsumptionData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatINRCompact(v)} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="value" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 6. Project Status Distribution */}
        <div className="bt-card p-5">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">6. Project Status Distribution</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={statusDistributionData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={85} label>
                  {statusDistributionData.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 7. Monthly Procurement */}
        <div className="bt-card p-5">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">7. Monthly Procurement Volume (₹)</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyProcurementData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => formatINRCompact(v)} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="amount" fill="#223c70" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 8. Project Performance Comparison */}
        <div className="bt-card p-5">
          <h3 className="text-sm font-bold text-navy-900 dark:text-white">8. Project Performance Comparison (%)</h3>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={performanceComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => `${val}%`} />
                <Legend />
                <Bar dataKey="Progress" fill="#10b981" />
                <Bar dataKey="BudgetUsed" fill="#f97316" />
                <Bar dataKey="HealthScore" fill="#0f2042" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 8 Additional Operational Sections */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Projects with Health */}
        <div className="bt-card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-navy-900 dark:text-white">Recent Projects & Health</h3>
            <button type="button" onClick={() => navigate('/projects')} className="text-xs font-semibold text-accent-600 hover:underline">
              View all
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {projects.slice(0, 4).map((p) => {
              const health = computeProjectHealth(p, tasks, materials, inspections, incidents);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate(`/projects/${p.id}`)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-100 p-3 text-left transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-navy-900 dark:text-white">{p.name}</p>
                    <p className="text-xs text-slate-500">
                      {p.site_location} • {p.progress_percentage}% complete • Spent {formatINRCompact(p.actual_expenses)} / {formatINRCompact(p.total_budget)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge>{health.status}</Badge>
                    <Badge>{p.status}</Badge>
                  </div>
                </button>
              );
            })}
            {projects.length === 0 && <p className="text-xs text-slate-500">No projects yet.</p>}
          </div>
        </div>

        {/* Low Stock Alerts */}
        <div className="bt-card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-navy-900 dark:text-white">Low Stock Alerts</h3>
            <button type="button" onClick={() => navigate('/materials')} className="text-xs font-semibold text-accent-600 hover:underline">
              Inventory
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {lowStockList.slice(0, 5).map((m) => (
              <div
                key={m.id}
                onClick={() => navigate(`/materials/${m.id}`)}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-900/50 dark:bg-amber-950/20"
              >
                <div>
                  <p className="text-sm font-semibold text-navy-900 dark:text-white">{m.name}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Available: <strong>{m.quantity} {m.unit}</strong> (Min: {m.minimum_stock} {m.unit})
                  </p>
                </div>
                <Badge tone="red">Reorder</Badge>
              </div>
            ))}
            {lowStockList.length === 0 && <p className="text-xs text-slate-500">All materials are above minimum stock levels.</p>}
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className="bt-card p-5">
          <h3 className="text-base font-bold text-navy-900 dark:text-white">Upcoming Task Deadlines</h3>
          <div className="mt-4 space-y-2.5">
            {upcomingDeadlines.map((t) => (
              <div
                key={t.id}
                onClick={() => navigate(`/tasks/${t.id}`)}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{t.title}</p>
                  <p className="text-xs text-slate-500">Due {formatDate(t.due_date)} • {t.project?.name}</p>
                </div>
                <Badge>{t.priority}</Badge>
              </div>
            ))}
            {upcomingDeadlines.length === 0 && <p className="text-xs text-slate-500">No upcoming deadlines.</p>}
          </div>
        </div>

        {/* Overdue Tasks */}
        <div className="bt-card p-5">
          <h3 className="text-base font-bold text-rose-600 dark:text-rose-400">Overdue Tasks ({overdueTasks.length})</h3>
          <div className="mt-4 space-y-2.5">
            {overdueTasks.slice(0, 5).map((t) => (
              <div
                key={t.id}
                onClick={() => navigate(`/tasks/${t.id}`)}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-900/50 dark:bg-rose-950/20"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{t.title}</p>
                  <p className="text-xs text-slate-500">Was due {formatDate(t.due_date)} • {t.assigned_worker?.full_name || 'Unassigned'}</p>
                </div>
                <Badge tone="red">Overdue</Badge>
              </div>
            ))}
            {overdueTasks.length === 0 && <p className="text-xs text-slate-500">No overdue tasks right now.</p>}
          </div>
        </div>

        {/* Recent Purchases */}
        <div className="bt-card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-navy-900 dark:text-white">Recent Purchases</h3>
            <button type="button" onClick={() => navigate('/procurement')} className="text-xs font-semibold text-accent-600 hover:underline">
              Procurement
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {purchases.slice(0, 5).map((po) => (
              <div
                key={po.id}
                onClick={() => navigate(`/procurement/${po.id}`)}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
              >
                <div>
                  <p className="text-sm font-semibold">{po.po_number} — {po.supplier?.company_name}</p>
                  <p className="text-xs text-slate-500">{formatDate(po.order_date)} • {po.project?.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">{formatINR(po.total_amount)}</p>
                  <Badge>{po.status}</Badge>
                </div>
              </div>
            ))}
            {purchases.length === 0 && <p className="text-xs text-slate-500">No purchase orders yet.</p>}
          </div>
        </div>

        {/* Recent Expenses */}
        <div className="bt-card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-navy-900 dark:text-white">Recent Expenses</h3>
            <button type="button" onClick={() => navigate('/expenses')} className="text-xs font-semibold text-accent-600 hover:underline">
              All expenses
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {expenses.slice(0, 5).map((e) => (
              <div
                key={e.id}
                onClick={() => navigate(`/expenses/${e.id}`)}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 p-3 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{e.description}</p>
                  <p className="text-xs text-slate-500">{e.category} • {formatDate(e.expense_date)} • {e.project?.name}</p>
                </div>
                <p className={`shrink-0 text-sm font-bold ${e.amount < 0 ? 'text-emerald-600' : 'text-navy-900 dark:text-white'}`}>
                  {formatINR(e.amount)}
                </p>
              </div>
            ))}
            {expenses.length === 0 && <p className="text-xs text-slate-500">No expenses recorded yet.</p>}
          </div>
        </div>

        {/* Recent Site Activities */}
        <div className="bt-card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-navy-900 dark:text-white">Recent Site & System Activities</h3>
            <button type="button" onClick={() => navigate('/activity')} className="text-xs font-semibold text-accent-600 hover:underline">
              Audit trail
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {auditLogs.slice(0, 4).map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-navy-900 dark:text-white">{log.action}</span>
                  <span className="text-slate-400">{formatDate(log.created_at, 'dd MMM, HH:mm')}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {log.module} • {log.record_label || 'Record'} • by {log.actor_name || 'System'}
                </p>
              </div>
            ))}
            {siteReports.slice(0, 2).map((sr) => (
              <div key={sr.id} className="rounded-xl border border-sky-100 bg-sky-50/40 p-3 dark:border-sky-900/40 dark:bg-sky-950/20">
                <p className="text-xs font-bold text-sky-800 dark:text-sky-300">Site Report: {sr.work_completed}</p>
                <p className="mt-0.5 text-xs text-slate-500">{sr.project?.name} • {formatDate(sr.report_date)}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Notifications */}
        <div className="bt-card p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-navy-900 dark:text-white">Recent Notifications</h3>
            <button type="button" onClick={() => navigate('/notifications')} className="text-xs font-semibold text-accent-600 hover:underline">
              Notification center
            </button>
          </div>
          <div className="mt-4 space-y-2.5">
            {notifications.slice(0, 5).map((n) => (
              <div
                key={n.id}
                onClick={() => navigate(n.link_path || '/notifications')}
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  n.is_read
                    ? 'border-slate-100 dark:border-slate-800'
                    : 'border-accent-200 bg-accent-50/40 dark:border-accent-900/50 dark:bg-accent-950/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-navy-900 dark:text-white">{n.title}</p>
                  <Badge>{n.type}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">{n.message}</p>
              </div>
            ))}
            {notifications.length === 0 && <p className="text-xs text-slate-500">All caught up! No alerts.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
