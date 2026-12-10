import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ColumnDef } from '@tanstack/react-table';
import { ClipboardSignature, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { DataTable } from '@/components/common/DataTable';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects } from '@/hooks/useCompanyData';
import { advancedConstructionService } from '@/services/advancedConstructionService';
import type { ProjectChangeOrder } from '@/types/advancedConstruction';
type ChangeOrderForm = {
  project_id: string;
  title: string;
  description: string;
  reason: string;
  original_scope: string;
  proposed_scope: string;
  amount_delta: string;
  schedule_days: string;
  proposed_completion_date: string;
  client_visible: boolean;
  client_review_required: boolean;
};

const blankForm: ChangeOrderForm = {
  project_id: '',
  title: '',
  description: '',
  reason: '',
  original_scope: '',
  proposed_scope: '',
  amount_delta: '0',
  schedule_days: '0',
  proposed_completion_date: '',
  client_visible: false,
  client_review_required: false,
};

export function ChangeOrdersPage() {
  const { activeCompany, activeRole, user } = useAuth();
  const queryClient = useQueryClient();
  const companyId = activeCompany?.id;
  const { data: projects = [] } = useProjects();
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ProjectChangeOrder | null>(null);
  const [reviewTarget, setReviewTarget] = useState<ProjectChangeOrder | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ChangeOrderForm>(blankForm);
  const { data: orders = [], isLoading, error } = useQuery({
    queryKey: ['changeOrders', companyId],
    queryFn: () => advancedConstructionService.getChangeOrders(companyId!),
    enabled: Boolean(companyId),
  });
  const projectNames = useMemo(() => new Map(projects.map((project) => [project.id, project.name])), [projects]);
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => (projectFilter === 'All' || order.project_id === projectFilter)
      && (!query || `${order.change_order_number} ${order.title} ${order.reason} ${order.status}`.toLowerCase().includes(query)));
  }, [orders, projectFilter, search]);
  const canApprove = activeRole === 'admin' || activeRole === 'project_manager';

  const columns = useMemo<ColumnDef<ProjectChangeOrder, unknown>[]>(() => [
    { accessorKey: 'change_order_number', header: 'Change Order', cell: ({ row }) => <div><p className="font-bold">{row.original.change_order_number || row.original.id.slice(0, 8)}</p><p className="text-xs text-slate-500">{projectNames.get(row.original.project_id)}</p></div> },
    { accessorKey: 'title', header: 'Requested change' },
    { accessorKey: 'amount_delta', header: 'Budget impact', cell: ({ row }) => <span className={row.original.amount_delta < 0 ? 'text-emerald-700' : 'text-slate-800'}>{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(row.original.amount_delta)}</span> },
    { accessorKey: 'schedule_days', header: 'Schedule', cell: ({ row }) => `${row.original.schedule_days > 0 ? '+' : ''}${row.original.schedule_days} days` },
    { accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge>{row.original.status}</Badge> },
    { id: 'actions', header: 'Actions', cell: ({ row }) => <div className="flex flex-wrap gap-1">
      {row.original.status === 'Draft' && canApprove && <Button size="sm" variant="outline" onClick={() => void submit(row.original)}>Submit</Button>}
      {row.original.status === 'Draft' && canApprove && <Button size="sm" variant="ghost" onClick={() => openEdit(row.original)}>Edit draft</Button>}
      {row.original.status === 'Submitted' && canApprove && <Button size="sm" variant="outline" onClick={() => void moveToReview(row.original)}>Start review</Button>}
      {['Submitted', 'Under Review', 'Pending'].includes(row.original.status) && canApprove && <Button size="sm" variant="accent" onClick={() => setReviewTarget(row.original)}>Approve / reject</Button>}
      {row.original.status === 'Approved' && canApprove && <Button size="sm" onClick={() => void implement(row.original)}>Mark implemented</Button>}
    </div> },
  ], [canApprove, projectNames]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['changeOrders', companyId] });
    await queryClient.invalidateQueries({ queryKey: ['projects', companyId] });
    await queryClient.invalidateQueries({ queryKey: ['projectBudgets', companyId] });
  }

  function openEdit(order: ProjectChangeOrder) {
    setEditTarget(order);
    setForm({
      project_id: order.project_id,
      title: order.title,
      description: order.description || '',
      reason: order.reason || '',
      original_scope: order.original_scope || '',
      proposed_scope: order.proposed_scope || '',
      amount_delta: String(order.amount_delta),
      schedule_days: String(order.schedule_days),
      proposed_completion_date: order.proposed_completion_date || '',
      client_visible: order.client_visible,
      client_review_required: order.client_review_required,
    });
    setFormOpen(true);
  }

  async function submit(order: ProjectChangeOrder) {
    try {
      await advancedConstructionService.submitChangeOrder(order.id);
      await refresh();
      toast.success(`${order.change_order_number || 'Change order'} submitted.`);
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  }

  async function moveToReview(order: ProjectChangeOrder) {
    try {
      await advancedConstructionService.startChangeOrderReview(order.id);
      await refresh();
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  }

  async function implement(order: ProjectChangeOrder) {
    try {
      await advancedConstructionService.implementChangeOrder(order.id);
      await refresh();
      toast.success(`${order.change_order_number || 'Change order'} marked implemented.`);
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!companyId || !user) return;
    setSaving(true);
    try {
      const payload = {
        company_id: companyId,
        project_id: form.project_id,
        title: form.title.trim(),
        description: form.description || null,
        reason: form.reason || null,
        original_scope: form.original_scope || null,
        proposed_scope: form.proposed_scope || null,
        amount_delta: Number(form.amount_delta),
        schedule_days: Number(form.schedule_days),
        proposed_completion_date: form.proposed_completion_date || null,
        client_visible: form.client_visible,
        client_review_required: form.client_review_required,
      };
      if (editTarget) {
        await advancedConstructionService.updateChangeOrder(editTarget.id, payload);
        toast.success('Draft change order updated.');
      } else {
        const order = await advancedConstructionService.createChangeOrder({ ...payload, requested_by: user.id, status: 'Draft' });
        toast.success(`Created ${order.change_order_number || 'change order'} as a draft.`);
      }
      await refresh();
      setFormOpen(false);
      setEditTarget(null);
      setForm(blankForm);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const review = async (decision: 'Approved' | 'Rejected') => {
    if (!reviewTarget) return;
    if (decision === 'Rejected' && !rejectionReason.trim()) {
      toast.error('Enter a reason before rejecting this change order.');
      return;
    }
    setSaving(true);
    try {
      await advancedConstructionService.reviewChangeOrder(reviewTarget.id, decision, rejectionReason);
      await refresh();
      toast.success(decision === 'Approved' ? 'Approved; the budget and schedule effects were applied once.' : 'Rejected; project totals were not changed.');
      setReviewTarget(null);
      setRejectionReason('');
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Change Orders" subtitle="Review scope, cost and schedule changes. Budget adjustments occur only through the approval transaction." actions={<Button variant="accent" icon={<ClipboardSignature className="h-4 w-4" />} onClick={() => { setEditTarget(null); setForm({ ...blankForm, project_id: projects[0]?.id || '' }); setFormOpen(true); }}>Create change order</Button>} />
      {error && <div role="alert" className="bt-card border border-rose-300 p-4 text-sm text-rose-700">Change orders could not be loaded: {(error as Error).message}</div>}
      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row"><div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} className="bt-input pl-9" placeholder="Search change orders..." /></div><select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="bt-input sm:w-56"><option value="All">All projects</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></div>
      {isLoading ? <div className="bt-card p-8 text-center text-sm text-slate-500">Loading change orders…</div> : filtered.length ? <DataTable data={filtered} columns={columns} /> : <EmptyState icon={<ClipboardSignature className="h-7 w-7" />} title="No change orders" description="Record a proposed change; it will not affect the project budget until approved." actionLabel="Create change order" onAction={() => { setForm({ ...blankForm, project_id: projects[0]?.id || '' }); setFormOpen(true); }} />}

      <Modal open={formOpen} onClose={() => { setFormOpen(false); setEditTarget(null); }} title={editTarget ? 'Edit change order draft' : 'Create change order'} size="lg">
        <form className="space-y-4" onSubmit={save}>
          <label className="block"><span className="bt-label">Project</span><select required className="bt-input" value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}><option value="">Select project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
          <label className="block"><span className="bt-label">Title</span><input required className="bt-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
          <label className="block"><span className="bt-label">Description</span><textarea className="bt-input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label className="block"><span className="bt-label">Reason for change</span><textarea required className="bt-input" rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2"><label><span className="bt-label">Original scope</span><textarea className="bt-input" rows={2} value={form.original_scope} onChange={(e) => setForm({ ...form, original_scope: e.target.value })} /></label><label><span className="bt-label">Proposed scope</span><textarea className="bt-input" rows={2} value={form.proposed_scope} onChange={(e) => setForm({ ...form, proposed_scope: e.target.value })} /></label><label><span className="bt-label">Cost impact (₹)</span><input type="number" step="0.01" required className="bt-input" value={form.amount_delta} onChange={(e) => setForm({ ...form, amount_delta: e.target.value })} /></label><label><span className="bt-label">Schedule impact (days)</span><input type="number" step="1" required className="bt-input" value={form.schedule_days} onChange={(e) => setForm({ ...form, schedule_days: e.target.value })} /></label><label><span className="bt-label">Revised completion date (optional)</span><input type="date" className="bt-input" value={form.proposed_completion_date} onChange={(e) => setForm({ ...form, proposed_completion_date: e.target.value })} /></label></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.client_visible} onChange={(e) => setForm({ ...form, client_visible: e.target.checked, client_review_required: e.target.checked ? form.client_review_required : false })} />Visible to client</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.client_review_required} onChange={(e) => setForm({ ...form, client_review_required: e.target.checked, client_visible: e.target.checked || form.client_visible })} />Require client review from assigned reviewers</label>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" variant="accent" loading={saving}>Save draft</Button></div>
        </form>
      </Modal>
      <Modal open={Boolean(reviewTarget)} onClose={() => setReviewTarget(null)} title={`Review ${reviewTarget?.change_order_number || 'change order'}`}>
        <div className="space-y-4"><p className="text-sm">Approval applies the budget and schedule effects once in a single database transaction. It does not create an expense.</p><label className="block"><span className="bt-label">Rejection reason (required to reject)</span><textarea className="bt-input" rows={3} value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)} /></label><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setReviewTarget(null)}>Cancel</Button><Button variant="danger" loading={saving} onClick={() => void review('Rejected')}>Reject</Button><Button variant="accent" loading={saving} onClick={() => void review('Approved')}>Approve change</Button></div></div>
      </Modal>
    </div>
  );
}
