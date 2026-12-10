import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { Camera, ClipboardCheck, CloudUpload, Edit, Plus, Search, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects, useWorkers } from '@/hooks/useCompanyData';
import { advancedConstructionService } from '@/services/advancedConstructionService';
import { offlinePunchStore } from '@/services/offlinePunchStore';
import type { PunchListItem, PunchListStatus, WorkflowPriority } from '@/types/advancedConstruction';
import { formatDate } from '@/utils/formatters';

const nextStatus: Partial<Record<PunchListStatus, PunchListStatus>> = {
  Open: 'Assigned',
  Assigned: 'In Progress',
  'In Progress': 'Ready for Inspection',
  Reopened: 'In Progress',
  Resolved: 'Closed',
  Closed: 'Reopened',
};

export function PunchListPage() {
  const { activeCompany, activeRole, user } = useAuth();
  const queryClient = useQueryClient();
  const companyId = activeCompany?.id;
  const { data: projects = [] } = useProjects();
  const { data: workers = [] } = useWorkers();
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | PunchListStatus>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | WorkflowPriority>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PunchListItem | null>(null);
  const [inspectionTarget, setInspectionTarget] = useState<PunchListItem | null>(null);
  const [attachmentTarget, setAttachmentTarget] = useState<PunchListItem | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [offlineDrafts, setOfflineDrafts] = useState<Awaited<ReturnType<typeof offlinePunchStore.list>>>([]);
  const [offlineProjects, setOfflineProjects] = useState<Array<{ id: string; name: string }>>([]);
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [form, setForm] = useState({
    project_id: '',
    title: '',
    description: '',
    location: '',
    floor_or_room: '',
    category: 'General',
    priority: 'Medium' as WorkflowPriority,
    severity: 'Medium' as WorkflowPriority,
    responsible_worker_id: '',
    responsible_contractor: '',
    due_date: '',
    target_completion_date: '',
    client_visible: false,
  });
  const { data: items = [], isLoading, error } = useQuery({
    queryKey: ['punchList', companyId],
    queryFn: () => advancedConstructionService.getPunchList(companyId!),
    enabled: Boolean(companyId),
  });
  const availableProjects = projects.length ? projects : offlineProjects;
  const projectNames = useMemo(() => new Map(availableProjects.map((project) => [project.id, project.name])), [availableProjects]);
  const workerNames = useMemo(() => new Map(workers.map((worker) => [worker.id, worker.full_name])), [workers]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => (projectFilter === 'All' || item.project_id === projectFilter)
      && (statusFilter === 'All' || item.status === statusFilter)
      && (priorityFilter === 'All' || item.priority === priorityFilter)
      && (!query || `${item.item_number} ${item.title} ${item.description} ${item.location} ${item.status} ${item.responsible_contractor || ''} ${workerNames.get(item.responsible_worker_id || '') || ''}`.toLowerCase().includes(query)));
  }, [items, projectFilter, search, statusFilter, priorityFilter, workerNames]);
  const assignableWorkers = workers.filter((worker) => worker.id === form.responsible_worker_id
    || (worker.employment_status === 'Active' && (!worker.assigned_project_id || worker.assigned_project_id === form.project_id)));
  function openEdit(item: PunchListItem) {
    setEditingItem(item);
    setForm({
      project_id: item.project_id,
      title: item.title,
      description: item.description,
      location: item.location,
      floor_or_room: item.floor_or_room || '',
      category: item.category,
      priority: item.priority,
      severity: item.severity,
      responsible_worker_id: item.responsible_worker_id || '',
      responsible_contractor: item.responsible_contractor || '',
      due_date: item.due_date || '',
      target_completion_date: item.target_completion_date || '',
      client_visible: item.client_visible,
    });
    setFile(null);
    setCreateOpen(true);
  }
  const columns = useMemo<ColumnDef<PunchListItem, unknown>[]>(() => [
    { accessorKey: 'item_number', header: 'Item', cell: ({ row }) => <span className="font-bold">{row.original.item_number}</span> },
    { accessorKey: 'title', header: 'Issue', cell: ({ row }) => <div><p className="font-semibold">{row.original.title}</p><p className="text-xs text-slate-500">{row.original.location}{row.original.floor_or_room ? ` · ${row.original.floor_or_room}` : ''} · {projectNames.get(row.original.project_id)}</p></div> },
    { accessorKey: 'responsible_worker_id', header: 'Assigned to', cell: ({ row }) => row.original.responsible_worker_id ? workerNames.get(row.original.responsible_worker_id) || 'Assigned worker' : row.original.responsible_contractor || 'Unassigned' },
    { accessorKey: 'due_date', header: 'Due', cell: ({ row }) => row.original.due_date ? formatDate(row.original.due_date) : '—' },
    { accessorKey: 'priority', header: 'Priority' },
    { accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge>{row.original.status}</Badge> },
    { id: 'actions', header: 'Actions', cell: ({ row }) => <div className="flex flex-wrap gap-1">
      {!['Resolved', 'Closed'].includes(row.original.status) && ['admin', 'project_manager', 'site_engineer', 'supervisor'].includes(activeRole || '') ? <Button size="sm" variant="ghost" icon={<Edit className="h-3.5 w-3.5" />} onClick={() => openEdit(row.original)}>Edit</Button> : null}
      {row.original.status === 'Ready for Inspection' ? <Button size="sm" variant="accent" icon={<ClipboardCheck className="h-3.5 w-3.5" />} onClick={() => { setInspectionTarget(row.original); setInspectionNotes(''); }}>Inspect</Button> : nextStatus[row.original.status] ? <Button size="sm" variant="outline" onClick={() => void moveStatus(row.original, nextStatus[row.original.status]!)}>{nextStatus[row.original.status]}</Button> : null}
      <Button size="sm" variant="ghost" icon={<Camera className="h-3.5 w-3.5" />} onClick={() => setAttachmentTarget(row.original)}>Photo</Button>
    </div> },
  ], [activeRole, projectNames, workerNames]);

  useEffect(() => {
    if (!companyId) return;
    const cacheKey = `buildtrack-offline-projects-${companyId}`;
    if (projects.length) {
      const cached = projects.map(({ id, name }) => ({ id, name }));
      localStorage.setItem(cacheKey, JSON.stringify(cached));
      setOfflineProjects(cached);
    } else {
      try {
        const stored = localStorage.getItem(cacheKey);
        if (stored) setOfflineProjects(JSON.parse(stored) as Array<{ id: string; name: string }>);
      } catch {
        setOfflineProjects([]);
      }
    }
  }, [companyId, projects]);

  useEffect(() => {
    if (!companyId || !user) return;
    let active = true;
    const refreshDrafts = async () => {
      try {
        const drafts = await offlinePunchStore.list(user.id, companyId);
        if (active) setOfflineDrafts(drafts);
      } catch (cause) {
        toast.error((cause as Error).message);
      }
    };
    const handleOnline = () => {
      setIsOnline(true);
      void syncQueuedDrafts();
    };
    const handleOffline = () => setIsOnline(false);
    void refreshDrafts();
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [companyId, user?.id]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['punchList', companyId] });
  }

  async function syncQueuedDrafts() {
    if (!companyId || !user || !navigator.onLine) return;
    try {
      const drafts = await offlinePunchStore.list(user.id, companyId);
      let synced = 0;
      for (const draft of drafts) {
        try {
          await advancedConstructionService.syncOfflinePunchDraft(draft);
          await offlinePunchStore.remove(draft.idempotencyKey);
          synced += 1;
        } catch (cause) {
          await offlinePunchStore.save({ ...draft, error: (cause as Error).message });
        }
      }
      setOfflineDrafts(await offlinePunchStore.list(user.id, companyId));
      if (synced) {
        await refresh();
        toast.success(`${synced} offline punch list ${synced === 1 ? 'item' : 'items'} synced.`);
      }
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  }

  async function moveStatus(item: PunchListItem, status: PunchListStatus) {
    try {
      await advancedConstructionService.transitionPunchListItem(item.id, status);
      await refresh();
      toast.success(`${item.item_number} moved to ${status}.`);
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  }

  const createItem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!companyId || !user) return;
    if (!navigator.onLine) {
      if (editingItem) {
        toast.error('Editing a punch list item requires a network connection.');
        return;
      }
      try {
        const draft = {
          idempotencyKey: crypto.randomUUID(),
          userId: user.id,
          companyId,
          projectId: form.project_id,
          title: form.title.trim(),
          description: form.description.trim(),
          location: form.location.trim(),
          floorOrRoom: form.floor_or_room.trim(),
          priority: form.priority,
          dueDate: form.due_date || null,
          createdAt: new Date().toISOString(),
        };
        await offlinePunchStore.save(draft);
        setOfflineDrafts(await offlinePunchStore.list(user.id, companyId));
        toast.success('Saved on this device. It will sync when your connection returns.');
        setCreateOpen(false);
        return;
      } catch (cause) {
        toast.error((cause as Error).message);
        return;
      }
    }
    setSaving(true);
    try {
      let itemId: string;
      let itemProjectId: string;
      let itemNumber: string;
      if (editingItem) {
        await advancedConstructionService.updatePunchListItem(editingItem.id, {
          project_id: form.project_id,
          title: form.title.trim(),
          description: form.description.trim(),
          location: form.location.trim(),
          floor_or_room: form.floor_or_room.trim() || null,
          category: form.category,
          priority: form.priority,
          severity: form.severity,
          responsible_worker_id: form.responsible_worker_id || null,
          responsible_contractor: form.responsible_contractor.trim() || null,
          due_date: form.due_date || null,
          target_completion_date: form.target_completion_date || null,
          client_visible: form.client_visible,
        });
        itemId = editingItem.id;
        itemProjectId = form.project_id;
        itemNumber = editingItem.item_number;
      } else {
        const created = await advancedConstructionService.createPunchListItem({
          ...form,
          company_id: companyId,
          created_by: user.id,
          responsible_worker_id: form.responsible_worker_id || null,
          responsible_contractor: form.responsible_contractor || null,
          due_date: form.due_date || null,
          target_completion_date: form.target_completion_date || null,
        });
        itemId = created.id;
        itemProjectId = created.project_id;
        itemNumber = created.item_number;
      }
      let photoError: string | null = null;
      if (file) {
        try {
          await advancedConstructionService.uploadPunchListAttachment({
            companyId, projectId: itemProjectId, itemId, photoType: 'defect', file, userId: user.id, clientVisible: form.client_visible,
          });
        } catch (cause) {
          photoError = (cause as Error).message;
        }
      }
      await refresh();
      toast.success(editingItem ? `Updated ${itemNumber}.` : `Created ${itemNumber}.`);
      if (photoError) toast.error(`The item was saved, but its photo could not be uploaded: ${photoError}`);
      setCreateOpen(false);
      setEditingItem(null);
      setFile(null);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const inspect = async (result: 'Passed' | 'Failed') => {
    if (!inspectionTarget) return;
    setSaving(true);
    try {
      await advancedConstructionService.inspectPunchListItem(inspectionTarget.id, result, inspectionNotes);
      await refresh();
      toast.success(result === 'Passed' ? 'Inspection passed; item resolved.' : 'Inspection failed; item reopened.');
      setInspectionTarget(null);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const uploadPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const image = event.target.files?.[0];
    if (!companyId || !user || !attachmentTarget || !image) return;
    try {
      await advancedConstructionService.uploadPunchListAttachment({
        companyId,
        projectId: attachmentTarget.project_id,
        itemId: attachmentTarget.id,
        photoType: attachmentTarget.status === 'Resolved' ? 'after' : 'before',
        file: image,
        userId: user.id,
        clientVisible: attachmentTarget.client_visible,
      });
      toast.success('Photo uploaded.');
      setAttachmentTarget(null);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Punch List" subtitle="Track defects through assignment, correction, inspection and closeout." actions={<Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => { setEditingItem(null); setForm((value) => ({ ...value, project_id: availableProjects[0]?.id || '' })); setCreateOpen(true); }}>Add item</Button>} />
      {!isOnline && <div role="status" className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><WifiOff className="h-4 w-4" />Offline mode: new punch list items are saved locally and queued for sync.</div>}
      {offlineDrafts.length > 0 && <section className="bt-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold">Offline sync queue</h2><p className="text-xs text-slate-500">{offlineDrafts.length} pending on this device</p></div><Button size="sm" variant="outline" icon={<CloudUpload className="h-4 w-4" />} disabled={!isOnline} onClick={() => void syncQueuedDrafts()}>Sync now</Button></div><ul className="mt-3 space-y-2">{offlineDrafts.map((draft) => <li key={draft.idempotencyKey} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800"><p className="font-semibold">{draft.title} · {projectNames.get(draft.projectId) || 'Cached project'}</p><p className="text-xs text-slate-500">Saved {formatDate(draft.createdAt)} · waiting for connection</p>{draft.error && <p className="mt-1 text-xs text-rose-600">Sync failed: {draft.error}</p>}</li>)}</ul></section>}
      {error && <div role="alert" className="bt-card border border-rose-300 p-4 text-sm text-rose-700">Punch list could not be loaded: {(error as Error).message}</div>}
      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap"><div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} className="bt-input pl-9" placeholder="Search issues or locations..." /></div><select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="bt-input sm:w-56"><option value="All">All projects</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select><select aria-label="Filter by punch list status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'All' | PunchListStatus)} className="bt-input sm:w-52"><option value="All">All statuses</option>{(['Open', 'Assigned', 'In Progress', 'Ready for Inspection', 'Resolved', 'Closed', 'Reopened'] as PunchListStatus[]).map((status) => <option key={status} value={status}>{status}</option>)}</select><select aria-label="Filter by punch list priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as 'All' | WorkflowPriority)} className="bt-input sm:w-40"><option value="All">All priorities</option>{(['Low', 'Medium', 'High', 'Critical'] as WorkflowPriority[]).map((priority) => <option key={priority} value={priority}>{priority}</option>)}</select></div>
      {isLoading ? <div className="bt-card p-8 text-center text-sm text-slate-500">Loading punch list…</div> : filtered.length ? <DataTable data={filtered} columns={columns} /> : <EmptyState icon={<ClipboardCheck className="h-7 w-7" />} title="No punch list items" description="Record an issue and assign it to a responsible worker or contractor." actionLabel="Add item" onAction={() => { setForm((value) => ({ ...value, project_id: availableProjects[0]?.id || '' })); setCreateOpen(true); }} />}

      <Modal open={createOpen} onClose={() => { setCreateOpen(false); setEditingItem(null); }} title={editingItem ? `Edit ${editingItem.item_number}` : isOnline ? 'Create punch list item' : 'Save offline punch list item'} size="lg">
        <form className="space-y-4" onSubmit={createItem}>
          <label className="block"><span className="bt-label">Project</span><select required className="bt-input" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value, responsible_worker_id: '' })}><option value="">Select project</option>{availableProjects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="block"><span className="bt-label">Issue title</span><input required className="bt-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className="block"><span className="bt-label">Description</span><textarea required className="bt-input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2"><label><span className="bt-label">Location / building section</span><input required className="bt-input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label><label><span className="bt-label">Floor / room</span><input className="bt-input" value={form.floor_or_room} onChange={(e) => setForm({ ...form, floor_or_room: e.target.value })} /></label><label><span className="bt-label">Priority</span><select className="bt-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as WorkflowPriority })}>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select></label>{isOnline && <label><span className="bt-label">Responsible worker</span><select className="bt-input" value={form.responsible_worker_id} onChange={(e) => setForm({ ...form, responsible_worker_id: e.target.value })}><option value="">Unassigned</option>{assignableWorkers.map((worker) => <option key={worker.id} value={worker.id}>{worker.full_name} · {worker.job_role}</option>)}</select></label>}<label><span className="bt-label">Due date</span><input type="date" className="bt-input" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></label>{isOnline && <label><span className="bt-label">Target completion</span><input type="date" className="bt-input" value={form.target_completion_date} onChange={(e) => setForm({ ...form, target_completion_date: e.target.value })} /></label>}</div>
          {isOnline && <><label className="block"><span className="bt-label">Responsible contractor (if not a worker)</span><input className="bt-input" value={form.responsible_contractor} onChange={(e) => setForm({ ...form, responsible_contractor: e.target.value })} /></label><label className="block"><span className="bt-label">Defect photo (optional)</span><input type="file" accept="image/*" className="bt-input" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label></>}
          {isOnline && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.client_visible} onChange={(e) => setForm({ ...form, client_visible: e.target.checked })} />Visible to assigned client</label>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setCreateOpen(false); setEditingItem(null); }}>Cancel</Button><Button type="submit" variant="accent" loading={saving}>{editingItem ? 'Save changes' : isOnline ? 'Save item' : 'Save on device'}</Button></div>
        </form>
      </Modal>
      <Modal open={Boolean(inspectionTarget)} onClose={() => setInspectionTarget(null)} title={`Inspect ${inspectionTarget?.item_number || 'item'}`}>
        <div className="space-y-4"><p className="text-sm">Record a dated inspection result. A failed inspection reopens the item.</p><textarea className="bt-input" rows={3} value={inspectionNotes} onChange={(e) => setInspectionNotes(e.target.value)} placeholder="Inspection comments" /><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setInspectionTarget(null)}>Cancel</Button><Button variant="danger" loading={saving} onClick={() => void inspect('Failed')}>Fail and reopen</Button><Button variant="accent" loading={saving} onClick={() => void inspect('Passed')}>Pass inspection</Button></div></div>
      </Modal>
      <Modal open={Boolean(attachmentTarget)} onClose={() => setAttachmentTarget(null)} title={`Add photo — ${attachmentTarget?.item_number || ''}`}>
        <label className="block"><span className="bt-label">Choose photo</span><input type="file" accept="image/*" className="bt-input" onChange={uploadPhoto} /></label>
      </Modal>
    </div>
  );
}
