import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useProjects, useTasks, useWorkers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { generateCode } from '@/utils/formatters';
import type { TaskPriority, TaskStatus } from '@/types/database';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function TaskFormPage() {
  const { taskId } = useParams();
  const isEdit = Boolean(taskId);
  const navigate = useNavigate();
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: tasks = [] } = useTasks();
  const { data: projects = [] } = useProjects();
  const { data: workers = [] } = useWorkers();

  const existing = tasks.find((t) => t.id === taskId);

  const [form, setForm] = useState({
    task_code: generateCode('TSK'),
    project_id: '',
    title: '',
    description: '',
    assigned_worker_id: '',
    start_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
    priority: 'Medium' as TaskPriority,
    status: 'Pending' as TaskStatus,
    estimated_duration: 5,
    weight: 1,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit && existing) {
      setForm({
        task_code: existing.task_code,
        project_id: existing.project_id,
        title: existing.title,
        description: existing.description || '',
        assigned_worker_id: existing.assigned_worker_id || '',
        start_date: existing.start_date,
        due_date: existing.due_date,
        priority: existing.priority,
        status: existing.status,
        estimated_duration: existing.estimated_duration,
        weight: existing.weight,
      });
    } else if (projects[0] && !form.project_id) {
      setForm((f) => ({ ...f, project_id: projects[0].id }));
    }
  }, [isEdit, existing, projects, form.project_id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    try {
      if (isEdit && existing) {
        await buildtrackService.updateTask(
          existing.id,
          activeCompany.id,
          {
            project_id: form.project_id,
            title: form.title.trim(),
            description: form.description.trim() || null,
            assigned_worker_id: form.assigned_worker_id || null,
            start_date: form.start_date,
            due_date: form.due_date,
            priority: form.priority,
            status: form.status,
            estimated_duration: Number(form.estimated_duration),
            weight: Number(form.weight),
          },
          user?.id,
          profile?.full_name
        );
        toast.success('Task updated.');
        await invalidateAll();
        navigate(`/tasks/${existing.id}`);
      } else {
        const created = await buildtrackService.createTask(
          {
            company_id: activeCompany.id,
            task_code: form.task_code.trim(),
            project_id: form.project_id || projects[0]?.id,
            title: form.title.trim(),
            description: form.description.trim() || null,
            assigned_worker_id: form.assigned_worker_id || null,
            start_date: form.start_date,
            due_date: form.due_date,
            priority: form.priority,
            status: form.status,
            estimated_duration: Number(form.estimated_duration),
            weight: Number(form.weight),
            created_by: user?.id || null,
          },
          user?.id,
          profile?.full_name
        );
        toast.success('Task created!');
        await invalidateAll();
        navigate(`/tasks/${created.id}`);
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={isEdit ? 'Edit Task' : 'Create Task'}
        subtitle="Define task schedule, worker assignment, priority, and duration weight."
        actions={<Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/tasks')}>Back</Button>}
      />

      <form onSubmit={handleSubmit} className="bt-card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Task Code</label>
            <input type="text" required disabled={isEdit} value={form.task_code} onChange={(e) => setForm((f) => ({ ...f, task_code: e.target.value }))} className="bt-input" />
          </div>
          <div className="sm:col-span-2">
            <label className="bt-label">Task Title</label>
            <input type="text" required value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Column Reinforcement — 5th Floor" className="bt-input" />
          </div>
        </div>

        <div>
          <label className="bt-label">Description</label>
          <textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="bt-input" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Project</label>
            <select required value={form.project_id} onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value }))} className="bt-input">
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Assigned Worker</label>
            <select value={form.assigned_worker_id} onChange={(e) => setForm((f) => ({ ...f, assigned_worker_id: e.target.value }))} className="bt-input">
              <option value="">Unassigned</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>{w.full_name} ({w.job_role})</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="bt-label">Start Date</label>
            <input type="date" required value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Due Date</label>
            <input type="date" required value={form.due_date} onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Priority</label>
            <select value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value as TaskPriority }))} className="bt-input">
              {['Low', 'Medium', 'High', 'Critical'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Status</label>
            <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as TaskStatus }))} className="bt-input">
              {['Pending', 'In Progress', 'Completed', 'Overdue'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Estimated Duration (Days)</label>
            <input type="number" min={1} required value={form.estimated_duration} onChange={(e) => setForm((f) => ({ ...f, estimated_duration: Number(e.target.value) }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Progress Weight</label>
            <input type="number" min={0.5} step="0.5" required value={form.weight} onChange={(e) => setForm((f) => ({ ...f, weight: Number(e.target.value) }))} className="bt-input" />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button variant="outline" onClick={() => navigate('/tasks')}>Cancel</Button>
          <Button type="submit" variant="accent" loading={saving} icon={<Save className="h-4 w-4" />}>
            {isEdit ? 'Save Task' : 'Create Task'}
          </Button>
        </div>
      </form>
    </div>
  );
}
