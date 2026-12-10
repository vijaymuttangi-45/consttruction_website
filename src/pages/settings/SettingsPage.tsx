import React, { useEffect, useState } from 'react';
import { Database, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useCompanyMembers, useInvalidateAll, useProjects } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { permissions, ROLE_LABELS } from '@/utils/permissions';
import type { UserRole } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function SettingsPage() {
  const { activeCompany, activeRole, refreshAuthData } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: members = [] } = useCompanyMembers();
  const { data: projects = [] } = useProjects();

  const [form, setForm] = useState({
    name: activeCompany?.name || '',
    phone: activeCompany?.phone || '',
    email: activeCompany?.email || '',
    gst_number: activeCompany?.gst_number || '',
    address: activeCompany?.address || '',
  });
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const isAdmin = permissions.canManageCompany(activeRole);

  useEffect(() => {
    if (activeCompany) {
      setForm({
        name: activeCompany.name || '',
        phone: activeCompany.phone || '',
        email: activeCompany.email || '',
        gst_number: activeCompany.gst_number || '',
        address: activeCompany.address || '',
      });
    }
  }, [activeCompany]);

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    try {
      await buildtrackService.updateCompany(activeCompany.id, form);
      await refreshAuthData();
      toast.success('Company settings updated.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: UserRole) => {
    try {
      await buildtrackService.updateMemberRole(memberId, role);
      await invalidateAll();
      toast.success('Member role updated.');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleSeedDemo = async () => {
    if (!activeCompany) return;
    setSeeding(true);
    try {
      const ok = await buildtrackService.seedIndianDemoData(activeCompany.id);
      if (ok) {
        await invalidateAll();
        toast.success('Demo data loaded cleanly!');
      } else {
        toast.info('Demo data is already skipped because projects exist in this company.');
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Workspace Settings"
        subtitle="Configure company details, role-based access control (RBAC), and demonstration data."
      />

      <form onSubmit={handleSaveCompany} className="bt-card space-y-4 p-6">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">Company Profile</h3>
          <Badge tone="navy">{activeRole ? ROLE_LABELS[activeRole] : 'Member'}</Badge>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Company Name</label>
            <input type="text" required disabled={!isAdmin} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">GST Number</label>
            <input type="text" disabled={!isAdmin} value={form.gst_number} onChange={(e) => setForm((f) => ({ ...f, gst_number: e.target.value }))} placeholder="29AABCU9603R1ZM" className="bt-input" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Phone</label>
            <input type="text" disabled={!isAdmin} value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Official Email</label>
            <input type="email" disabled={!isAdmin} value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="bt-input" />
          </div>
        </div>

        <div>
          <label className="bt-label">Headquarters Address</label>
          <input type="text" disabled={!isAdmin} value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} className="bt-input" />
        </div>

        {isAdmin && (
          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={saving} icon={<Save className="h-4 w-4" />}>
              Save Company Settings
            </Button>
          </div>
        )}
      </form>

      <div className="bt-card p-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-accent-500" />
          <h3 className="text-base font-bold">Team Members & Role-Based Permissions</h3>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Permissions are enforced in PostgreSQL Row Level Security policies across all 26 tables.
        </p>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {members.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-semibold">{m.profile?.full_name || m.user_id}</p>
                <p className="text-xs text-slate-500">{m.profile?.email}</p>
              </div>
              {isAdmin ? (
                <select
                  value={m.role}
                  onChange={(e) => handleRoleChange(m.id, e.target.value as UserRole)}
                  className="bt-input w-48"
                >
                  <option value="admin">Administrator</option>
                  <option value="project_manager">Project Manager</option>
                  <option value="site_engineer">Site Engineer</option>
                  <option value="supervisor">Supervisor</option>
                </select>
              ) : (
                <Badge>{ROLE_LABELS[m.role]}</Badge>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="bt-card flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-bold">Indian Construction Demonstration Dataset</h3>
          <p className="text-xs text-slate-500">
            Seeds 3 projects, 15 workers, 10 materials, 5 suppliers, 10 tasks, 10 expenses, attendance & POs (only when workspace has 0 projects).
          </p>
        </div>
        <Button
          variant="accent"
          loading={seeding}
          disabled={projects.length > 0}
          icon={<Database className="h-4 w-4" />}
          onClick={handleSeedDemo}
        >
          {projects.length > 0 ? 'Demo / Active Data Present' : 'Load Demo Dataset'}
        </Button>
      </div>
    </div>
  );
}
