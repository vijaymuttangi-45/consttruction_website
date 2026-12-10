import React, { useEffect, useState } from 'react';
import { Camera, Plus, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useProjects, useSiteReports } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { PageHeader } from '@/components/common/EmptyState';

export function SiteMonitoringPage() {
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: reports = [] } = useSiteReports();
  const { data: projects = [] } = useProjects();

  const [projectFilter, setProjectFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [signedImages, setSignedImages] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    project_id: '',
    report_date: new Date().toISOString().slice(0, 10),
    work_completed: '',
    description: '',
    progress_percentage: 50,
    weather: 'Clear (29°C)',
    worker_count: 10,
  });
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);

  const filtered = reports.filter((r) => projectFilter === 'All' || r.project_id === projectFilter);

  useEffect(() => {
    const allPaths = reports.flatMap((r) => r.image_paths || []);
    allPaths.forEach((p) => {
      if (!signedImages[p]) {
        buildtrackService
          .getSignedUrl('site-photos', p)
          .then((url) => setSignedImages((prev) => ({ ...prev, [p]: url })))
          .catch(() => {});
      }
    });
  }, [reports, signedImages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    const projectId = form.project_id || projects[0]?.id;
    if (!projectId) {
      toast.error('Please select a project.');
      return;
    }

    setSubmitting(true);
    try {
      const uploadedPaths: string[] = [];
      for (const file of photoFiles) {
        const path = await buildtrackService.uploadFile('site-photos', activeCompany.id, projectId, file);
        uploadedPaths.push(path);
      }

      await buildtrackService.createSiteReport(
        {
          company_id: activeCompany.id,
          project_id: projectId,
          report_date: form.report_date,
          work_completed: form.work_completed.trim(),
          description: form.description.trim(),
          progress_percentage: Number(form.progress_percentage),
          weather: form.weather,
          worker_count: Number(form.worker_count),
          image_paths: uploadedPaths,
          uploaded_by: user?.id || null,
        },
        user?.id,
        profile?.full_name
      );

      await invalidateAll();
      toast.success('Daily site report & photos published!');
      setModalOpen(false);
      setPhotoFiles([]);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Construction Site Monitoring"
        subtitle="Daily site progress logs, inspection notes, weather conditions, and site photo gallery."
        actions={
          <Button
            variant="accent"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setForm((f) => ({ ...f, project_id: projects[0]?.id || '' }));
              setModalOpen(true);
            }}
          >
            Add Daily Site Report
          </Button>
        }
      />

      <div className="bt-card flex items-center justify-between p-4">
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="bt-input sm:w-64">
          <option value="All">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <span className="text-xs font-semibold text-slate-500">{filtered.length} site report(s)</span>
      </div>

      <div className="space-y-4">
        {filtered.map((r) => (
          <div key={r.id} className="bt-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="navy">{r.project?.name || 'Project'}</Badge>
                  <span className="text-xs text-slate-500">{formatDate(r.report_date)}</span>
                </div>
                <h3 className="mt-1.5 text-lg font-bold text-navy-900 dark:text-white">{r.work_completed}</h3>
              </div>
              <div className="text-right">
                <p className="text-lg font-extrabold text-accent-600">{r.progress_percentage}% Progress</p>
                <p className="text-xs text-slate-500">{r.weather} • {r.worker_count} workers on site</p>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{r.description}</p>

            {r.image_paths && r.image_paths.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {r.image_paths.map((p) => (
                  <div key={p} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
                    {signedImages[p] ? (
                      <img src={signedImages[p]} alt="Site progress" className="h-32 w-full object-cover" />
                    ) : (
                      <div className="flex h-32 items-center justify-center text-xs text-slate-400">
                        <Camera className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="bt-card py-12 text-center text-sm text-slate-500">No site monitoring reports yet.</div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Daily Site Report" size="md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="bt-label">Project</label>
              <select required value={form.project_id} onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value }))} className="bt-input">
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">Report Date</label>
              <input type="date" required value={form.report_date} onChange={(e) => setForm((f) => ({ ...f, report_date: e.target.value }))} className="bt-input" />
            </div>
          </div>
          <div>
            <label className="bt-label">Work Completed Summary</label>
            <input type="text" required value={form.work_completed} onChange={(e) => setForm((f) => ({ ...f, work_completed: e.target.value }))} placeholder="5th Floor Beam Shuttering & Rebar" className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Detailed Engineer Observations</label>
            <textarea rows={3} required value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="bt-input" />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="bt-label">Progress (%)</label>
              <input type="number" min={0} max={100} required value={form.progress_percentage} onChange={(e) => setForm((f) => ({ ...f, progress_percentage: Number(e.target.value) }))} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Weather</label>
              <input type="text" value={form.weather} onChange={(e) => setForm((f) => ({ ...f, weather: e.target.value }))} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Workers On Site</label>
              <input type="number" min={0} value={form.worker_count} onChange={(e) => setForm((f) => ({ ...f, worker_count: Number(e.target.value) }))} className="bt-input" />
            </div>
          </div>
          <div>
            <label className="bt-label">Upload Site Photos</label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 p-4 text-xs font-semibold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
              <Upload className="h-4 w-4" />
              {photoFiles.length > 0 ? `${photoFiles.length} image(s) selected` : 'Select site photographs (JPG/PNG)'}
              <input type="file" multiple accept="image/*" onChange={(e) => setPhotoFiles(Array.from(e.target.files || []))} className="hidden" />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={submitting}>Publish Report</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
