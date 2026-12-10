import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useProjects, useWorkers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { generateCode } from '@/utils/formatters';
import type { EmploymentStatus, WorkerJobRole } from '@/types/database';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

const ROLES: WorkerJobRole[] = [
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

export function WorkerFormPage() {
  const { workerId } = useParams();
  const isEdit = Boolean(workerId);
  const navigate = useNavigate();
  const { activeCompany } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: workers = [], isLoading: workersLoading, error: workersError } = useWorkers();
  const { data: projects = [], isLoading: projectsLoading, error: projectsError } = useProjects();

  const existing = workers.find((w) => w.id === workerId);

  const [form, setForm] = useState({
    worker_code: generateCode('WRK'),
    full_name: '',
    phone: '',
    email: '',
    address: '',
    job_role: 'Mason' as WorkerJobRole,
    daily_wage: 900,
    assigned_project_id: '',
    joining_date: new Date().toISOString().slice(0, 10),
    employment_status: 'Active' as EmploymentStatus,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit && existing) {
      setForm({
        worker_code: existing.worker_code,
        full_name: existing.full_name,
        phone: existing.phone,
        email: existing.email || '',
        address: existing.address || '',
        job_role: existing.job_role,
        daily_wage: Number(existing.daily_wage),
        assigned_project_id: existing.assigned_project_id || '',
        joining_date: existing.joining_date,
        employment_status: existing.employment_status,
      });
    }
  }, [isEdit, existing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) {
      toast.error('Select a company before saving a worker.');
      return;
    }
    setSaving(true);
    try {
      if (isEdit && existing) {
        await buildtrackService.updateWorker(
          existing.id,
          activeCompany.id,
          {
            full_name: form.full_name.trim(),
            phone: form.phone.trim(),
            email: form.email.trim() || null,
            address: form.address.trim() || null,
            job_role: form.job_role,
            daily_wage: Number(form.daily_wage),
            assigned_project_id: form.assigned_project_id || null,
            joining_date: form.joining_date,
            employment_status: form.employment_status,
          }
        );
        toast.success('Worker updated.');
        await invalidateAll();
        navigate(`/workers/${existing.id}`);
      } else {
        const created = await buildtrackService.createWorker(
          {
            company_id: activeCompany.id,
            worker_code: form.worker_code.trim(),
            full_name: form.full_name.trim(),
            phone: form.phone.trim(),
            email: form.email.trim() || null,
            address: form.address.trim() || null,
            job_role: form.job_role,
            daily_wage: Number(form.daily_wage),
            assigned_project_id: form.assigned_project_id || null,
            joining_date: form.joining_date,
            employment_status: form.employment_status,
          }
        );
        toast.success('Worker added to directory.');
        await invalidateAll();
        navigate(`/workers/${created.id}`);
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (isEdit && workersLoading) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading worker…</div>;
  }

  if (isEdit && workersError) {
    return <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700">Worker data could not be loaded: {(workersError as Error).message}</div>;
  }

  if (isEdit && !existing) {
    return <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700">This worker was not found in the active company.</div>;
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={isEdit ? 'Edit Worker' : 'Add Worker'}
        subtitle="Configure worker profile, trade role, daily wage (₹), and project assignment."
        actions={
          <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/workers')}>
            Back
          </Button>
        }
      />

      <form onSubmit={handleSubmit} className="bt-card space-y-5 p-6">
        {projectsError && <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-sm text-rose-700">Projects could not be loaded. Reload the page before saving so the worker's assignment is not lost.</div>}
        {projectsLoading && <p className="text-sm text-slate-500">Loading company projects…</p>}
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Worker ID / Code</label>
            <input type="text" required disabled={isEdit} value={form.worker_code} onChange={(e) => setForm((f) => ({ ...f, worker_code: e.target.value }))} className="bt-input" />
          </div>
          <div className="sm:col-span-2">
            <label className="bt-label">Full Name</label>
            <input type="text" required value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} placeholder="Venkatesh Rao" className="bt-input" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Phone Number</label>
            <input type="tel" required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 98450 00000" className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Email (Optional)</label>
            <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="bt-input" />
          </div>
        </div>

        <div>
          <label className="bt-label">Address</label>
          <input type="text" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} className="bt-input" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Job Role</label>
            <select value={form.job_role} onChange={(e) => setForm((f) => ({ ...f, job_role: e.target.value as WorkerJobRole }))} className="bt-input">
              {ROLES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Daily Wage (₹ INR)</label>
            <input type="number" min={0} required value={form.daily_wage} onChange={(e) => setForm((f) => ({ ...f, daily_wage: Number(e.target.value) }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Employment Status</label>
            <select value={form.employment_status} onChange={(e) => setForm((f) => ({ ...f, employment_status: e.target.value as EmploymentStatus }))} className="bt-input">
              {['Active', 'Inactive', 'On Leave'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Assigned Project</label>
            <select value={form.assigned_project_id} onChange={(e) => setForm((f) => ({ ...f, assigned_project_id: e.target.value }))} className="bt-input">
              <option value="">Unassigned</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Joining Date</label>
            <input type="date" required value={form.joining_date} onChange={(e) => setForm((f) => ({ ...f, joining_date: e.target.value }))} className="bt-input" />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button variant="outline" onClick={() => navigate('/workers')}>Cancel</Button>
          <Button type="submit" variant="accent" loading={saving} disabled={projectsLoading || Boolean(projectsError)} icon={<Save className="h-4 w-4" />}>
            {isEdit ? 'Save Worker' : 'Add Worker'}
          </Button>
        </div>
      </form>
    </div>
  );
}
