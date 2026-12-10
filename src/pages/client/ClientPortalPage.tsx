import { FormEvent, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, Building2, FileText, LogOut, MessageSquare, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Logo } from '@/components/common/Logo';
import { useAuth } from '@/contexts/AuthContext';
import { advancedConstructionService } from '@/services/advancedConstructionService';
import { buildtrackService } from '@/services/buildtrackService';
import type { ClientProjectAccess, ProjectChangeOrder } from '@/types/advancedConstruction';
import { formatDate } from '@/utils/formatters';

export function ClientPortalPage() {
  const { user, signOut } = useAuth();
  const queryClient = useQueryClient();
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const projectsQuery = useQuery({
    queryKey: ['clientPortalProjects', user?.id],
    queryFn: () => advancedConstructionService.getClientProjects(),
    enabled: Boolean(user),
  });
  const projects = projectsQuery.data || [];
  const selectedProject = projects.find((project) => project.project_id === selectedProjectId) || projects[0];
  const projectId = selectedProject?.project_id;
  const rfisQuery = useQuery({ queryKey: ['clientPortalRfis', projectId], queryFn: () => advancedConstructionService.getClientProjectRfis(projectId!), enabled: Boolean(projectId) });
  const submittalsQuery = useQuery({ queryKey: ['clientPortalSubmittals', projectId], queryFn: () => advancedConstructionService.getClientProjectSubmittals(projectId!), enabled: Boolean(projectId) });
  const changeOrdersQuery = useQuery({ queryKey: ['clientPortalChangeOrders', projectId], queryFn: () => advancedConstructionService.getClientProjectChangeOrders(projectId!), enabled: Boolean(projectId) });
  const punchItemsQuery = useQuery({ queryKey: ['clientPortalPunchList', projectId], queryFn: () => advancedConstructionService.getClientProjectPunchItems(projectId!), enabled: Boolean(projectId) });
  const documentsQuery = useQuery({ queryKey: ['clientPortalDocuments', projectId], queryFn: () => advancedConstructionService.getClientProjectDocuments(projectId!), enabled: Boolean(projectId) });
  const commentsQuery = useQuery({ queryKey: ['clientPortalComments', selectedProject?.company_id, projectId], queryFn: () => advancedConstructionService.getClientProjectComments(selectedProject!.company_id, projectId!), enabled: Boolean(projectId && selectedProject) });
  const approvalsQuery = useQuery({ queryKey: ['clientPortalApprovals', projectId], queryFn: () => advancedConstructionService.getClientApprovals(projectId!), enabled: Boolean(projectId) });
  const accessQuery = useQuery({ queryKey: ['clientPortalAccess', user?.id], queryFn: () => advancedConstructionService.getClientProjectAccess(), enabled: Boolean(user) });
  const rfis = rfisQuery.data || [];
  const submittals = submittalsQuery.data || [];
  const changeOrders = changeOrdersQuery.data || [];
  const punchItems = punchItemsQuery.data || [];
  const documents = documentsQuery.data || [];
  const comments = commentsQuery.data || [];
  const approvals = approvalsQuery.data || [];
  const access: ClientProjectAccess[] = accessQuery.data || [];
  const currentAccess = access.find((entry) => entry.project_id === projectId && entry.is_active);
  const approvalByOrder = useMemo(() => new Map(approvals.map((approval) => [approval.change_order_id, approval])), [approvals]);
  const projectDataErrors = [rfisQuery, submittalsQuery, changeOrdersQuery, punchItemsQuery, documentsQuery, commentsQuery, approvalsQuery, accessQuery]
    .map((query) => query.error)
    .filter((error): error is Error => error instanceof Error);

  const addComment = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || !selectedProject || !comment.trim()) return;
    setSaving(true);
    try {
      await advancedConstructionService.addClientComment({
        company_id: selectedProject.company_id,
        project_id: selectedProject.project_id,
        user_id: user.id,
        target_type: 'project',
        target_id: null,
        comment: comment.trim(),
      });
      setComment('');
      await queryClient.invalidateQueries({ queryKey: ['clientPortalComments', selectedProject.company_id, projectId] });
      toast.success('Comment sent to the project team.');
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const submitApproval = async (order: ProjectChangeOrder, decision: 'Approved' | 'Rejected') => {
    if (!user || !selectedProject) return;
    setSaving(true);
    try {
      await advancedConstructionService.recordClientApproval({
        company_id: selectedProject.company_id,
        project_id: selectedProject.project_id,
        change_order_id: order.id,
        user_id: user.id,
        decision,
        comments: '',
        idempotency_key: crypto.randomUUID(),
      });
      await queryClient.invalidateQueries({ queryKey: ['clientPortalApprovals', projectId] });
      toast.success(`Your ${decision.toLowerCase()} response was recorded.`);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const openDocument = async (filePath: string) => {
    try {
      const url = await buildtrackService.getSignedUrl('project-documents', filePath);
      const link = window.open(url, '_blank', 'noopener,noreferrer');
      if (!link) window.location.assign(url);
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  };

  const logout = async () => {
    await signOut();
    window.location.assign('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4"><Logo /><span className="hidden border-l border-slate-200 pl-4 text-sm font-semibold text-slate-500 sm:block">Client Portal</span></div>
          <div className="flex items-center gap-3"><span className="hidden text-sm text-slate-600 dark:text-slate-300 sm:block">{user?.email}</span><Button variant="outline" size="sm" icon={<LogOut className="h-4 w-4" />} onClick={() => void logout()}>Sign out</Button></div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {projectsQuery.error && <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700">Projects could not be loaded: {(projectsQuery.error as Error).message}</div>}
        {projectDataErrors.length > 0 && <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-700">Some project details could not be loaded: {projectDataErrors.map((error) => error.message).join('; ')}</div>}
        {projectsQuery.isLoading ? <div className="rounded-xl bg-white p-8 text-center dark:bg-slate-900">Loading shared projects…</div> : projects.length === 0 ? <section className="rounded-2xl bg-white p-10 text-center shadow-sm dark:bg-slate-900"><Building2 className="mx-auto h-10 w-10 text-slate-400" /><h1 className="mt-4 text-xl font-bold">No projects shared with you</h1><p className="mt-2 text-sm text-slate-500">Ask your project contact to grant access to your confirmed client account.</p></section> : <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-semibold uppercase tracking-wide text-accent-600">Project workspace</p><h1 className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-white">{selectedProject?.project_name}</h1><p className="mt-1 text-sm text-slate-500">{selectedProject?.site_location} · {selectedProject?.project_code}</p></div><select aria-label="Select project" className="bt-input sm:w-72" value={selectedProjectId || selectedProject?.project_id || ''} onChange={(event) => setSelectedProjectId(event.target.value)}>{projects.map((project) => <option key={project.project_id} value={project.project_id}>{project.project_name}</option>)}</select></div>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[['Status', selectedProject?.status], ['Progress', `${selectedProject?.progress_percentage ?? 0}%`], ['Start date', selectedProject?.start_date ? formatDate(selectedProject.start_date) : '—'], ['Expected completion', selectedProject?.expected_completion_date ? formatDate(selectedProject.expected_completion_date) : '—']].map(([label, value]) => <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-lg font-bold">{value}</p></div>)}
          </section>
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><h2 className="flex items-center gap-2 font-bold"><FileText className="h-4 w-4" />Shared documents</h2>{documents.length ? <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">{documents.map((document) => <li key={document.id} className="flex items-center justify-between gap-3 py-2"><span className="truncate text-sm">{document.title || document.file_name}</span><Button size="sm" variant="outline" icon={<ArrowDownToLine className="h-3.5 w-3.5" />} onClick={() => void openDocument(document.file_path)}>Open</Button></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No documents have been shared.</p>}</div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><h2 className="flex items-center gap-2 font-bold"><MessageSquare className="h-4 w-4" />Project discussion</h2><div className="mt-3 max-h-48 space-y-2 overflow-auto">{comments.map((entry) => <div key={entry.id} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800"><p>{entry.comment}</p><p className="mt-1 text-xs text-slate-500">{entry.user_id === user?.id ? 'You' : 'Project team'} · {formatDate(entry.created_at)}</p></div>)}{comments.length === 0 && <p className="text-sm text-slate-500">No discussion yet.</p>}</div>{currentAccess?.can_comment && <form className="mt-3 flex gap-2" onSubmit={(event) => void addComment(event)}><input className="bt-input" value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Write a project comment" /><Button type="submit" loading={saving}>Send</Button></form>}</div>
          </section>
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><h2 className="font-bold">RFIs</h2><div className="mt-3 space-y-2">{rfis.map((rfi) => <div key={rfi.id} className="flex justify-between gap-3 border-b border-slate-100 py-2 text-sm dark:border-slate-800"><span>{rfi.rfi_number} · {rfi.title}</span><Badge>{rfi.status}</Badge></div>)}{rfis.length === 0 && <p className="text-sm text-slate-500">No client-visible RFIs.</p>}</div></div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><h2 className="font-bold">Submittals</h2><div className="mt-3 space-y-2">{submittals.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b border-slate-100 py-2 text-sm dark:border-slate-800"><span>{item.submittal_number} · {item.title}</span><Badge>{item.status}</Badge></div>)}{submittals.length === 0 && <p className="text-sm text-slate-500">No client-visible submittals.</p>}</div></div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><h2 className="font-bold">Punch list</h2><div className="mt-3 space-y-2">{punchItems.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b border-slate-100 py-2 text-sm dark:border-slate-800"><span>{item.item_number} · {item.title}</span><Badge>{item.status}</Badge></div>)}{punchItems.length === 0 && <p className="text-sm text-slate-500">No client-visible punch list items.</p>}</div></div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><h2 className="flex items-center gap-2 font-bold"><ShieldCheck className="h-4 w-4" />Change orders</h2><div className="mt-3 space-y-3">{changeOrders.map((order: ProjectChangeOrder) => { const priorDecision = approvalByOrder.get(order.id); const canRespond = currentAccess?.can_review_change_orders && order.client_review_required && ['Submitted', 'Under Review'].includes(order.status) && !priorDecision; const impact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(order.amount_delta); return <div key={order.id} className="rounded-lg border border-slate-100 p-3 dark:border-slate-800"><div className="flex justify-between gap-3"><span className="text-sm font-semibold">{order.change_order_number} · {order.title}</span><Badge>{order.status}</Badge></div><p className="mt-1 text-xs text-slate-500">{order.reason}</p><p className="mt-2 text-xs">Budget impact: {impact} · Schedule impact: {order.schedule_days > 0 ? '+' : ''}{order.schedule_days} days</p>{priorDecision && <p className="mt-2 text-xs font-semibold">Your response: {priorDecision.decision}</p>}{canRespond && <div className="mt-2 flex gap-2"><Button size="sm" variant="outline" loading={saving} onClick={() => void submitApproval(order, 'Rejected')}>Reject</Button><Button size="sm" variant="accent" loading={saving} onClick={() => void submitApproval(order, 'Approved')}>Approve</Button></div>}</div>; })}{changeOrders.length === 0 && <p className="text-sm text-slate-500">No client-visible change orders.</p>}</div></div>
          </section>
        </>}
      </main>
    </div>
  );
}
