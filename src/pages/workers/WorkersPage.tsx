import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Edit, Plus, Search, Trash2, UserCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useProjects, useWorkers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { exportToCSV, formatINR } from '@/utils/formatters';
import { permissions } from '@/utils/permissions';
import type { EmploymentStatus, Worker, WorkerJobRole } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';

const WORKER_ROLES: ('All' | WorkerJobRole)[] = [
  'All',
  'Project Manager',
  'Site Engineer',
  'Supervisor',
  'Electrician',
  'Plumber',
  'Mason',
  'Carpenter',
  'Painter',
  'General Labour',
];

export function WorkersPage() {
  const navigate = useNavigate();
  const { activeCompany, activeRole } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: workers = [], isLoading } = useWorkers();
  const { data: projects = [], error: projectsError } = useProjects();

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | WorkerJobRole>('All');
  const [projectFilter, setProjectFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | EmploymentStatus>('All');
  const [deleteTarget, setDeleteTarget] = useState<Worker | null>(null);
  const [assignTarget, setAssignTarget] = useState<Worker | null>(null);
  const [assignProjectId, setAssignProjectId] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [assigning, setAssigning] = useState(false);

  const canManage = permissions.canManageWorkers(activeRole);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers.filter((w) => {
      if (roleFilter !== 'All' && w.job_role !== roleFilter) return false;
      if (statusFilter !== 'All' && w.employment_status !== statusFilter) return false;
      if (projectFilter === 'Unassigned' && w.assigned_project_id !== null) return false;
      if (projectFilter !== 'All' && projectFilter !== 'Unassigned' && w.assigned_project_id !== projectFilter) return false;
      if (!q) return true;
      return `${w.full_name} ${w.worker_code} ${w.job_role} ${w.phone}`.toLowerCase().includes(q);
    });
  }, [workers, search, roleFilter, projectFilter, statusFilter]);

  const handleExportCSV = () => {
    exportToCSV(
      'buildtrack-workers.csv',
      ['Worker Code', 'Name', 'Phone', 'Email', 'Job Role', 'Daily Wage', 'Project', 'Employment Status', 'Joining Date'],
      filtered.map((worker) => [
        worker.worker_code,
        worker.full_name,
        worker.phone,
        worker.email,
        worker.job_role,
        worker.daily_wage,
        worker.assigned_project?.name || 'Unassigned',
        worker.employment_status,
        worker.joining_date,
      ])
    );
    toast.success('Exported workers CSV.');
  };

  const handleDelete = async () => {
    if (!deleteTarget || !activeCompany) return;
    setDeleting(true);
    try {
      await buildtrackService.deleteWorker(deleteTarget.id, activeCompany.id);
      await invalidateAll();
      toast.success(`Deactivated worker ${deleteTarget.full_name}.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    setAssigning(true);
    try {
      await buildtrackService.assignWorkerToProject(assignTarget.id, assignProjectId || null, assignTarget.job_role);
      await invalidateAll();
      toast.success(assignProjectId
        ? `Assigned ${assignTarget.full_name} to project.`
        : `Unassigned ${assignTarget.full_name} from the project.`);
      setAssignTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Worker Directory"
        subtitle="Manage site workforce, wages, project assignments, and employment statuses."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={<Download className="h-4 w-4" />} onClick={handleExportCSV}>
              Export CSV
            </Button>
            {canManage && (
            <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/workers/new')}>
              Add Worker
            </Button>
            )}
          </div>
        }
      />

      {projectsError && <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700">Project list could not be loaded: {(projectsError as Error).message}</div>}

      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by worker name, code, phone, or role..."
            className="bt-input pl-9"
          />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as 'All' | WorkerJobRole)} className="bt-input sm:w-48">
          {WORKER_ROLES.map((r) => (
            <option key={r} value={r}>
              Role: {r}
            </option>
          ))}
        </select>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="bt-input sm:w-52">
          <option value="All">All Projects</option>
          <option value="Unassigned">Unassigned</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'All' | EmploymentStatus)} className="bt-input sm:w-44">
          {(['All', 'Active', 'Inactive', 'On Leave'] as const).map((status) => (
            <option key={status} value={status}>{status === 'All' ? 'All statuses' : status}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading workforce...</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-7 w-7" />}
          title="No Workers Found"
          description="Add construction workers, supervisors, and engineers to track assignments and attendance."
          actionLabel={canManage ? 'Add Worker' : undefined}
          onAction={canManage ? () => navigate('/workers/new') : undefined}
        />
      ) : (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Worker</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Assigned Project</th>
                <th className="px-4 py-3">Daily Wage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((w) => (
                <tr
                  key={w.id}
                  onClick={() => navigate(`/workers/${w.id}`)}
                  className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <td className="px-4 py-3">
                    <p className="font-semibold text-navy-900 dark:text-white">{w.full_name}</p>
                    <p className="text-xs text-slate-500">{w.worker_code} • {w.phone}</p>
                  </td>
                  <td className="px-4 py-3">{w.job_role}</td>
                  <td className="px-4 py-3">{w.assigned_project?.name || 'Unassigned'}</td>
                  <td className="px-4 py-3 font-semibold">{formatINR(w.daily_wage)}/day</td>
                  <td className="px-4 py-3"><Badge>{w.employment_status}</Badge></td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setAssignTarget(w);
                              setAssignProjectId(w.assigned_project_id || '');
                            }}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800"
                            title="Assign Project"
                          >
                            <UserCheck className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/workers/${w.id}/edit`)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-navy-900 dark:hover:bg-slate-800"
                            title="Edit Worker"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(w)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            title="Deactivate Worker"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={Boolean(assignTarget)} onClose={() => setAssignTarget(null)} title="Assign Worker to Project" size="sm">
        <form onSubmit={handleAssign} className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Reassign <strong>{assignTarget?.full_name}</strong> ({assignTarget?.job_role}):
          </p>
          <div>
            <label className="bt-label">Target Project</label>
            <select value={assignProjectId} onChange={(e) => setAssignProjectId(e.target.value)} className="bt-input">
              <option value="">Unassigned</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.project_code})
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAssignTarget(null)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={assigning} disabled={Boolean(projectsError)}>Save Assignment</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Deactivate Worker"
        description={`Deactivate ${deleteTarget?.full_name}? Attendance and assignment history will be preserved.`}
        confirmLabel="Deactivate"
      />
    </div>
  );
}
