import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Edit, GitCompare, MapPin, Plus, Search, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  useInvalidateAll,
  useMaterials,
  useProjects,
  useSafetyIncidents,
  useSafetyInspections,
  useTasks,
  useWorkers,
} from '@/hooks/useCompanyData';
import { useAuth } from '@/contexts/AuthContext';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, formatINR, formatINRCompact } from '@/utils/formatters';
import { computeProjectHealth } from '@/utils/healthScore';
import { permissions } from '@/utils/permissions';
import type { Project, ProjectStatus } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';

const STATUSES: ('All' | ProjectStatus)[] = [
  'All',
  'Planning',
  'Not Started',
  'In Progress',
  'On Hold',
  'Completed',
  'Delayed',
];

export function ProjectsPage() {
  const navigate = useNavigate();
  const { activeCompany, activeRole, profile, user } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: projects = [], isLoading } = useProjects();
  const { data: workers = [] } = useWorkers();
  const { data: tasks = [] } = useTasks();
  const { data: materials = [] } = useMaterials();
  const { data: inspections = [] } = useSafetyInspections();
  const { data: incidents = [] } = useSafetyIncidents();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ProjectStatus>('All');
  const [sortBy, setSortBy] = useState<'newest' | 'budget_desc' | 'progress_desc' | 'deadline'>('newest');
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = permissions.canManageProjects(activeRole);
  const canDelete = permissions.canDeleteProjects(activeRole);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.project_code} ${p.client_name} ${p.site_location}`.toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'budget_desc') return b.total_budget - a.total_budget;
      if (sortBy === 'progress_desc') return b.progress_percentage - a.progress_percentage;
      if (sortBy === 'deadline') return a.expected_completion_date.localeCompare(b.expected_completion_date);
      return b.created_at.localeCompare(a.created_at);
    });
  }, [projects, search, statusFilter, sortBy]);

  const handleDelete = async () => {
    if (!deleteTarget || !activeCompany) return;
    setDeleting(true);
    try {
      await buildtrackService.deleteProject(deleteTarget.id, activeCompany.id, deleteTarget.name, user?.id, profile?.full_name);
      await invalidateAll();
      toast.success(`Deleted project "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Projects Overview"
        subtitle="Track budgets, schedules, teams, and 5-factor Project Health Indicators."
        actions={
          <>
            <Button variant="outline" icon={<GitCompare className="h-4 w-4" />} onClick={() => navigate('/projects/compare')}>
              Compare Projects
            </Button>
            {canManage && (
              <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/projects/new')}>
                Add Project
              </Button>
            )}
          </>
        }
      />

      {/* Search, Filter & Sort */}
      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by project name, code, client, or site location..."
            className="bt-input pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'All' | ProjectStatus)}
          className="bt-input sm:w-44"
          aria-label="Filter by status"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              Status: {s}
            </option>
          ))}
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          className="bt-input sm:w-48"
          aria-label="Sort projects"
        >
          <option value="newest">Sort: Newest</option>
          <option value="budget_desc">Sort: Highest Budget</option>
          <option value="progress_desc">Sort: Highest Progress</option>
          <option value="deadline">Sort: Nearest Deadline</option>
        </select>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading projects...</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-7 w-7" />}
          title="No Projects Found"
          description="Create your first construction project or adjust your search filters."
          actionLabel={canManage ? 'Create Project' : undefined}
          onAction={canManage ? () => navigate('/projects/new') : undefined}
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project) => {
            const health = computeProjectHealth(project, tasks, materials, inspections, incidents);
            const assignedWorkers = workers.filter((w) => w.assigned_project_id === project.id).length;
            const remaining = project.total_budget - project.actual_expenses;
            const util = project.total_budget > 0 ? Math.round((project.actual_expenses / project.total_budget) * 100) : 0;

            return (
              <div
                key={project.id}
                onClick={() => navigate(`/projects/${project.id}`)}
                className="bt-card flex cursor-pointer flex-col justify-between p-5 transition-all hover:-translate-y-0.5 hover:shadow-card-hover"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-accent-600">
                        {project.project_code}
                      </span>
                      <h3 className="mt-0.5 text-lg font-bold text-navy-900 dark:text-white">{project.name}</h3>
                    </div>
                    <Badge>{project.status}</Badge>
                  </div>

                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-500" />
                    {project.site_location} • Client: {project.client_name}
                  </p>

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-600 dark:text-slate-300">Completion Progress</span>
                      <span className="text-navy-900 dark:text-white">{project.progress_percentage}%</span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-navy-800 to-accent-500 transition-all"
                        style={{ width: `${Math.min(100, project.progress_percentage)}%` }}
                      />
                    </div>
                  </div>

                  {/* Financial Summary */}
                  <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
                    <div>
                      <p className="text-slate-400">Budget</p>
                      <p className="font-bold text-navy-900 dark:text-white">{formatINRCompact(project.total_budget)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Spent ({util}%)</p>
                      <p className="font-bold text-accent-600">{formatINRCompact(project.actual_expenses)}</p>
                    </div>
                    <div>
                      <p className="text-slate-400">Remaining</p>
                      <p className={`font-bold ${remaining < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {formatINRCompact(remaining)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <Users className="h-3.5 w-3.5" /> {assignedWorkers}
                    </span>
                    <Badge>{`Health: ${health.status} (${health.overallScore})`}</Badge>
                  </div>
                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => navigate(`/projects/${project.id}/edit`)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800"
                        title="Edit Project"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(project)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        title="Delete Project"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-400">
                  Target completion: {formatDate(project.expected_completion_date)} • Budget: {formatINR(project.total_budget)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Project"
        description={`Delete "${deleteTarget?.name}"? This permanently removes associated project data. Projects with linked purchases, receipts, expenses, supplier payments, or stock transactions are protected from deletion.`}
        confirmLabel="Delete Project"
      />
    </div>
  );
}
