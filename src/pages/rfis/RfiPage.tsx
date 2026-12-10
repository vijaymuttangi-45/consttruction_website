import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { Edit, FilePlus2, MessageSquare, Paperclip, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useCompanyMembers, useProjects } from '@/hooks/useCompanyData';
import { advancedConstructionService } from '@/services/advancedConstructionService';
import type { Rfi, RfiStatus } from '@/types/advancedConstruction';
import { formatDate } from '@/utils/formatters';

const nextStatus: Partial<Record<RfiStatus, RfiStatus>> = {
  Draft: 'Submitted',
  Submitted: 'Under Review',
  'Under Review': 'Answered',
  Answered: 'Closed',
  Closed: 'Reopened',
  Reopened: 'Submitted',
};

export function RfiPage() {
  const { activeCompany, activeRole, user } = useAuth();
  const queryClient = useQueryClient();
  const companyId = activeCompany?.id;
  const { data: projects = [] } = useProjects();
  const { data: members = [] } = useCompanyMembers();
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | RfiStatus>('All');
  const [priorityFilter, setPriorityFilter] = useState<'All' | Rfi['priority']>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Rfi | null>(null);
  const [editingRfi, setEditingRfi] = useState<Rfi | null>(null);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    project_id: '',
    title: '',
    question: '',
    category: 'General',
    priority: 'Medium' as Rfi['priority'],
    due_date: '',
    assigned_to: '',
    responsible_party: '',
    related_document_id: '',
    client_visible: false,
  });
  const { data: rfis = [], isLoading, error } = useQuery({
    queryKey: ['rfis', companyId],
    queryFn: () => advancedConstructionService.getRfis(companyId!),
    enabled: Boolean(companyId),
  });
  const { data: comments = [], refetch: refetchComments } = useQuery({
    queryKey: ['rfiComments', companyId, selected?.id],
    queryFn: () => advancedConstructionService.getRfiComments(companyId!, selected!.id),
    enabled: Boolean(companyId && selected),
  });

  function openEdit(rfi: Rfi) {
    setEditingRfi(rfi);
    setForm({
      project_id: rfi.project_id,
      title: rfi.title,
      question: rfi.question,
      category: rfi.category,
      priority: rfi.priority,
      due_date: rfi.due_date || '',
      assigned_to: rfi.assigned_to || '',
      responsible_party: rfi.responsible_party || '',
      related_document_id: rfi.related_document_id || '',
      client_visible: rfi.client_visible,
    });
    setFile(null);
    setSelected(null);
    setCreateOpen(true);
  }

  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rfis.filter((rfi) => {
      if (projectFilter !== 'All' && rfi.project_id !== projectFilter) return false;
      if (statusFilter !== 'All' && rfi.status !== statusFilter) return false;
      if (priorityFilter !== 'All' && rfi.priority !== priorityFilter) return false;
      return !query || `${rfi.rfi_number} ${rfi.title} ${rfi.question} ${rfi.status}`.toLowerCase().includes(query);
    });
  }, [rfis, search, projectFilter, statusFilter, priorityFilter]);
  const columns = useMemo<ColumnDef<Rfi, unknown>[]>(() => [
    { accessorKey: 'rfi_number', header: 'RFI', cell: ({ row }) => <button className="font-bold text-accent-700 hover:underline" onClick={() => setSelected(row.original)}>{row.original.rfi_number}</button> },
    { accessorKey: 'title', header: 'Title', cell: ({ row }) => <div><p className="font-semibold">{row.original.title}</p><p className="text-xs text-slate-500">{projectNames.get(row.original.project_id) || 'Project'}</p></div> },
    { accessorKey: 'priority', header: 'Priority' },
    { accessorKey: 'due_date', header: 'Due', cell: ({ row }) => row.original.due_date ? formatDate(row.original.due_date) : '—' },
    { accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge>{row.original.status}</Badge> },
    { id: 'actions', header: 'Actions', cell: ({ row }) => {
      const status = nextStatus[row.original.status];
      return <div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" icon={<MessageSquare className="h-3.5 w-3.5" />} onClick={() => setSelected(row.original)}>Details</Button>{['admin', 'project_manager', 'site_engineer'].includes(activeRole || '') && row.original.status === 'Draft' && <Button size="sm" variant="ghost" icon={<Edit className="h-3.5 w-3.5" />} onClick={() => openEdit(row.original)}>Edit</Button>}{status && <Button size="sm" variant="accent" onClick={() => setSelected(row.original)}>{status}</Button>}</div>;
    } },
  ], [activeRole, projectNames]);

  const refresh = async () => queryClient.invalidateQueries({ queryKey: ['rfis', companyId] });
  const createRfi = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!companyId || !user) return;
    setSaving(true);
    try {
      let attachmentError: string | null = null;
      if (editingRfi) {
        await advancedConstructionService.updateRfi(editingRfi.id, {
          title: form.title.trim(),
          question: form.question.trim(),
          category: form.category,
          priority: form.priority,
          due_date: form.due_date || null,
          assigned_to: form.assigned_to || null,
          responsible_party: form.responsible_party.trim() || null,
          related_document_id: form.related_document_id || null,
          client_visible: form.client_visible,
        });
        if (file) {
          try {
            await advancedConstructionService.uploadRfiAttachment({
              companyId, projectId: editingRfi.project_id, rfiId: editingRfi.id, file, userId: user.id, clientVisible: form.client_visible,
            });
          } catch (cause) {
            attachmentError = (cause as Error).message;
          }
        }
      } else {
        const created = await advancedConstructionService.createRfi({
          ...form,
          company_id: companyId,
          submitted_by: user.id,
          due_date: form.due_date || null,
          assigned_to: form.assigned_to || null,
          related_document_id: form.related_document_id || null,
        });
        if (file) {
          try {
            await advancedConstructionService.uploadRfiAttachment({
              companyId, projectId: created.project_id, rfiId: created.id, file, userId: user.id, clientVisible: form.client_visible,
            });
          } catch (cause) {
            attachmentError = (cause as Error).message;
          }
        }
      }
      await refresh();
      toast.success(editingRfi ? `Updated ${editingRfi.rfi_number}.` : 'RFI created.');
      if (attachmentError) toast.error(`The RFI was saved, but its attachment could not be uploaded: ${attachmentError}`);
      setCreateOpen(false);
      setEditingRfi(null);
      setFile(null);
      setForm({ project_id: '', title: '', question: '', category: 'General', priority: 'Medium', due_date: '', assigned_to: '', responsible_party: '', related_document_id: '', client_visible: false });
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const transition = async (status: RfiStatus, response?: string) => {
    if (!selected) return;
    setSaving(true);
    try {
      await advancedConstructionService.transitionRfi(selected.id, status, response);
      await refresh();
      setSelected(null);
      toast.success(`RFI moved to ${status}.`);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const addComment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!companyId || !selected || !user) return;
    const formData = new FormData(event.currentTarget);
    try {
      await advancedConstructionService.addRfiComment({
        company_id: companyId,
        rfi_id: selected.id,
        author_id: user.id,
        comment: String(formData.get('comment') || '').trim(),
        client_visible: formData.get('client_visible') === 'on',
      });
      event.currentTarget.reset();
      await refetchComments();
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  };

  const uploadAttachment = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const attachment = event.target.files?.[0];
    if (!companyId || !selected || !user || !attachment) return;
    try {
      await advancedConstructionService.uploadRfiAttachment({
        companyId, projectId: selected.project_id, rfiId: selected.id, file: attachment, userId: user.id, clientVisible: selected.client_visible,
      });
      toast.success('Attachment uploaded.');
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      event.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="RFI Management" subtitle="Raise, assign and track construction clarifications." actions={<Button variant="accent" icon={<FilePlus2 className="h-4 w-4" />} onClick={() => { setForm((value) => ({ ...value, project_id: projects[0]?.id || '' })); setCreateOpen(true); }}>Create RFI</Button>} />
      {error && <div role="alert" className="bt-card border border-rose-300 p-4 text-sm text-rose-700">RFIs could not be loaded: {(error as Error).message}</div>}
      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap">
        <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} className="bt-input pl-9" placeholder="Search RFIs..." /></div>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="bt-input sm:w-56"><option value="All">All projects</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select>
        <select aria-label="Filter by RFI status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'All' | RfiStatus)} className="bt-input sm:w-48"><option value="All">All statuses</option>{(['Draft', 'Submitted', 'Under Review', 'Answered', 'Closed', 'Reopened', 'Overdue'] as RfiStatus[]).map((status) => <option key={status} value={status}>{status}</option>)}</select>
        <select aria-label="Filter by RFI priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as 'All' | Rfi['priority'])} className="bt-input sm:w-40"><option value="All">All priorities</option>{(['Low', 'Medium', 'High', 'Critical'] as Rfi['priority'][]).map((priority) => <option key={priority} value={priority}>{priority}</option>)}</select>
      </div>
      {isLoading ? <div className="bt-card p-8 text-center text-sm text-slate-500">Loading RFIs…</div> : filtered.length ? <DataTable data={filtered} columns={columns} /> : <EmptyState icon={<FilePlus2 className="h-7 w-7" />} title="No RFIs yet" description="Create an RFI to record a project question and track its response." actionLabel="Create RFI" onAction={() => setCreateOpen(true)} />}

      <Modal open={createOpen} onClose={() => { setCreateOpen(false); setEditingRfi(null); }} title={editingRfi ? `Edit ${editingRfi.rfi_number}` : 'Create RFI'} size="lg">
        <form className="space-y-4" onSubmit={createRfi}>
          <label className="block"><span className="bt-label">Project</span><select required className="bt-input" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}><option value="">Select project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="block"><span className="bt-label">Title</span><input required maxLength={180} className="bt-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className="block"><span className="bt-label">Question / Description</span><textarea required rows={4} className="bt-input" value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label><span className="bt-label">Category</span><select className="bt-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{['General', 'Design', 'Structural', 'Electrical', 'Mechanical', 'Materials', 'Safety', 'Other'].map((value) => <option key={value}>{value}</option>)}</select></label>
            <label><span className="bt-label">Priority</span><select className="bt-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Rfi['priority'] })}>{['Low', 'Medium', 'High', 'Critical'].map((value) => <option key={value}>{value}</option>)}</select></label>
            <label><span className="bt-label">Response due date</span><input type="date" className="bt-input" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></label>
            <label><span className="bt-label">Assigned team member</span><select className="bt-input" value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}><option value="">Unassigned</option>{members.map((member) => <option key={member.user_id} value={member.user_id}>{member.profile?.full_name || member.user_id}</option>)}</select></label>
          </div>
          <label className="block"><span className="bt-label">Responsible contractor / consultant</span><input className="bt-input" value={form.responsible_party} onChange={(e) => setForm({ ...form, responsible_party: e.target.value })} /></label>
          <label className="block"><span className="bt-label">Related drawing or document (optional ID)</span><input className="bt-input" value={form.related_document_id} onChange={(e) => setForm({ ...form, related_document_id: e.target.value })} placeholder="Document ID" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.client_visible} onChange={(e) => setForm({ ...form, client_visible: e.target.checked })} />Visible to assigned client</label>
          <label className="block"><span className="bt-label">Attachment (optional)</span><input type="file" className="bt-input" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setCreateOpen(false); setEditingRfi(null); }}>Cancel</Button><Button type="submit" variant="accent" loading={saving}>{editingRfi ? 'Save changes' : 'Save RFI'}</Button></div>
        </form>
      </Modal>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.rfi_number || 'RFI Details'} size="lg">
        {selected && <div className="space-y-4">
          <div><h3 className="font-bold">{selected.title}</h3><p className="mt-1 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{selected.question}</p><p className="mt-2 text-xs text-slate-500">{projectNames.get(selected.project_id)} · {selected.priority} · due {selected.due_date ? formatDate(selected.due_date) : 'not set'}</p></div>
          {selected.response && <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800"><b>Response</b><p className="mt-1 whitespace-pre-wrap">{selected.response}</p></div>}
          <div className="flex flex-wrap gap-2">
            {nextStatus[selected.status] === 'Answered' && <form className="flex min-w-full gap-2" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget); void transition('Answered', String(data.get('response') || '')); }}><textarea required name="response" className="bt-input" placeholder="Enter the response" /><Button type="submit" loading={saving}>Answer RFI</Button></form>}
            {nextStatus[selected.status] && nextStatus[selected.status] !== 'Answered' && <Button loading={saving} onClick={() => void transition(nextStatus[selected.status]!)}>{nextStatus[selected.status]}</Button>}
          </div>
          <div><h4 className="mb-2 flex items-center gap-2 font-semibold"><MessageSquare className="h-4 w-4" />Discussion</h4>{comments.map((comment) => <div key={comment.id} className="mb-2 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800"><p>{comment.comment}</p><p className="mt-1 text-[11px] text-slate-500">{formatDate(comment.created_at)}{comment.client_visible ? ' · client visible' : ''}</p></div>)}<form onSubmit={addComment} className="space-y-2"><textarea required name="comment" className="bt-input" placeholder="Add a comment…" /><label className="flex items-center gap-2 text-xs"><input type="checkbox" name="client_visible" />Visible to client</label><Button type="submit" size="sm">Add comment</Button></form></div>
          <label className="flex items-center gap-2 text-sm"><Paperclip className="h-4 w-4" />Attach file<input type="file" className="max-w-56 text-xs" onChange={uploadAttachment} /></label>
        </div>}
      </Modal>
    </div>
  );
}
