import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Edit,
  IndianRupee,
  MapPin,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  useAttendance,
  useAuditLogs,
  useDocuments,
  useExpenses,
  useInvalidateAll,
  useMaterials,
  useMilestones,
  useProjectBudgets,
  useProjects,
  usePurchaseOrders,
  useSafetyIncidents,
  useSafetyInspections,
  useSiteReports,
  useTasks,
  useWorkers,
} from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, formatFileSize, formatINR } from '@/utils/formatters';
import { computeProjectHealth } from '@/utils/healthScore';
import { permissions } from '@/utils/permissions';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { PageHeader } from '@/components/common/EmptyState';

const TABS = [
  'Overview',
  'Workers',
  'Attendance',
  'Materials',
  'Procurement',
  'Expenses',
  'Tasks',
  'Timeline',
  'Site Reports',
  'Documents',
  'Safety',
  'Activity History',
] as const;

type TabName = (typeof TABS)[number];

export function ProjectDetailsPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { activeCompany, activeRole, profile, user } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: projects = [] } = useProjects();
  const { data: workers = [] } = useWorkers();
  const { data: attendance = [] } = useAttendance();
  const { data: materials = [] } = useMaterials();
  const { data: purchases = [] } = usePurchaseOrders();
  const { data: expenses = [] } = useExpenses();
  const { data: tasks = [] } = useTasks();
  const { data: milestones = [] } = useMilestones();
  const { data: siteReports = [] } = useSiteReports();
  const { data: documents = [] } = useDocuments();
  const { data: inspections = [] } = useSafetyInspections();
  const { data: incidents = [] } = useSafetyIncidents();
  const { data: auditLogs = [] } = useAuditLogs();
  const { data: budgetHistory = [] } = useProjectBudgets();

  const [activeTab, setActiveTab] = useState<TabName>('Overview');
  const [budgetModal, setBudgetModal] = useState(false);
  const [newBudget, setNewBudget] = useState('');
  const [budgetReason, setBudgetReason] = useState('');
  const [milestoneModal, setMilestoneModal] = useState(false);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneWeight, setMilestoneWeight] = useState(25);
  const [milestoneDue, setMilestoneDue] = useState('');

  const project = projects.find((p) => p.id === projectId);

  const projWorkers = useMemo(() => workers.filter((w) => w.assigned_project_id === projectId), [workers, projectId]);
  const projAttendance = useMemo(() => attendance.filter((a) => a.project_id === projectId), [attendance, projectId]);
  const projMaterials = useMemo(() => materials.filter((m) => m.project_id === projectId), [materials, projectId]);
  const projPOs = useMemo(() => purchases.filter((po) => po.project_id === projectId), [purchases, projectId]);
  const projExpenses = useMemo(() => expenses.filter((e) => e.project_id === projectId), [expenses, projectId]);
  const projTasks = useMemo(() => tasks.filter((t) => t.project_id === projectId), [tasks, projectId]);
  const projMilestones = useMemo(() => milestones.filter((m) => m.project_id === projectId), [milestones, projectId]);
  const projReports = useMemo(() => siteReports.filter((r) => r.project_id === projectId), [siteReports, projectId]);
  const projDocs = useMemo(() => documents.filter((d) => d.project_id === projectId), [documents, projectId]);
  const projInspections = useMemo(() => inspections.filter((s) => s.project_id === projectId), [inspections, projectId]);
  const projIncidents = useMemo(() => incidents.filter((s) => s.project_id === projectId), [incidents, projectId]);
  const projBudgets = useMemo(() => budgetHistory.filter((b) => b.project_id === projectId), [budgetHistory, projectId]);
  const projLogs = useMemo(
    () =>
      auditLogs.filter(
        (l) => l.record_id === projectId || (project && (l.record_label || '').includes(project.name))
      ),
    [auditLogs, projectId, project]
  );

  if (!project) {
    return (
      <div className="bt-card p-10 text-center">
        <p className="text-sm text-slate-500">Project not found or loading...</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/projects')}>
          Back to Projects
        </Button>
      </div>
    );
  }

  const health = computeProjectHealth(project, tasks, materials, inspections, incidents);
  const remainingBudget = project.total_budget - project.actual_expenses;
  const budgetUtil = project.total_budget > 0 ? (project.actual_expenses / project.total_budget) * 100 : 0;
  const canManage = permissions.canManageProjects(activeRole);

  const handleBudgetRevise = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await buildtrackService.reviseProjectBudget(project.id, Number(newBudget), budgetReason.trim() || 'Budget revision');
      await invalidateAll();
      toast.success('Project budget revised & logged in audit history.');
      setBudgetModal(false);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleMarkCompleted = async () => {
    if (!activeCompany) return;
    try {
      await buildtrackService.updateProject(
        project.id,
        activeCompany.id,
        {
          status: 'Completed',
          progress_percentage: 100,
          actual_completion_date: new Date().toISOString().slice(0, 10),
        },
        user?.id,
        profile?.full_name
      );
      await invalidateAll();
      toast.success('Project marked as Completed!');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    try {
      await buildtrackService.createMilestone({
        company_id: activeCompany.id,
        project_id: project.id,
        title: milestoneTitle.trim(),
        weight: Number(milestoneWeight),
        due_date: milestoneDue || null,
        is_completed: false,
      });
      await invalidateAll();
      setMilestoneModal(false);
      setMilestoneTitle('');
      toast.success('Milestone added! Project progress now tracks milestone weights.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleToggleMilestone = async (id: string, nextVal: boolean) => {
    try {
      await buildtrackService.toggleMilestone(id, nextVal);
      await invalidateAll();
      toast.success('Milestone updated & project progress recalculated.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleDownloadDoc = async (filePath: string) => {
    try {
      const url = await buildtrackService.getSignedUrl('project-documents', filePath);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={project.name}
        subtitle={`${project.project_code} • Client: ${project.client_name} • ${project.site_location}`}
        actions={
          <>
            <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/projects')}>
              Projects
            </Button>
            {canManage && (
              <>
                <Button
                  variant="outline"
                  icon={<IndianRupee className="h-4 w-4" />}
                  onClick={() => {
                    setNewBudget(String(project.total_budget));
                    setBudgetReason('');
                    setBudgetModal(true);
                  }}
                >
                  Revise Budget
                </Button>
                <Button variant="outline" icon={<Edit className="h-4 w-4" />} onClick={() => navigate(`/projects/${project.id}/edit`)}>
                  Edit
                </Button>
                {project.status !== 'Completed' && (
                  <Button variant="accent" icon={<CheckCircle2 className="h-4 w-4" />} onClick={handleMarkCompleted}>
                    Confirm Completion
                  </Button>
                )}
              </>
            )}
          </>
        }
      />

      {/* 12 Tabs */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 pb-2 dark:border-slate-800">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === tab
                ? 'bg-navy-900 text-white dark:bg-accent-500'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Tab 1: Overview */}
      {activeTab === 'Overview' && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="bt-card p-4">
              <p className="text-xs font-semibold text-slate-400">Status & Progress</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-2xl font-extrabold">{project.progress_percentage}%</span>
                <Badge>{project.status}</Badge>
              </div>
            </div>
            <div className="bt-card p-4">
              <p className="text-xs font-semibold text-slate-400">Approved Budget</p>
              <p className="mt-2 text-2xl font-extrabold text-navy-900 dark:text-white">{formatINR(project.total_budget)}</p>
            </div>
            <div className="bt-card p-4">
              <p className="text-xs font-semibold text-slate-400">Actual Expenses ({budgetUtil.toFixed(1)}%)</p>
              <p className="mt-2 text-2xl font-extrabold text-accent-600">{formatINR(project.actual_expenses)}</p>
            </div>
            <div className="bt-card p-4">
              <p className="text-xs font-semibold text-slate-400">Remaining Budget</p>
              <p className={`mt-2 text-2xl font-extrabold ${remainingBudget < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {formatINR(remainingBudget)}
              </p>
            </div>
          </div>

          {/* Project Health Indicator */}
          <div className="bt-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-bold text-navy-900 dark:text-white">
                  <Activity className="h-5 w-5 text-accent-500" />
                  Project Health Indicator — Score: {health.overallScore}/100
                </h3>
                <p className="text-xs text-slate-500">Transparent rule-based evaluation across 5 operational dimensions.</p>
              </div>
              <Badge>{health.status}</Badge>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {Object.values(health.dimensions).map((dim) => (
                <div key={dim.label} className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{dim.label}</span>
                    <Badge>{dim.status}</Badge>
                  </div>
                  <p className="mt-2 text-xl font-extrabold text-navy-900 dark:text-white">{dim.score}%</p>
                  <p className="mt-1 text-[11px] text-slate-500">{dim.reason}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Score Explanation</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-slate-700 dark:text-slate-300">
                {health.explanations.map((exp, idx) => (
                  <li key={idx}>{exp}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Scope & Budget Revision History */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="bt-card p-5">
              <h3 className="text-base font-bold">Project Metadata</h3>
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Client</dt>
                  <dd className="font-semibold">{project.client_name}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Site Location</dt>
                  <dd className="flex items-center gap-1 font-semibold">
                    <MapPin className="h-3.5 w-3.5 text-accent-500" /> {project.site_location}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Start Date</dt>
                  <dd className="font-semibold">{formatDate(project.start_date)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Expected Completion</dt>
                  <dd className="font-semibold">{formatDate(project.expected_completion_date)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">Project Manager</dt>
                  <dd className="font-semibold">{project.project_manager?.full_name || 'Assigned PM'}</dd>
                </div>
              </dl>
              {project.description && (
                <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  {project.description}
                </p>
              )}
            </div>

            <div className="bt-card p-5">
              <h3 className="text-base font-bold">Budget Revision Log</h3>
              <div className="mt-3 space-y-2.5">
                {projBudgets.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
                    <div className="flex justify-between font-bold">
                      <span>
                        {formatINR(b.previous_budget)} → {formatINR(b.approved_budget)}
                      </span>
                      <span className="text-slate-400">{formatDate(b.created_at)}</span>
                    </div>
                    <p className="mt-1 text-slate-500">{b.revision_reason || 'Budget update'}</p>
                  </div>
                ))}
                {projBudgets.length === 0 && <p className="text-xs text-slate-500">No budget revisions logged.</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Workers */}
      {activeTab === 'Workers' && (
        <div className="bt-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Assigned Workers ({projWorkers.length})</h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/workers/new')}>
              Add Worker
            </Button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {projWorkers.map((w) => (
              <div
                key={w.id}
                onClick={() => navigate(`/workers/${w.id}`)}
                className="flex cursor-pointer items-center justify-between py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div>
                  <p className="text-sm font-semibold">{w.full_name} ({w.worker_code})</p>
                  <p className="text-xs text-slate-500">{w.job_role} • {w.phone} • {formatINR(w.daily_wage)}/day</p>
                </div>
                <Badge>{w.employment_status}</Badge>
              </div>
            ))}
            {projWorkers.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No workers currently assigned.</p>}
          </div>
        </div>
      )}

      {/* Tab 3: Attendance */}
      {activeTab === 'Attendance' && (
        <div className="bt-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Project Attendance Records ({projAttendance.length})</h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/attendance')}>
              Open Muster Roll
            </Button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {projAttendance.slice(0, 30).map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-semibold">{a.worker?.full_name || 'Worker'}</p>
                  <p className="text-xs text-slate-500">{formatDate(a.attendance_date)} • {a.hours_worked} hrs • Wage {formatINR(a.wage_amount)}</p>
                </div>
                <Badge>{a.status}</Badge>
              </div>
            ))}
            {projAttendance.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No attendance logged for this project.</p>}
          </div>
        </div>
      )}

      {/* Tab 4: Materials */}
      {activeTab === 'Materials' && (
        <div className="bt-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Project Materials ({projMaterials.length})</h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/materials')}>
              Manage Inventory
            </Button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {projMaterials.map((m) => (
              <div
                key={m.id}
                onClick={() => navigate(`/materials/${m.id}`)}
                className="flex cursor-pointer items-center justify-between py-3"
              >
                <div>
                  <p className="text-sm font-semibold">{m.name} ({m.category})</p>
                  <p className="text-xs text-slate-500">Stock: {m.quantity} {m.unit} • Unit Price: {formatINR(m.unit_price)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">{formatINR(m.stock_value)}</p>
                  {m.quantity <= m.minimum_stock && <Badge tone="red">Low Stock</Badge>}
                </div>
              </div>
            ))}
            {projMaterials.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No materials allocated to this project.</p>}
          </div>
        </div>
      )}

      {/* Tab 5: Procurement */}
      {activeTab === 'Procurement' && (
        <div className="bt-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Purchase Orders ({projPOs.length})</h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/procurement')}>
              Go to Procurement
            </Button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {projPOs.map((po) => (
              <div key={po.id} onClick={() => navigate(`/procurement/${po.id}`)} className="flex cursor-pointer items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold">{po.po_number} — {po.supplier?.company_name}</p>
                  <p className="text-xs text-slate-500">{formatDate(po.order_date)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">{formatINR(po.total_amount)}</p>
                  <Badge>{po.status}</Badge>
                </div>
              </div>
            ))}
            {projPOs.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No purchase orders for this project.</p>}
          </div>
        </div>
      )}

      {/* Tab 6: Expenses */}
      {activeTab === 'Expenses' && (
        <div className="bt-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Project Expenses ({projExpenses.length})</h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/expenses/new')}>
              Record Expense
            </Button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {projExpenses.map((e) => (
              <div key={e.id} onClick={() => navigate(`/expenses/${e.id}`)} className="flex cursor-pointer items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold">{e.description}</p>
                  <p className="text-xs text-slate-500">{e.expense_code} • {e.category} • {formatDate(e.expense_date)}</p>
                </div>
                <p className={`text-sm font-bold ${e.amount < 0 ? 'text-emerald-600' : ''}`}>{formatINR(e.amount)}</p>
              </div>
            ))}
            {projExpenses.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No expenses recorded yet.</p>}
          </div>
        </div>
      )}

      {/* Tab 7: Tasks */}
      {activeTab === 'Tasks' && (
        <div className="bt-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Tasks ({projTasks.length})</h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/tasks/new')}>
              Add Task
            </Button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {projTasks.map((t) => (
              <div key={t.id} onClick={() => navigate(`/tasks/${t.id}`)} className="flex cursor-pointer items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold">{t.title}</p>
                  <p className="text-xs text-slate-500">Due {formatDate(t.due_date)} • {t.assigned_worker?.full_name || 'Unassigned'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{t.priority}</Badge>
                  <Badge>{t.status}</Badge>
                </div>
              </div>
            ))}
            {projTasks.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No tasks created for this project.</p>}
          </div>
        </div>
      )}

      {/* Tab 8: Timeline & Milestones */}
      {activeTab === 'Timeline' && (
        <div className="bt-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold">Project Milestones & Weighted Progress</h3>
              <p className="text-xs text-slate-500">When milestones exist, completing them recalculates project completion automatically.</p>
            </div>
            {canManage && (
              <Button size="sm" variant="accent" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setMilestoneModal(true)}>
                Add Milestone
              </Button>
            )}
          </div>
          <div className="space-y-2.5">
            {projMilestones.map((m) => (
              <div key={m.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={m.is_completed}
                    onChange={(e) => handleToggleMilestone(m.id, e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <div>
                    <p className={`text-sm font-semibold ${m.is_completed ? 'line-through text-slate-400' : ''}`}>{m.title}</p>
                    <p className="text-xs text-slate-500">Weight: {m.weight} • Target: {formatDate(m.due_date)}</p>
                  </div>
                </label>
                <Badge>{m.is_completed ? 'Completed' : 'Pending'}</Badge>
              </div>
            ))}
            {projMilestones.length === 0 && (
              <p className="text-xs text-slate-500">
                No explicit milestones defined — progress ({project.progress_percentage}%) is currently computed automatically from weighted task completion.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tab 9: Site Reports */}
      {activeTab === 'Site Reports' && (
        <div className="bt-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Daily Site Reports ({projReports.length})</h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/monitoring')}>
              Add Site Report
            </Button>
          </div>
          <div className="space-y-3">
            {projReports.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold">{r.work_completed}</p>
                  <span className="text-xs text-slate-500">{formatDate(r.report_date)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{r.description}</p>
              </div>
            ))}
            {projReports.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No site reports yet.</p>}
          </div>
        </div>
      )}

      {/* Tab 10: Documents */}
      {activeTab === 'Documents' && (
        <div className="bt-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold">Project Documents ({projDocs.length})</h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/documents')}>
              Upload Document
            </Button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {projDocs.map((d) => (
              <div key={d.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-semibold">{d.title}</p>
                  <p className="text-xs text-slate-500">{d.category} • {d.file_name} • {formatFileSize(d.file_size)}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => handleDownloadDoc(d.file_path)}>
                  Open / Download
                </Button>
              </div>
            ))}
            {projDocs.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No documents uploaded for this project.</p>}
          </div>
        </div>
      )}

      {/* Tab 11: Safety */}
      {activeTab === 'Safety' && (
        <div className="bt-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold">
              <ShieldAlert className="h-4 w-4 text-rose-500" /> Safety Inspections & Incidents
            </h3>
            <Button size="sm" variant="accent" onClick={() => navigate('/safety')}>
              Safety Module
            </Button>
          </div>
          <div className="space-y-2.5">
            {projInspections.map((ins) => (
              <div key={ins.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{ins.observation}</span>
                  <div className="flex gap-1.5">
                    <Badge>{ins.severity}</Badge>
                    <Badge>{ins.status}</Badge>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-500">Officer: {ins.inspection_officer} • Corrective: {ins.corrective_action}</p>
              </div>
            ))}
            {projIncidents.map((inc) => (
              <div key={inc.id} className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 dark:border-rose-900/40 dark:bg-rose-950/20">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Incident: {inc.title}</span>
                  <Badge>{inc.status}</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">{inc.description}</p>
              </div>
            ))}
            {projInspections.length === 0 && projIncidents.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-500">No safety issues logged.</p>
            )}
          </div>
        </div>
      )}

      {/* Tab 12: Activity History */}
      {activeTab === 'Activity History' && (
        <div className="bt-card p-5">
          <h3 className="mb-4 text-base font-bold">Project Audit Trail</h3>
          <div className="space-y-2.5">
            {projLogs.map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-100 p-3 text-xs dark:border-slate-800">
                <div className="flex justify-between font-bold">
                  <span>{log.action} ({log.module})</span>
                  <span className="text-slate-400">{formatDate(log.created_at, 'dd MMM yyyy, hh:mm a')}</span>
                </div>
                <p className="mt-0.5 text-slate-500">Actor: {log.actor_name || 'System'} • {log.record_label}</p>
              </div>
            ))}
            {projLogs.length === 0 && <p className="py-6 text-center text-sm text-slate-500">No audit records matched this project yet.</p>}
          </div>
        </div>
      )}

      {/* Budget Revision Modal */}
      <Modal open={budgetModal} onClose={() => setBudgetModal(false)} title="Revise Project Budget" size="sm">
        <form onSubmit={handleBudgetRevise} className="space-y-4">
          <div>
            <label className="bt-label">New Approved Budget (₹ INR)</label>
            <input type="number" required min={0} value={newBudget} onChange={(e) => setNewBudget(e.target.value)} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Revision Reason</label>
            <textarea rows={2} required value={budgetReason} onChange={(e) => setBudgetReason(e.target.value)} placeholder="e.g., Structural steel escalation" className="bt-input" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setBudgetModal(false)}>Cancel</Button>
            <Button type="submit" variant="accent">Save Revision</Button>
          </div>
        </form>
      </Modal>

      {/* Milestone Modal */}
      <Modal open={milestoneModal} onClose={() => setMilestoneModal(false)} title="Add Project Milestone" size="sm">
        <form onSubmit={handleCreateMilestone} className="space-y-4">
          <div>
            <label className="bt-label">Milestone Title</label>
            <input type="text" required value={milestoneTitle} onChange={(e) => setMilestoneTitle(e.target.value)} placeholder="e.g., Superstructure RCC Completion" className="bt-input" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="bt-label">Weight</label>
              <input type="number" min={1} max={100} required value={milestoneWeight} onChange={(e) => setMilestoneWeight(Number(e.target.value))} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Due Date</label>
              <input type="date" value={milestoneDue} onChange={(e) => setMilestoneDue(e.target.value)} className="bt-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setMilestoneModal(false)}>Cancel</Button>
            <Button type="submit" variant="accent">Add Milestone</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
