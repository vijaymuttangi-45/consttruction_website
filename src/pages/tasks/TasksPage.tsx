import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  Columns3,
  Edit,
  GanttChart,
  List,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { eachDayOfInterval, endOfMonth, format, startOfMonth } from 'date-fns';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useProjects, useTasks } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, isTaskOverdue } from '@/utils/formatters';
import type { TaskItem, TaskPriority, TaskStatus } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageHeader } from '@/components/common/EmptyState';

export function TasksPage() {
  const navigate = useNavigate();
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: tasks = [] } = useTasks();
  const { data: projects = [] } = useProjects();

  const [view, setView] = useState<'list' | 'kanban' | 'calendar' | 'gantt'>('list');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | TaskPriority>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | TaskStatus>('All');
  const [calMonth, setCalMonth] = useState(new Date().toISOString().slice(0, 7));
  const [deleteTarget, setDeleteTarget] = useState<TaskItem | null>(null);

  const enrichedTasks = useMemo(
    () =>
      tasks.map((t) => ({
        ...t,
        effectiveStatus: (t.status !== 'Completed' && isTaskOverdue(t.due_date, t.status) ? 'Overdue' : t.status) as TaskStatus,
      })),
    [tasks]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedTasks.filter((t) => {
      if (projectFilter !== 'All' && t.project_id !== projectFilter) return false;
      if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
      if (statusFilter !== 'All' && t.effectiveStatus !== statusFilter) return false;
      if (!q) return true;
      return `${t.title} ${t.task_code} ${t.project?.name || ''} ${t.assigned_worker?.full_name || ''}`.toLowerCase().includes(q);
    });
  }, [enrichedTasks, search, projectFilter, priorityFilter, statusFilter]);

  const handleStatusChange = async (task: TaskItem, nextStatus: TaskStatus) => {
    if (!activeCompany) return;
    try {
      await buildtrackService.updateTask(task.id, activeCompany.id, { status: nextStatus }, user?.id, profile?.full_name);
      await invalidateAll();
      toast.success(
        nextStatus === 'Completed'
          ? `Task "${task.title}" completed! Project progress recalculated.`
          : `Task moved to ${nextStatus}.`
      );
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !activeCompany) return;
    try {
      await buildtrackService.deleteTask(deleteTarget.id, activeCompany.id, deleteTarget.title, user?.id, profile?.full_name);
      await invalidateAll();
      toast.success('Task deleted.');
      setDeleteTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  // Calendar days
  const calendarDays = useMemo(() => {
    const start = startOfMonth(new Date(`${calMonth}-01`));
    const end = endOfMonth(start);
    return eachDayOfInterval({ start, end });
  }, [calMonth]);

  // Gantt span
  const ganttRange = useMemo(() => {
    if (filtered.length === 0) return { minMs: Date.now(), spanMs: 1 };
    const starts = filtered.map((t) => new Date(t.start_date).getTime());
    const ends = filtered.map((t) => new Date(t.due_date).getTime());
    const minMs = Math.min(...starts);
    const maxMs = Math.max(...ends);
    return { minMs, spanMs: Math.max(86400_000, maxMs - minMs) };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tasks & Schedule Management"
        subtitle="Weighted tasks automatically recalculate project completion and highlight overdue milestones."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant={view === 'list' ? 'primary' : 'outline'} size="sm" icon={<List className="h-4 w-4" />} onClick={() => setView('list')}>
              List
            </Button>
            <Button variant={view === 'kanban' ? 'primary' : 'outline'} size="sm" icon={<Columns3 className="h-4 w-4" />} onClick={() => setView('kanban')}>
              Kanban
            </Button>
            <Button variant={view === 'calendar' ? 'primary' : 'outline'} size="sm" icon={<CalendarIcon className="h-4 w-4" />} onClick={() => setView('calendar')}>
              Calendar
            </Button>
            <Button variant={view === 'gantt' ? 'primary' : 'outline'} size="sm" icon={<GanttChart className="h-4 w-4" />} onClick={() => setView('gantt')}>
              Gantt Timeline
            </Button>
            <Button variant="accent" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/tasks/new')}>
              Create Task
            </Button>
          </div>
        }
      />

      {/* Filters */}
      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tasks, workers, projects..." className="bt-input pl-9" />
        </div>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="bt-input sm:w-48">
          <option value="All">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as 'All' | TaskPriority)} className="bt-input sm:w-36">
          {['All', 'Low', 'Medium', 'High', 'Critical'].map((p) => (
            <option key={p} value={p}>Priority: {p}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'All' | TaskStatus)} className="bt-input sm:w-40">
          {['All', 'Pending', 'In Progress', 'Completed', 'Overdue'].map((s) => (
            <option key={s} value={s}>Status: {s}</option>
          ))}
        </select>
      </div>

      {/* 1. List View */}
      {view === 'list' && (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Project & Assignee</th>
                <th className="px-4 py-3">Due Date</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((t) => (
                <tr key={t.id} onClick={() => navigate(`/tasks/${t.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-navy-900 dark:text-white">{t.title}</p>
                    <p className="text-xs text-slate-500">{t.task_code} • Est. {t.estimated_duration} days (Weight {t.weight})</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{t.project?.name}</p>
                    <p className="text-xs text-slate-500">{t.assigned_worker?.full_name || 'Unassigned'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">{formatDate(t.due_date)}</td>
                  <td className="px-4 py-3"><Badge>{t.priority}</Badge></td>
                  <td className="px-4 py-3"><Badge>{t.effectiveStatus}</Badge></td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1">
                      {t.status !== 'Completed' && (
                        <Button size="sm" variant="accent" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => handleStatusChange(t, 'Completed')}>
                          Complete
                        </Button>
                      )}
                      <button type="button" onClick={() => navigate(`/tasks/${t.id}/edit`)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                        <Edit className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(t)} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">No tasks match the current filters.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. Kanban Board */}
      {view === 'kanban' && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(['Pending', 'In Progress', 'Overdue', 'Completed'] as TaskStatus[]).map((col) => {
            const colTasks = filtered.filter((t) => t.effectiveStatus === col);
            return (
              <div key={col} className="bt-card flex flex-col p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold">{col}</h3>
                  <Badge>{colTasks.length}</Badge>
                </div>
                <div className="space-y-3">
                  {colTasks.map((t) => (
                    <div key={t.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => navigate(`/tasks/${t.id}`)} className="text-left text-sm font-bold hover:underline">
                          {t.title}
                        </button>
                        <Badge>{t.priority}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">{t.project?.name} • Due {formatDate(t.due_date)}</p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {t.status !== 'In Progress' && t.status !== 'Completed' && (
                          <Button size="sm" variant="outline" onClick={() => handleStatusChange(t, 'In Progress')}>
                            Start
                          </Button>
                        )}
                        {t.status !== 'Completed' && (
                          <Button size="sm" variant="accent" onClick={() => handleStatusChange(t, 'Completed')}>
                            Mark Complete
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                  {colTasks.length === 0 && <p className="py-6 text-center text-xs text-slate-400">Empty</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Calendar View */}
      {view === 'calendar' && (
        <div className="bt-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">Task Due-Date Calendar</h3>
            <input type="month" value={calMonth} onChange={(e) => setCalMonth(e.target.value)} className="bt-input w-44" />
          </div>
          <div className="grid grid-cols-7 gap-2 text-xs">
            {calendarDays.map((day) => {
              const iso = format(day, 'yyyy-MM-dd');
              const dayTasks = filtered.filter((t) => t.due_date === iso);
              return (
                <div key={iso} className="min-h-[88px] rounded-xl border border-slate-200 p-2 dark:border-slate-800">
                  <p className="font-bold text-slate-500">{format(day, 'dd MMM')}</p>
                  <div className="mt-1 space-y-1">
                    {dayTasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => navigate(`/tasks/${t.id}`)}
                        className="block w-full truncate rounded bg-navy-900 px-1.5 py-0.5 text-left text-[10px] font-semibold text-white dark:bg-accent-500"
                      >
                        {t.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Gantt-style Timeline */}
      {view === 'gantt' && (
        <div className="bt-card p-5 space-y-3 overflow-x-auto">
          <h3 className="text-base font-bold">Gantt-Style Project Schedule</h3>
          {filtered.map((t) => {
            const sMs = new Date(t.start_date).getTime();
            const eMs = Math.max(sMs + 86400_000, new Date(t.due_date).getTime());
            const leftPct = Math.max(0, Math.min(92, ((sMs - ganttRange.minMs) / ganttRange.spanMs) * 100));
            const widthPct = Math.max(6, Math.min(100 - leftPct, ((eMs - sMs) / ganttRange.spanMs) * 100));
            const barColor =
              t.effectiveStatus === 'Completed'
                ? 'bg-emerald-500'
                : t.effectiveStatus === 'Overdue'
                ? 'bg-rose-500'
                : t.effectiveStatus === 'In Progress'
                ? 'bg-accent-500'
                : 'bg-navy-700';

            return (
              <div key={t.id} className="grid items-center gap-3 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <button type="button" onClick={() => navigate(`/tasks/${t.id}`)} className="truncate text-left text-xs font-bold hover:underline">
                    {t.title}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    {formatDate(t.start_date, 'dd MMM')} → {formatDate(t.due_date, 'dd MMM')} ({t.effectiveStatus})
                  </p>
                </div>
                <div className="relative h-6 rounded-lg bg-slate-100 dark:bg-slate-800 sm:col-span-8">
                  <div
                    className={`absolute top-1 h-4 rounded-md ${barColor}`}
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    title={`${t.title}: ${t.start_date} to ${t.due_date}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Task"
        description={`Delete task "${deleteTarget?.title}"? Project progress will recalculate automatically.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
