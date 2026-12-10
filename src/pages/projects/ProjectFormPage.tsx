import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useCompanyMembers, useInvalidateAll, useProjects } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { generateCode } from '@/utils/formatters';
import type { ProjectStatus } from '@/types/database';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function ProjectFormPage() {
  const { projectId } = useParams();
  const isEdit = Boolean(projectId);
  const navigate = useNavigate();
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: projects = [] } = useProjects();
  const { data: members = [] } = useCompanyMembers();

  const existing = projects.find((p) => p.id === projectId);

  const [form, setForm] = useState({
    project_code: generateCode('PRJ'),
    name: '',
    description: '',
    client_name: '',
    site_location: '',
    project_manager_id: user?.id || '',
    start_date: new Date().toISOString().slice(0, 10),
    expected_completion_date: new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10),
    total_budget: 5000000,
    status: 'Planning' as ProjectStatus,
    progress_percentage: 0,
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit && existing) {
      setForm({
        project_code: existing.project_code,
        name: existing.name,
        description: existing.description || '',
        client_name: existing.client_name,
        site_location: existing.site_location,
        project_manager_id: existing.project_manager_id || '',
        start_date: existing.start_date,
        expected_completion_date: existing.expected_completion_date,
        total_budget: Number(existing.total_budget),
        status: existing.status,
        progress_percentage: Number(existing.progress_percentage),
      });
    }
  }, [isEdit, existing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    if (form.expected_completion_date < form.start_date) {
      toast.error('Expected completion date cannot be earlier than start date.');
      return;
    }

    setSaving(true);
    try {
      let imagePath = existing?.image_url || null;
      if (imageFile) {
        imagePath = await buildtrackService.uploadFile('project-images', activeCompany.id, 'covers', imageFile);
      }

      if (isEdit && existing) {
        await buildtrackService.updateProject(
          existing.id,
          activeCompany.id,
          {
            name: form.name.trim(),
            description: form.description.trim() || null,
            client_name: form.client_name.trim(),
            site_location: form.site_location.trim(),
            project_manager_id: form.project_manager_id || null,
            start_date: form.start_date,
            expected_completion_date: form.expected_completion_date,
            status: form.status,
            progress_percentage: Number(form.progress_percentage),
            image_url: imagePath,
          },
          user?.id,
          profile?.full_name
        );
        if (Number(form.total_budget) !== Number(existing.total_budget)) {
          await buildtrackService.reviseProjectBudget(existing.id, Number(form.total_budget), 'Updated via Edit Project form');
        }
        toast.success('Project updated successfully.');
        await invalidateAll();
        navigate(`/projects/${existing.id}`);
      } else {
        const created = await buildtrackService.createProject(
          {
            company_id: activeCompany.id,
            project_code: form.project_code.trim(),
            name: form.name.trim(),
            description: form.description.trim() || null,
            client_name: form.client_name.trim(),
            site_location: form.site_location.trim(),
            project_manager_id: form.project_manager_id || null,
            start_date: form.start_date,
            expected_completion_date: form.expected_completion_date,
            total_budget: Number(form.total_budget),
            status: form.status,
            progress_percentage: Number(form.progress_percentage),
            image_url: imagePath,
            created_by: user?.id || null,
          },
          profile?.full_name
        );
        toast.success('Project created!');
        await invalidateAll();
        navigate(`/projects/${created.id}`);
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
        title={isEdit ? 'Edit Project' : 'Create New Project'}
        subtitle="Configure project scope, timeline, project manager, and approved INR budget."
        actions={
          <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/projects')}>
            Back to Projects
          </Button>
        }
      />

      <form onSubmit={handleSubmit} className="bt-card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Project Code</label>
            <input
              type="text"
              required
              disabled={isEdit}
              value={form.project_code}
              onChange={(e) => setForm((f) => ({ ...f, project_code: e.target.value }))}
              className="bt-input"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="bt-label">Project Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g., GreenPark Residential Towers"
              className="bt-input"
            />
          </div>
        </div>

        <div>
          <label className="bt-label">Description</label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Scope of civil, structural, and MEP works..."
            className="bt-input"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Client Name</label>
            <input
              type="text"
              required
              value={form.client_name}
              onChange={(e) => setForm((f) => ({ ...f, client_name: e.target.value }))}
              placeholder="Client / Developer Name"
              className="bt-input"
            />
          </div>
          <div>
            <label className="bt-label">Site Location</label>
            <input
              type="text"
              required
              value={form.site_location}
              onChange={(e) => setForm((f) => ({ ...f, site_location: e.target.value }))}
              placeholder="City / Sector / Plot"
              className="bt-input"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Project Manager</label>
            <select
              value={form.project_manager_id}
              onChange={(e) => setForm((f) => ({ ...f, project_manager_id: e.target.value }))}
              className="bt-input"
            >
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.profile?.full_name || m.user_id} ({m.role})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Start Date</label>
            <input
              type="date"
              required
              value={form.start_date}
              onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
              className="bt-input"
            />
          </div>
          <div>
            <label className="bt-label">Expected Completion</label>
            <input
              type="date"
              required
              value={form.expected_completion_date}
              onChange={(e) => setForm((f) => ({ ...f, expected_completion_date: e.target.value }))}
              className="bt-input"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Total Budget (₹ INR)</label>
            <input
              type="number"
              min={0}
              step="1000"
              required
              value={form.total_budget}
              onChange={(e) => setForm((f) => ({ ...f, total_budget: Number(e.target.value) }))}
              className="bt-input"
            />
          </div>
          <div>
            <label className="bt-label">Project Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ProjectStatus }))}
              className="bt-input"
            >
              {['Planning', 'Not Started', 'In Progress', 'On Hold', 'Completed', 'Delayed'].map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Initial / Current Progress (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={form.progress_percentage}
              onChange={(e) => setForm((f) => ({ ...f, progress_percentage: Number(e.target.value) }))}
              className="bt-input"
            />
          </div>
        </div>

        <div>
          <label className="bt-label">Project Site Image (Optional)</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setImageFile(e.target.files?.[0] || null)}
            className="bt-input"
          />
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button variant="outline" onClick={() => navigate('/projects')}>
            Cancel
          </Button>
          <Button type="submit" variant="accent" loading={saving} icon={<Save className="h-4 w-4" />}>
            {isEdit ? 'Save Project' : 'Create Project'}
          </Button>
        </div>
      </form>
    </div>
  );
}
