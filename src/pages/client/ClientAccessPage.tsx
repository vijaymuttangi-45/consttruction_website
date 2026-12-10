import { FormEvent, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useProjects } from '@/hooks/useCompanyData';
import { advancedConstructionService } from '@/services/advancedConstructionService';
import type { ClientProjectAccess } from '@/types/advancedConstruction';

export function ClientAccessPage() {
  const { activeCompany, activeRole } = useAuth();
  const queryClient = useQueryClient();
  const companyId = activeCompany?.id;
  const { data: projects = [] } = useProjects();
  const [email, setEmail] = useState('');
  const [projectId, setProjectId] = useState('');
  const [canComment, setCanComment] = useState(true);
  const [canReview, setCanReview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingAccess, setEditingAccess] = useState<ClientProjectAccess | null>(null);
  const [editCanComment, setEditCanComment] = useState(false);
  const [editCanReview, setEditCanReview] = useState(false);
  const { data: access = [], isLoading, error } = useQuery({
    queryKey: ['clientProjectAccess', companyId],
    queryFn: () => advancedConstructionService.getClientProjectAccess(companyId!),
    enabled: Boolean(companyId && activeRole === 'admin'),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!companyId || activeRole !== 'admin') return;
    setSaving(true);
    try {
      await advancedConstructionService.grantClientProjectAccessByEmail({
        companyId,
        projectId,
        email,
        canComment,
        canReviewChangeOrders: canReview,
      });
      await queryClient.invalidateQueries({ queryKey: ['clientProjectAccess', companyId] });
      toast.success(`Project access granted to ${email.trim()}.`);
      setEmail('');
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const revoke = async (id: string) => {
    try {
      await advancedConstructionService.revokeClientProjectAccess(id);
      await queryClient.invalidateQueries({ queryKey: ['clientProjectAccess', companyId] });
      toast.success('Client project access revoked.');
    } catch (cause) {
      toast.error((cause as Error).message);
    }
  };

  const editPermissions = (entry: ClientProjectAccess) => {
    setEditingAccess(entry);
    setEditCanComment(entry.can_comment);
    setEditCanReview(entry.can_review_change_orders);
  };

  const savePermissions = async (event: FormEvent) => {
    event.preventDefault();
    if (!companyId || !editingAccess) return;
    setSaving(true);
    try {
      await advancedConstructionService.updateClientProjectAccessPermissions(editingAccess.id, companyId, {
        can_comment: editCanComment,
        can_review_change_orders: editCanReview,
      });
      await queryClient.invalidateQueries({ queryKey: ['clientProjectAccess', companyId] });
      toast.success('Client permissions updated.');
      setEditingAccess(null);
    } catch (cause) {
      toast.error((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (activeRole !== 'admin') {
    return <div role="alert" className="bt-card p-6 text-sm text-rose-700">Only a company administrator can manage client access.</div>;
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Client Project Access" subtitle="Grant confirmed client accounts access to selected projects and client-visible information." />
      {error && <div role="alert" className="bt-card border border-rose-300 p-4 text-sm text-rose-700">Client access could not be loaded: {(error as Error).message}</div>}
      <form className="bt-card grid gap-4 p-5 md:grid-cols-2" onSubmit={(event) => void submit(event)}>
        <label className="block"><span className="bt-label">Project</span><select required className="bt-input" value={projectId} onChange={(event) => setProjectId(event.target.value)}><option value="">Select project</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}</select></label>
        <label className="block"><span className="bt-label">Confirmed client account email</span><input required type="email" className="bt-input" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="client@example.com" /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={canComment} onChange={(event) => setCanComment(event.target.checked)} />Allow project comments</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={canReview} onChange={(event) => setCanReview(event.target.checked)} />Allow client change-order decisions</label>
        <div className="md:col-span-2"><Button type="submit" variant="accent" icon={<UserPlus className="h-4 w-4" />} loading={saving}>Grant access</Button></div>
      </form>
      <p className="text-xs text-slate-500">The email must belong to a confirmed account registered through the client registration flow. Access is enforced by database policies.</p>
      {isLoading ? <div className="bt-card p-8 text-center text-sm text-slate-500">Loading client access…</div> : access.length ? <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"><table className="w-full min-w-[720px] text-left text-sm"><thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800"><tr><th className="px-4 py-3">Client</th><th className="px-4 py-3">Project</th><th className="px-4 py-3">Permissions</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr></thead><tbody>{access.map((entry) => <tr key={entry.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800"><td className="px-4 py-3"><p className="font-semibold">{entry.client_name}</p><p className="text-xs text-slate-500">{entry.client_email}</p></td><td className="px-4 py-3">{projects.find((project) => project.id === entry.project_id)?.name || 'Project'}</td><td className="px-4 py-3">{entry.can_comment ? 'Comments' : 'Read only'}{entry.can_review_change_orders ? ' · Change-order review' : ''}</td><td className="px-4 py-3"><Badge>{entry.is_active ? 'Active' : 'Revoked'}</Badge></td><td className="px-4 py-3 text-right"><div className="inline-flex gap-2">{entry.is_active && <><Button size="sm" variant="outline" onClick={() => editPermissions(entry)}>Edit</Button><Button size="sm" variant="danger" onClick={() => void revoke(entry.id)}>Revoke</Button></>}</div></td></tr>)}</tbody></table></div> : <EmptyState icon={<UserPlus className="h-7 w-7" />} title="No client access granted" description="Create a confirmed client account, then grant access to specific projects." />}
      <Modal open={Boolean(editingAccess)} onClose={() => setEditingAccess(null)} title="Edit client permissions" size="sm">
        <form className="space-y-4" onSubmit={(event) => void savePermissions(event)}>
          <p className="text-sm text-slate-600 dark:text-slate-300">{editingAccess?.client_name} · {projects.find((project) => project.id === editingAccess?.project_id)?.name || 'Project'}</p>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editCanComment} onChange={(event) => setEditCanComment(event.target.checked)} />Allow project comments</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={editCanReview} onChange={(event) => setEditCanReview(event.target.checked)} />Allow change-order decisions</label>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setEditingAccess(null)}>Cancel</Button><Button type="submit" variant="accent" loading={saving}>Save permissions</Button></div>
        </form>
      </Modal>
    </div>
  );
}
