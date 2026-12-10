import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit, Plus, Search, Trash2, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useSuppliers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatINR } from '@/utils/formatters';
import { permissions } from '@/utils/permissions';
import type { Supplier } from '@/types/database';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';

export function SuppliersPage() {
  const navigate = useNavigate();
  const { activeCompany, activeRole, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: suppliers = [], isLoading } = useSuppliers();

  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const canManage = permissions.canManageProcurement(activeRole);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) =>
      !q ? true : `${s.company_name} ${s.name} ${s.contact_person} ${s.materials_supplied.join(' ')}`.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const handleDelete = async () => {
    if (!deleteTarget || !activeCompany) return;
    try {
      await buildtrackService.deleteSupplier(deleteTarget.id, activeCompany.id, deleteTarget.company_name, user?.id, profile?.full_name);
      await invalidateAll();
      toast.success(`Deleted supplier ${deleteTarget.company_name}.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier Directory"
        subtitle="Track vendor profiles, materials supplied, purchase totals, and outstanding balances."
        actions={
          canManage && (
            <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/suppliers/new')}>
              Add Supplier
            </Button>
          )
        }
      />

      <div className="bt-card p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search suppliers by company, contact person, or material..."
            className="bt-input pl-9"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading suppliers...</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-7 w-7" />}
          title="No Suppliers Found"
          description="Register construction material vendors to streamline purchase orders and payables."
          actionLabel={canManage ? 'Add Supplier' : undefined}
          onAction={canManage ? () => navigate('/suppliers/new') : undefined}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((s) => (
            <div
              key={s.id}
              onClick={() => navigate(`/suppliers/${s.id}`)}
              className="bt-card flex cursor-pointer flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:shadow-card-hover"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-bold text-navy-900 dark:text-white">{s.company_name}</h3>
                    <p className="text-xs text-slate-500">{s.name} • {s.contact_person} ({s.phone})</p>
                  </div>
                  {canManage && (
                    <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => navigate(`/suppliers/${s.id}/edit`)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                        <Edit className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(s)} className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {s.materials_supplied.map((mat) => (
                    <span key={mat} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {mat}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
                <div>
                  <p className="text-slate-400">Purchased</p>
                  <p className="font-bold">{formatINR(s.total_purchased)}</p>
                </div>
                <div>
                  <p className="text-slate-400">Paid</p>
                  <p className="font-bold text-emerald-600">{formatINR(s.total_paid)}</p>
                </div>
                <div>
                  <p className="text-slate-400">Outstanding</p>
                  <p className={`font-bold ${s.outstanding_balance > 0 ? 'text-rose-600' : 'text-slate-600'}`}>
                    {formatINR(s.outstanding_balance)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Supplier"
        description={`Delete "${deleteTarget?.company_name}"? Suppliers with linked purchase orders cannot be deleted until orders are resolved.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
