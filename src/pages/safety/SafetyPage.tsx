import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useProjects, useSafetyIncidents, useSafetyInspections, useWorkers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate } from '@/utils/formatters';
import type { SeverityLevel } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { PageHeader } from '@/components/common/EmptyState';

export function SafetyPage() {
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: inspections = [] } = useSafetyInspections();
  const { data: incidents = [] } = useSafetyIncidents();
  const { data: projects = [] } = useProjects();
  const { data: workers = [] } = useWorkers();

  const [tab, setTab] = useState<'inspections' | 'incidents'>('inspections');
  const [insModal, setInsModal] = useState(false);
  const [incModal, setIncModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [insForm, setInsForm] = useState({
    project_id: '',
    inspection_date: new Date().toISOString().slice(0, 10),
    inspection_officer: profile?.full_name || '',
    observation: '',
    severity: 'Medium' as SeverityLevel,
    corrective_action: '',
  });

  const [incForm, setIncForm] = useState({
    project_id: '',
    incident_date: new Date().toISOString().slice(0, 10),
    title: '',
    description: '',
    severity: 'High' as SeverityLevel,
    injured_worker_id: '',
    corrective_action: '',
  });

  const openSafetyIssues = inspections.filter((i) => i.status !== 'Resolved');
  const criticalIssues = openSafetyIssues.filter((i) => i.severity === 'High' || i.severity === 'Critical');

  const handleCreateInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    try {
      await buildtrackService.createSafetyInspection(
        {
          company_id: activeCompany.id,
          project_id: insForm.project_id || projects[0]?.id,
          inspection_date: insForm.inspection_date,
          inspection_officer: insForm.inspection_officer.trim(),
          observation: insForm.observation.trim(),
          severity: insForm.severity,
          corrective_action: insForm.corrective_action.trim(),
          status: 'Open',
          created_by: user?.id || null,
        },
        user?.id,
        profile?.full_name
      );
      await invalidateAll();
      toast.success('Safety inspection logged.');
      setInsModal(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    try {
      await buildtrackService.createSafetyIncident(
        {
          company_id: activeCompany.id,
          project_id: incForm.project_id || projects[0]?.id,
          incident_date: incForm.incident_date,
          title: incForm.title.trim(),
          description: incForm.description.trim(),
          severity: incForm.severity,
          injured_worker_id: incForm.injured_worker_id || null,
          corrective_action: incForm.corrective_action.trim() || null,
          status: 'Reported',
          reported_by: user?.id || null,
        },
        user?.id,
        profile?.full_name
      );
      await invalidateAll();
      toast.success('Safety incident reported & alert sent.');
      setIncModal(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Safety Management"
        subtitle="Manage site safety inspections, hazard observations, incident reports, and corrective actions."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              icon={<AlertTriangle className="h-4 w-4" />}
              onClick={() => {
                setIncForm((f) => ({ ...f, project_id: projects[0]?.id || '' }));
                setIncModal(true);
              }}
            >
              Report Incident
            </Button>
            <Button
              variant="accent"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setInsForm((f) => ({ ...f, project_id: projects[0]?.id || '', inspection_officer: profile?.full_name || '' }));
                setInsModal(true);
              }}
            >
              New Safety Inspection
            </Button>
          </div>
        }
      />

      {/* Prominent Pending Safety Actions Banner */}
      {openSafetyIssues.length > 0 && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 p-4 dark:border-rose-800 dark:bg-rose-950/40">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <h3 className="text-sm font-bold text-rose-900 dark:text-rose-200">
                {openSafetyIssues.length} Pending Safety Action(s) ({criticalIssues.length} High/Critical Severity)
              </h3>
              <p className="mt-0.5 text-xs text-rose-700 dark:text-rose-300">
                Open high/critical safety hazards directly impact your Project Health Score until corrective actions are resolved.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setTab('inspections')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === 'inspections' ? 'bg-navy-900 text-white dark:bg-accent-500' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300'
          }`}
        >
          Safety Inspections ({inspections.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('incidents')}
          className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === 'incidents' ? 'bg-navy-900 text-white dark:bg-accent-500' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300'
          }`}
        >
          Incident Reports ({incidents.length})
        </button>
      </div>

      {tab === 'inspections' ? (
        <div className="space-y-3">
          {inspections.map((ins) => (
            <div key={ins.id} className="bt-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="navy">{ins.project?.name}</Badge>
                  <Badge>{ins.severity}</Badge>
                  <Badge>{ins.status}</Badge>
                  <span className="text-xs text-slate-500">{formatDate(ins.inspection_date)} • Officer: {ins.inspection_officer}</span>
                </div>
                <p className="mt-2 text-sm font-bold text-navy-900 dark:text-white">{ins.observation}</p>
                <p className="mt-1 text-xs text-slate-500">Corrective Action: {ins.corrective_action}</p>
              </div>
              {ins.status !== 'Resolved' && (
                <Button
                  size="sm"
                  variant="accent"
                  icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={async () => {
                    await buildtrackService.updateSafetyInspectionStatus(ins.id, 'Resolved');
                    await invalidateAll();
                    toast.success('Safety observation marked Resolved.');
                  }}
                >
                  Mark Resolved
                </Button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {incidents.map((inc) => (
            <div key={inc.id} className="bt-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="navy">{inc.project?.name}</Badge>
                  <Badge>{inc.severity}</Badge>
                  <Badge>{inc.status}</Badge>
                  <span className="text-xs text-slate-500">{formatDate(inc.incident_date)}</span>
                </div>
                <p className="mt-2 text-sm font-bold">{inc.title}</p>
                <p className="mt-1 text-xs text-slate-500">{inc.description}</p>
              </div>
              {inc.status !== 'Closed' && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={async () => {
                    await buildtrackService.updateSafetyIncidentStatus(inc.id, 'Closed');
                    await invalidateAll();
                    toast.success('Incident closed.');
                  }}
                >
                  Close Incident
                </Button>
              )}
            </div>
          ))}
          {incidents.length === 0 && <div className="bt-card py-10 text-center text-sm text-slate-500">Zero safety incidents recorded.</div>}
        </div>
      )}

      <Modal open={insModal} onClose={() => setInsModal(false)} title="Record Safety Inspection" size="md">
        <form onSubmit={handleCreateInspection} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="bt-label">Project</label>
              <select required value={insForm.project_id} onChange={(e) => setInsForm((f) => ({ ...f, project_id: e.target.value }))} className="bt-input">
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">Inspection Date</label>
              <input type="date" required value={insForm.inspection_date} onChange={(e) => setInsForm((f) => ({ ...f, inspection_date: e.target.value }))} className="bt-input" />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="bt-label">Inspection Officer</label>
              <input type="text" required value={insForm.inspection_officer} onChange={(e) => setInsForm((f) => ({ ...f, inspection_officer: e.target.value }))} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Severity</label>
              <select value={insForm.severity} onChange={(e) => setInsForm((f) => ({ ...f, severity: e.target.value as SeverityLevel }))} className="bt-input">
                {['Low', 'Medium', 'High', 'Critical'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="bt-label">Safety Observation</label>
            <textarea rows={2} required value={insForm.observation} onChange={(e) => setInsForm((f) => ({ ...f, observation: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Corrective Action Required</label>
            <textarea rows={2} required value={insForm.corrective_action} onChange={(e) => setInsForm((f) => ({ ...f, corrective_action: e.target.value }))} className="bt-input" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setInsModal(false)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={saving}>Save Inspection</Button>
          </div>
        </form>
      </Modal>

      <Modal open={incModal} onClose={() => setIncModal(false)} title="Report Safety Incident" size="md">
        <form onSubmit={handleCreateIncident} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="bt-label">Project</label>
              <select required value={incForm.project_id} onChange={(e) => setIncForm((f) => ({ ...f, project_id: e.target.value }))} className="bt-input">
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">Incident Date</label>
              <input type="date" required value={incForm.incident_date} onChange={(e) => setIncForm((f) => ({ ...f, incident_date: e.target.value }))} className="bt-input" />
            </div>
          </div>
          <div>
            <label className="bt-label">Incident Title</label>
            <input type="text" required value={incForm.title} onChange={(e) => setIncForm((f) => ({ ...f, title: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Description</label>
            <textarea rows={2} required value={incForm.description} onChange={(e) => setIncForm((f) => ({ ...f, description: e.target.value }))} className="bt-input" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="bt-label">Severity</label>
              <select value={incForm.severity} onChange={(e) => setIncForm((f) => ({ ...f, severity: e.target.value as SeverityLevel }))} className="bt-input">
                {['Low', 'Medium', 'High', 'Critical'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">Affected Worker (Optional)</label>
              <select value={incForm.injured_worker_id} onChange={(e) => setIncForm((f) => ({ ...f, injured_worker_id: e.target.value }))} className="bt-input">
                <option value="">None</option>
                {workers.map((w) => (
                  <option key={w.id} value={w.id}>{w.full_name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setIncModal(false)}>Cancel</Button>
            <Button type="submit" variant="danger" loading={saving}>Report Incident</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
