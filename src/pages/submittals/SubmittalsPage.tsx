import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { CheckCircle2, FilePlus2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useCompanyMembers, useProjects, useSuppliers } from '@/hooks/useCompanyData';
import { advancedConstructionService } from '@/services/advancedConstructionService';
import type { Submittal, SubmittalStatus } from '@/types/advancedConstruction';
import { formatDate } from '@/utils/formatters';

const reviewDecisions: SubmittalStatus[] = ['Approved', 'Approved as Noted', 'Revise and Resubmit', 'Rejected'];

export function SubmittalsPage() {
  const { activeCompany, activeRole, user } = useAuth();
  const queryClient = useQueryClient();
  const companyId = activeCompany?.id;
  const { data: projects = [] } = useProjects();
  const { data: suppliers = [] } = useSuppliers();
  const { data: members = [] } = useCompanyMembers();
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | SubmittalStatus>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingSubmittal, setEditingSubmittal] = useState<Submittal | null>(null);
  const [revisionTarget, setRevisionTarget] = useState<Submittal | null>(null);
  const [reviewTarget, setReviewTarget] = useState<Submittal | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ project_id: '', title: '', submittal_type: 'Product Data', specification_section: '', supplier_id: '', contractor: '', reviewer_id: '', required_approval_date: '', client_visible: false });
  const [review, setReview] = useState({ decision: 'Approved' as SubmittalStatus, comments: '', client_visible: false });
  const { data: submittals = [], isLoading, error } = useQuery({
    queryKey: ['submittals', companyId],
    queryFn: () => advancedConstructionService.getSubmittals(companyId!),
    enabled: Boolean(companyId),
  });
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects]);
  function openEdit(submittal: Submittal) {
    setEditingSubmittal(submittal);
    setForm({
      project_id: submittal.project_id,
      title: submittal.title,
      submittal_type: submittal.submittal_type,
      specification_section: submittal.specification_section || '',
      supplier_id: submittal.supplier_id || '',
      contractor: submittal.contractor || '',
      reviewer_id: submittal.reviewer_id || '',
      required_approval_date: submittal.required_approval_date || '',
      client_visible: submittal.client_visible,
    });
    setFile(null);
    setCreateOpen(true);
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return submittals.filter((item) => (projectFilter === 'All' || item.project_id === projectFilter)
      && (statusFilter === 'All' || item.status === statusFilter)
      && (!query || `${item.submittal_number} ${item.title} ${item.submittal_type} ${item.status}`.toLowerCase().includes(query)));
  }, [submittals, search, projectFilter, statusFilter]);
  const columns = useMemo<ColumnDef<Submittal, unknown>[]>(() => [
    { accessorKey: 'submittal_number', header: 'Submittal', cell: ({ row }) => <span className="font-bold">{row.original.submittal_number}</span> },
    { accessorKey: 'title', header: 'Title', cell: ({ row }) => <div><p className="font-semibold">{row.original.title}</p><p className="text-xs text-slate-500">{projectNames.get(row.original.project_id)} · Rev {row.original.current_revision}</p></div> },
    { accessorKey: 'submittal_type', header: 'Type' },
    { accessorKey: 'required_approval_date', header: 'Required', cell: ({ row }) => row.original.required_approval_date ? formatDate(row.original.required_approval_date) : '—' },
    { accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge>{row.original.status}</Badge> },
    { id: 'actions', header: 'Actions', cell: ({ row }) => <div className="flex flex-wrap gap-1">
      {row.original.status === 'Draft' && (activeRole === 'admin' || activeRole === 'project_manager' || activeRole === 'site_engineer') ? <Button size="sm" variant="ghost" onClick={() => openEdit(row.original)}>Edit</Button> : null}
      {row.original.status === 'Draft' || row.original.status === 'Revise and Resubmit' ? <Button size="sm" onClick={() => setRevisionTarget(row.original)}>Submit revision</Button> : null}
      {row.original.status === 'Submitted' && (activeRole === 'admin' || activeRole === 'project_manager') ? <Button size="sm" variant="outline" onClick={() => void setUnderReview(row.original.id)}>Start review</Button> : null}
      {['Submitted', 'Under Review'].includes(row.original.status) && (activeRole === 'admin' || activeRole === 'project_manager') ? <Button size="sm" variant="accent" icon={<CheckCircle2 className="h-3.5 w-3.5" />} onClick={() => { setReviewTarget(row.original); setReview({ decision: 'Approved', comments: '', client_visible: row.original.client_visible }); }}>Review</Button> : null}
    </div> },
  ], [activeRole, projectNames]);

  async function setUnderReview(id: string) {
    try {
      await advancedConstructionService.startSubmittalReview(id);
      await queryClient.invalidateQueries({ queryKey: ['submittals', companyId] });
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  }

  const createSubmittal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!companyId || !user) return;
    setSaving(true);
    try {
      let submittalId: string;
      let submittalProjectId: string;
      if (editingSubmittal) {
        await advancedConstructionService.updateSubmittal(editingSubmittal.id, {
          title: form.title.trim(),
          submittal_type: form.submittal_type,
          specification_section: form.specification_section || null,
          supplier_id: form.supplier_id || null,
          contractor: form.contractor || null,
          reviewer_id: form.reviewer_id || null,
          required_approval_date: form.required_approval_date || null,
          client_visible: form.client_visible,
        });
        submittalId = editingSubmittal.id;
        submittalProjectId = editingSubmittal.project_id;
      } else {
        const created = await advancedConstructionService.createSubmittal({
          ...form,
          company_id: companyId,
          created_by: user.id,
          specification_section: form.specification_section || null,
          supplier_id: form.supplier_id || null,
          contractor: form.contractor || null,
          reviewer_id: form.reviewer_id || null,
          required_approval_date: form.required_approval_date || null,
        });
        submittalId = created.id;
        submittalProjectId = created.project_id;
      }
      let submissionError: string | null = null;
      if (file) {
        try {
          const revision = await advancedConstructionService.submitSubmittalRevision(submittalId, editingSubmittal ? 'Updated draft attachment' : 'Initial submission');
          await advancedConstructionService.uploadSubmittalAttachment({
            companyId, projectId: submittalProjectId, submittalId, revision, file, userId: user.id, clientVisible: form.client_visible,
          });
        } catch (cause) {
          submissionError = (cause as Error).message;
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['submittals', companyId] });
      toast.success(editingSubmittal ? 'Submittal draft updated.' : 'Submittal created.');
      if (submissionError) toast.error(`The submittal record was saved, but its revision or file workflow failed: ${submissionError}`);
      setCreateOpen(false);
      setEditingSubmittal(null);
      setFile(null);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const submitRevision = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!revisionTarget || !user || !companyId) return;
    const data = new FormData(event.currentTarget);
    const attachment = data.get('file');
    setSaving(true);
    try {
      const revision = await advancedConstructionService.submitSubmittalRevision(revisionTarget.id, String(data.get('description') || ''));
      if (attachment instanceof File && attachment.size) {
        await advancedConstructionService.uploadSubmittalAttachment({
          companyId, projectId: revisionTarget.project_id, submittalId: revisionTarget.id, revision, file: attachment, userId: user.id, clientVisible: revisionTarget.client_visible,
        });
      }
      await queryClient.invalidateQueries({ queryKey: ['submittals', companyId] });
      toast.success(`Submitted revision ${revision}.`);
      setRevisionTarget(null);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const submitReview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!reviewTarget || !companyId) return;
    setSaving(true);
    try {
      await advancedConstructionService.reviewSubmittal(reviewTarget.id, review.decision, review.comments, review.client_visible);
      await queryClient.invalidateQueries({ queryKey: ['submittals', companyId] });
      toast.success(`Submittal ${review.decision.toLowerCase()}.`);
      setReviewTarget(null);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Submittal Management" subtitle="Control technical submissions, revisions and review decisions." actions={<Button variant="accent" icon={<FilePlus2 className="h-4 w-4" />} onClick={() => { setForm((value) => ({ ...value, project_id: projects[0]?.id || '' })); setCreateOpen(true); }}>Create submittal</Button>} />
      {error && <div role="alert" className="bt-card border border-rose-300 p-4 text-sm text-rose-700">Submittals could not be loaded: {(error as Error).message}</div>}
      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row sm:flex-wrap"><div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} className="bt-input pl-9" placeholder="Search submittals..." /></div><select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="bt-input sm:w-56"><option value="All">All projects</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select><select aria-label="Filter by submittal status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'All' | SubmittalStatus)} className="bt-input sm:w-52"><option value="All">All statuses</option>{(['Draft', 'Submitted', 'Under Review', 'Approved', 'Approved as Noted', 'Revise and Resubmit', 'Rejected', 'Closed'] as SubmittalStatus[]).map((status) => <option key={status} value={status}>{status}</option>)}</select></div>
      {isLoading ? <div className="bt-card p-8 text-center text-sm text-slate-500">Loading submittals…</div> : filtered.length ? <DataTable data={filtered} columns={columns} /> : <EmptyState icon={<FilePlus2 className="h-7 w-7" />} title="No submittals" description="Create a product, drawing, sample or specification submittal." actionLabel="Create submittal" onAction={() => setCreateOpen(true)} />}

      <Modal open={createOpen} onClose={() => { setCreateOpen(false); setEditingSubmittal(null); }} title={editingSubmittal ? `Edit ${editingSubmittal.submittal_number}` : 'Create submittal'} size="lg">
        <form className="space-y-4" onSubmit={createSubmittal}>
          <label className="block"><span className="bt-label">Project</span><select required className="bt-input" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}><option value="">Select project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="block"><span className="bt-label">Title</span><input required className="bt-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2"><label><span className="bt-label">Type</span><select className="bt-input" value={form.submittal_type} onChange={(e) => setForm({ ...form, submittal_type: e.target.value })}>{['Product Data', 'Shop Drawing', 'Sample', 'Specification', 'Mockup', 'Other'].map((value) => <option key={value}>{value}</option>)}</select></label><label><span className="bt-label">Specification section</span><input className="bt-input" value={form.specification_section} onChange={(e) => setForm({ ...form, specification_section: e.target.value })} /></label><label><span className="bt-label">Supplier</span><select className="bt-input" value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}><option value="">Not specified</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.company_name}</option>)}</select></label><label><span className="bt-label">Responsible contractor</span><input className="bt-input" value={form.contractor} onChange={(e) => setForm({ ...form, contractor: e.target.value })} /></label><label><span className="bt-label">Assigned reviewer</span><select className="bt-input" value={form.reviewer_id} onChange={(e) => setForm({ ...form, reviewer_id: e.target.value })}><option value="">Unassigned</option>{members.map((member) => <option key={member.user_id} value={member.user_id}>{member.profile?.full_name || member.user_id}</option>)}</select></label><label><span className="bt-label">Required approval date</span><input type="date" className="bt-input" value={form.required_approval_date} onChange={(e) => setForm({ ...form, required_approval_date: e.target.value })} /></label></div>
          <label className="block"><span className="bt-label">{editingSubmittal ? 'New revision file (optional)' : 'Initial file (optional)'}</span><input type="file" className="bt-input" onChange={(e) => setFile(e.target.files?.[0] || null)} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.client_visible} onChange={(e) => setForm({ ...form, client_visible: e.target.checked })} />Visible to assigned client</label>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setCreateOpen(false); setEditingSubmittal(null); }}>Cancel</Button><Button type="submit" variant="accent" loading={saving}>{editingSubmittal ? 'Save changes' : 'Save draft'}</Button></div>
        </form>
      </Modal>
      <Modal open={Boolean(revisionTarget)} onClose={() => setRevisionTarget(null)} title={`Submit revision — ${revisionTarget?.submittal_number || ''}`}>
        <form onSubmit={submitRevision} className="space-y-4"><label className="block"><span className="bt-label">Revision notes</span><textarea name="description" required className="bt-input" rows={3} /></label><label className="block"><span className="bt-label">Files</span><input name="file" type="file" className="bt-input" /></label><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRevisionTarget(null)}>Cancel</Button><Button type="submit" loading={saving}>Submit revision</Button></div></form>
      </Modal>
      <Modal open={Boolean(reviewTarget)} onClose={() => setReviewTarget(null)} title={`Review ${reviewTarget?.submittal_number || 'submittal'}`}>
        <form onSubmit={submitReview} className="space-y-4"><label className="block"><span className="bt-label">Decision</span><select className="bt-input" value={review.decision} onChange={(e) => setReview({ ...review, decision: e.target.value as SubmittalStatus })}>{reviewDecisions.map((value) => <option key={value}>{value}</option>)}</select></label><label className="block"><span className="bt-label">Review comments</span><textarea className="bt-input" rows={3} value={review.comments} onChange={(e) => setReview({ ...review, comments: e.target.value })} /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={review.client_visible} onChange={(e) => setReview({ ...review, client_visible: e.target.checked })} />Show this decision to the client</label><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setReviewTarget(null)}>Cancel</Button><Button type="submit" loading={saving}>Record decision</Button></div></form>
      </Modal>
    </div>
  );
}
