import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightLeft, Edit, MinusCircle, Package, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useMaterials, useMaterialTransactions, useProjects } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDateTime, formatINR } from '@/utils/formatters';
import { permissions } from '@/utils/permissions';
import type { Material, MaterialCategory } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState, PageHeader } from '@/components/common/EmptyState';
import { Modal } from '@/components/common/Modal';

const CATEGORIES: ('All' | MaterialCategory)[] = [
  'All',
  'Cement',
  'Steel',
  'Sand',
  'Bricks',
  'Gravel',
  'Concrete',
  'Tiles',
  'Paint',
  'Pipes',
  'Electrical Materials',
];

export function MaterialsPage() {
  const navigate = useNavigate();
  const { activeCompany, activeRole, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: materials = [], isLoading } = useMaterials();
  const { data: transactions = [] } = useMaterialTransactions();
  const { data: projects = [] } = useProjects();

  const [tab, setTab] = useState<'inventory' | 'transactions' | 'consumption'>('inventory');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | MaterialCategory>('All');
  const [stockFilter, setStockFilter] = useState<'all' | 'low'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'value_desc' | 'qty_asc'>('name');

  const [txModal, setTxModal] = useState<{ material: Material; type: 'Consumption' | 'Transfer Out' } | null>(null);
  const [txQty, setTxQty] = useState('');
  const [txProjectId, setTxProjectId] = useState('');
  const [txTargetMatId, setTxTargetMatId] = useState('');
  const [txNotes, setTxNotes] = useState('');
  const [overrideNeg, setOverrideNeg] = useState(false);
  const [submittingTx, setSubmittingTx] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Material | null>(null);

  const canManage = permissions.canManageInventory(activeRole);
  const canOverride = permissions.canOverrideNegativeStock(activeRole);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = materials.filter((m) => {
      if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
      if (stockFilter === 'low' && m.quantity > m.minimum_stock) return false;
      if (!q) return true;
      return `${m.name} ${m.material_code} ${m.category}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'value_desc') return b.stock_value - a.stock_value;
      if (sortBy === 'qty_asc') return a.quantity - b.quantity;
      return a.name.localeCompare(b.name);
    });
  }, [materials, search, categoryFilter, stockFilter, sortBy]);

  const totalInventoryValue = useMemo(() => materials.reduce((s, m) => s + Number(m.stock_value || 0), 0), [materials]);
  const consumptionLogs = useMemo(() => transactions.filter((t) => t.transaction_type === 'Consumption'), [transactions]);

  const handleTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModal) return;
    setSubmittingTx(true);
    try {
      await buildtrackService.consumeOrTransferMaterial({
        materialId: txModal.material.id,
        projectId: txProjectId || txModal.material.project_id || projects[0]?.id || null,
        quantity: Number(txQty),
        type: txModal.type,
        targetMaterialId: txModal.type === 'Transfer Out' ? txTargetMatId || null : null,
        notes: txNotes.trim() || undefined,
        overrideNegative: overrideNeg,
      });
      await invalidateAll();
      toast.success(
        txModal.type === 'Consumption'
          ? 'Material consumption recorded (inventory & usage updated without duplicate expense).'
          : 'Stock transfer completed.'
      );
      setTxModal(null);
      setTxQty('');
      setTxNotes('');
      setOverrideNeg(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSubmittingTx(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !activeCompany) return;
    try {
      await buildtrackService.deleteMaterial(deleteTarget.id, activeCompany.id, deleteTarget.name, user?.id, profile?.full_name);
      await invalidateAll();
      toast.success(`Deleted ${deleteTarget.name}.`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Materials & Inventory"
        subtitle={`Total Stock Valuation: ${formatINR(totalInventoryValue)} • ${materials.filter((m) => m.quantity <= m.minimum_stock).length} low-stock alerts`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => navigate('/procurement')}>
              Purchase Materials
            </Button>
            {canManage && (
              <Button variant="accent" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/materials/new')}>
                Add Material
              </Button>
            )}
          </div>
        }
      />

      <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[
          { id: 'inventory', label: `Inventory (${materials.length})` },
          { id: 'transactions', label: `Stock Transactions (${transactions.length})` },
          { id: 'consumption', label: `Material Consumption (${consumptionLogs.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.id ? 'bg-navy-900 text-white dark:bg-accent-500' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'inventory' && (
        <>
          <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search materials by name, code, or category..."
                className="bt-input pl-9"
              />
            </div>
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value as 'All' | MaterialCategory)} className="bt-input sm:w-48">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>Category: {c}</option>
              ))}
            </select>
            <select value={stockFilter} onChange={(e) => setStockFilter(e.target.value as 'all' | 'low')} className="bt-input sm:w-40">
              <option value="all">All Stock</option>
              <option value="low">Low Stock Only</option>
            </select>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="bt-input sm:w-44">
              <option value="name">Sort: Name</option>
              <option value="value_desc">Sort: Highest Value</option>
              <option value="qty_asc">Sort: Lowest Qty</option>
            </select>
          </div>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading inventory...</div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Package className="h-7 w-7" />}
              title="No Materials Found"
              description="Add construction materials to track stock quantities, valuations, and consumption."
              actionLabel={canManage ? 'Add Material' : undefined}
              onAction={canManage ? () => navigate('/materials/new') : undefined}
            />
          ) : (
            <div className="bt-card overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                  <tr>
                    <th className="px-4 py-3">Material</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Quantity</th>
                    <th className="px-4 py-3">Unit Price</th>
                    <th className="px-4 py-3">Stock Value</th>
                    <th className="px-4 py-3">Project / Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((m) => {
                    const isLow = m.quantity <= m.minimum_stock;
                    return (
                      <tr key={m.id} onClick={() => navigate(`/materials/${m.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-navy-900 dark:text-white">{m.name}</p>
                          <p className="text-xs text-slate-500">{m.material_code} • Min: {m.minimum_stock} {m.unit}</p>
                        </td>
                        <td className="px-4 py-3">{m.category}</td>
                        <td className="px-4 py-3 font-bold">
                          {m.quantity} {m.unit}
                        </td>
                        <td className="px-4 py-3">{formatINR(m.unit_price)}</td>
                        <td className="px-4 py-3 font-bold text-navy-900 dark:text-white">{formatINR(m.stock_value)}</td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <span className="text-xs text-slate-500">{m.project?.name || 'Central Yard'}</span>
                            {isLow ? <Badge tone="red">Low Stock</Badge> : <Badge tone="green">In Stock</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          {canManage && (
                            <div className="inline-flex items-center gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                icon={<MinusCircle className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setTxProjectId(m.project_id || projects[0]?.id || '');
                                  setTxModal({ material: m, type: 'Consumption' });
                                }}
                              >
                                Use
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                icon={<ArrowRightLeft className="h-3.5 w-3.5" />}
                                onClick={() => {
                                  setTxProjectId(m.project_id || projects[0]?.id || '');
                                  setTxModal({ material: m, type: 'Transfer Out' });
                                }}
                              >
                                Transfer
                              </Button>
                              <button
                                type="button"
                                onClick={() => navigate(`/materials/${m.id}/edit`)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="Edit Material"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(m)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                title="Delete Material"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {(tab === 'transactions' || tab === 'consumption') && (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Date & Time</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Qty Change</th>
                <th className="px-4 py-3">Balance After</th>
                <th className="px-4 py-3">Valuation</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(tab === 'consumption' ? consumptionLogs : transactions).map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-3 text-xs">{formatDateTime(tx.created_at)}</td>
                  <td className="px-4 py-3 font-semibold">{tx.material?.name}</td>
                  <td className="px-4 py-3"><Badge>{tx.transaction_type}</Badge></td>
                  <td className="px-4 py-3 text-xs">{tx.project?.name || '—'}</td>
                  <td className={`px-4 py-3 font-bold ${tx.quantity_delta < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    {tx.quantity_delta > 0 ? `+${tx.quantity_delta}` : tx.quantity_delta} {tx.material?.unit}
                  </td>
                  <td className="px-4 py-3">{tx.quantity_after} {tx.material?.unit}</td>
                  <td className="px-4 py-3">{formatINR(tx.total_cost)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{tx.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Consumption / Transfer Modal */}
      <Modal
        open={Boolean(txModal)}
        onClose={() => setTxModal(null)}
        title={txModal?.type === 'Consumption' ? 'Record Material Usage' : 'Transfer Stock'}
        subtitle={`${txModal?.material.name} • Available: ${txModal?.material.quantity} ${txModal?.material.unit}`}
        size="sm"
      >
        <form onSubmit={handleTxSubmit} className="space-y-4">
          <div>
            <label className="bt-label">Quantity ({txModal?.material.unit})</label>
            <input type="number" step="0.01" min="0.01" required value={txQty} onChange={(e) => setTxQty(e.target.value)} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Project</label>
            <select required value={txProjectId} onChange={(e) => setTxProjectId(e.target.value)} className="bt-input">
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          {txModal?.type === 'Transfer Out' && (
            <div>
              <label className="bt-label">Destination Material Record (Optional)</label>
              <select value={txTargetMatId} onChange={(e) => setTxTargetMatId(e.target.value)} className="bt-input">
                <option value="">External / Site Transfer Out</option>
                {materials
                  .filter((m) => m.id !== txModal.material.id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.project?.name || 'Central'})
                    </option>
                  ))}
              </select>
            </div>
          )}
          <div>
            <label className="bt-label">Notes</label>
            <input type="text" value={txNotes} onChange={(e) => setTxNotes(e.target.value)} placeholder="Slab casting / Wing B allocation" className="bt-input" />
          </div>
          {canOverride && (
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={overrideNeg} onChange={(e) => setOverrideNeg(e.target.checked)} />
              Authorized negative stock override (Admin/PM only)
            </label>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTxModal(null)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={submittingTx}>
              Confirm {txModal?.type === 'Consumption' ? 'Usage' : 'Transfer'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Material"
        description={`Delete "${deleteTarget?.name}" from inventory?`}
        confirmLabel="Delete"
      />
    </div>
  );
}
