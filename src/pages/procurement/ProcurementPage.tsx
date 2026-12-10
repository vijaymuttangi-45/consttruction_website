import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, PackageCheck, Plus, RotateCcw, ShoppingCart, X } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  useGoodsReceipts,
  useInvalidateAll,
  useMaterialRequests,
  useMaterials,
  useProjects,
  usePurchaseOrders,
  useSuppliers,
} from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, formatINR, generateCode } from '@/utils/formatters';
import { permissions } from '@/utils/permissions';
import type { MaterialRequest, PurchaseOrder } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { PageHeader } from '@/components/common/EmptyState';

export function ProcurementPage() {
  const navigate = useNavigate();
  const { activeCompany, activeRole, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: requests = [] } = useMaterialRequests();
  const { data: orders = [] } = usePurchaseOrders();
  const { data: receipts = [] } = useGoodsReceipts();
  const { data: projects = [] } = useProjects();
  const { data: suppliers = [] } = useSuppliers();
  const { data: materials = [] } = useMaterials();

  const [tab, setTab] = useState<'orders' | 'requests' | 'receipts'>('orders');
  const [reqModal, setReqModal] = useState(false);
  const [poModal, setPoModal] = useState(false);
  const [grnTarget, setGrnTarget] = useState<PurchaseOrder | null>(null);
  const [grnQtys, setGrnQtys] = useState<Record<string, number>>({});
  const [grnNotes, setGrnNotes] = useState('');
  const [processing, setProcessing] = useState(false);

  // Material request form
  const [reqForm, setReqForm] = useState({
    project_id: '',
    material_id: '',
    requested_quantity: 50,
    urgency: 'Normal' as MaterialRequest['urgency'],
    needed_by: '',
    notes: '',
  });

  // Purchase Order form
  const [poForm, setPoForm] = useState({
    po_number: generateCode('PO'),
    project_id: '',
    supplier_id: '',
    request_id: '',
    expected_delivery: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
    tax_rate: 18,
    discount_amount: 0,
    notes: '',
    items: [{ material_id: '', quantity: 100, unit_price: 400, unit: 'Bags' }],
  });

  const canManageProcurement = permissions.canManageProcurement(activeRole);
  const canReceive = permissions.canReceiveGoods(activeRole);

  const poTotals = useMemo(() => {
    const subtotal = poForm.items.reduce((s, it) => s + Number(it.quantity) * Number(it.unit_price), 0);
    const taxAmount = Math.round((subtotal * Number(poForm.tax_rate)) / 100);
    const total = Math.max(0, subtotal + taxAmount - Number(poForm.discount_amount || 0));
    return { subtotal, taxAmount, total };
  }, [poForm]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setProcessing(true);
    try {
      await buildtrackService.createMaterialRequest({
        company_id: activeCompany.id,
        request_number: generateCode('REQ'),
        project_id: reqForm.project_id || projects[0]?.id,
        material_id: reqForm.material_id || materials[0]?.id,
        requested_quantity: Number(reqForm.requested_quantity),
        urgency: reqForm.urgency,
        needed_by: reqForm.needed_by || null,
        notes: reqForm.notes.trim() || null,
        requested_by: user?.id || null,
      });
      await invalidateAll();
      toast.success('Material request submitted for approval.');
      setReqModal(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  const handleConvertRequestToPo = (req: MaterialRequest) => {
    const mat = materials.find((m) => m.id === req.material_id);
    setPoForm({
      po_number: generateCode('PO'),
      project_id: req.project_id,
      supplier_id: mat?.supplier_id || suppliers[0]?.id || '',
      request_id: req.id,
      expected_delivery: req.needed_by || new Date(Date.now() + 5 * 86400_000).toISOString().slice(0, 10),
      tax_rate: 18,
      discount_amount: 0,
      notes: `Converted from ${req.request_number}`,
      items: [
        {
          material_id: req.material_id,
          quantity: Number(req.requested_quantity),
          unit_price: Number(mat?.unit_price || 0),
          unit: mat?.unit || 'Units',
        },
      ],
    });
    setPoModal(true);
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    const projectId = poForm.project_id || projects[0]?.id;
    const supplierId = poForm.supplier_id || suppliers[0]?.id;
    if (!projectId || !supplierId) {
      toast.error('Please select both a project and a supplier.');
      return;
    }

    setProcessing(true);
    try {
      const subtotal = poTotals.subtotal;
      const itemPayload = poForm.items.map((it) => {
        const lineSub = Number(it.quantity) * Number(it.unit_price);
        const share = subtotal > 0 ? lineSub / subtotal : 0;
        const lineTax = Math.round(poTotals.taxAmount * share * 100) / 100;
        const lineDisc = Math.round(Number(poForm.discount_amount || 0) * share * 100) / 100;
        return {
          material_id: it.material_id,
          quantity: Number(it.quantity),
          unit: it.unit,
          unit_price: Number(it.unit_price),
          tax_amount: lineTax,
          discount_amount: lineDisc,
          line_total: Math.max(0, lineSub + lineTax - lineDisc),
        };
      });

      await buildtrackService.createPurchaseOrder(
        {
          company_id: activeCompany.id,
          po_number: poForm.po_number.trim(),
          project_id: projectId,
          supplier_id: supplierId,
          request_id: poForm.request_id || null,
          order_date: new Date().toISOString().slice(0, 10),
          expected_delivery: poForm.expected_delivery || null,
          subtotal: poTotals.subtotal,
          tax_amount: poTotals.taxAmount,
          discount_amount: Number(poForm.discount_amount || 0),
          total_amount: poTotals.total,
          status: canManageProcurement ? 'Ordered' : 'Pending Approval',
          payment_status: 'Unpaid',
          paid_amount: 0,
          notes: poForm.notes.trim() || null,
          created_by: user?.id || null,
          approved_by: canManageProcurement ? user?.id || null : null,
        },
        itemPayload,
        profile?.full_name
      );

      await invalidateAll();
      toast.success('Purchase Order created!');
      setPoModal(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  const openReceiveModal = (po: PurchaseOrder) => {
    const defaults: Record<string, number> = {};
    (po.items || []).forEach((it) => {
      defaults[it.id] = Math.max(0, Number(it.quantity) - Number(it.received_quantity));
    });
    setGrnQtys(defaults);
    setGrnNotes('');
    setGrnTarget(po);
  };

  const handleReceiveGoods = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grnTarget) return;
    const itemsToReceive = Object.entries(grnQtys)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([po_item_id, receive_qty]) => ({ po_item_id, receive_qty: Number(receive_qty) }));

    if (itemsToReceive.length === 0) {
      toast.error('Enter a positive quantity to receive.');
      return;
    }

    setProcessing(true);
    try {
      await buildtrackService.receiveGoods({
        poId: grnTarget.id,
        items: itemsToReceive,
        idempotencyKey: `GRN-${grnTarget.id}-${Date.now()}`,
        notes: grnNotes.trim() || undefined,
      });
      await invalidateAll();
      toast.success('Goods Received! Inventory, Expense, Project Budget & Supplier Balance synchronized.');
      setGrnTarget(null);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  const handleReversePO = async (po: PurchaseOrder) => {
    setProcessing(true);
    try {
      await buildtrackService.reversePurchaseOrder(po.id, 'Cancelled / goods returned via Procurement');
      await invalidateAll();
      toast.success(`PO ${po.po_number} reversed cleanly with inventory & expense reversal entries.`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Procurement & Purchase Management"
        subtitle="Manage Material Requests, Purchase Orders, Partial/Full Goods Receipts (GRN), and Reversals."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setReqForm({
                  project_id: projects[0]?.id || '',
                  material_id: materials[0]?.id || '',
                  requested_quantity: 50,
                  urgency: 'Normal',
                  needed_by: '',
                  notes: '',
                });
                setReqModal(true);
              }}
            >
              Material Request
            </Button>
            {canManageProcurement && (
              <Button
                variant="accent"
                icon={<ShoppingCart className="h-4 w-4" />}
                onClick={() => {
                  const firstMat = materials[0];
                  setPoForm({
                    po_number: generateCode('PO'),
                    project_id: projects[0]?.id || '',
                    supplier_id: firstMat?.supplier_id || suppliers[0]?.id || '',
                    request_id: '',
                    expected_delivery: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
                    tax_rate: 18,
                    discount_amount: 0,
                    notes: '',
                    items: firstMat
                      ? [{ material_id: firstMat.id, quantity: 100, unit_price: firstMat.unit_price, unit: firstMat.unit }]
                      : [],
                  });
                  setPoModal(true);
                }}
              >
                Create Purchase Order
              </Button>
            )}
          </div>
        }
      />

      <div className="flex gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {[
          { id: 'orders', label: `Purchase Orders (${orders.length})` },
          { id: 'requests', label: `Material Requests (${requests.length})` },
          { id: 'receipts', label: `Goods Receipts (${receipts.length})` },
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

      {/* Purchase Orders Tab */}
      {tab === 'orders' && (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">PO Number</th>
                <th className="px-4 py-3">Project & Supplier</th>
                <th className="px-4 py-3">Total (₹)</th>
                <th className="px-4 py-3">PO Status</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {orders.map((po) => (
                <tr key={po.id} onClick={() => navigate(`/procurement/${po.id}`)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-bold text-navy-900 dark:text-white">{po.po_number}</p>
                    <p className="text-xs text-slate-500">{formatDate(po.order_date)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{po.project?.name}</p>
                    <p className="text-xs text-slate-500">{po.supplier?.company_name}</p>
                  </td>
                  <td className="px-4 py-3 font-bold">{formatINR(po.total_amount)}</td>
                  <td className="px-4 py-3"><Badge>{po.status}</Badge></td>
                  <td className="px-4 py-3"><Badge>{po.payment_status}</Badge></td>
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex gap-1.5">
                      {canManageProcurement && po.status === 'Pending Approval' && (
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={async () => {
                            if (!activeCompany) return;
                            await buildtrackService.updatePurchaseOrderStatus(po.id, activeCompany.id, 'Ordered', user?.id, profile?.full_name);
                            await invalidateAll();
                            toast.success(`PO ${po.po_number} approved & ordered.`);
                          }}
                        >
                          Approve
                        </Button>
                      )}
                      {canReceive && ['Approved', 'Ordered', 'Partially Received'].includes(po.status) && (
                        <Button size="sm" variant="accent" icon={<PackageCheck className="h-3.5 w-3.5" />} onClick={() => openReceiveModal(po)}>
                          Receive Goods
                        </Button>
                      )}
                      {canManageProcurement && po.status !== 'Cancelled' && (
                        <Button size="sm" variant="outline" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => handleReversePO(po)}>
                          Cancel / Reverse
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">No purchase orders yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Material Requests Tab */}
      {tab === 'requests' && (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Request #</th>
                <th className="px-4 py-3">Project & Material</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Urgency</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {requests.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-semibold">{r.request_number}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{r.material?.name}</p>
                    <p className="text-xs text-slate-500">{r.project?.name}</p>
                  </td>
                  <td className="px-4 py-3 font-bold">{r.requested_quantity} {r.material?.unit}</td>
                  <td className="px-4 py-3"><Badge>{r.urgency}</Badge></td>
                  <td className="px-4 py-3"><Badge>{r.status}</Badge></td>
                  <td className="px-4 py-3 text-right">
                    {canManageProcurement && r.status === 'Pending' && (
                      <div className="inline-flex gap-1.5">
                        <Button
                          size="sm"
                          variant="primary"
                          icon={<Check className="h-3.5 w-3.5" />}
                          onClick={async () => {
                            await buildtrackService.updateMaterialRequestStatus(r.id, 'Approved', user?.id);
                            await invalidateAll();
                            toast.success('Request approved.');
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<X className="h-3.5 w-3.5" />}
                          onClick={async () => {
                            await buildtrackService.updateMaterialRequestStatus(r.id, 'Rejected', user?.id);
                            await invalidateAll();
                            toast.info('Request rejected.');
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                    {canManageProcurement && r.status === 'Approved' && (
                      <Button size="sm" variant="accent" onClick={() => handleConvertRequestToPo(r)}>
                        Convert to PO
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Goods Receipts Tab */}
      {tab === 'receipts' && (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">GRN Number</th>
                <th className="px-4 py-3">PO Number</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Received Date</th>
                <th className="px-4 py-3">Recognized Expense</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {receipts.map((g) => (
                <tr key={g.id}>
                  <td className="px-4 py-3 font-bold">{g.receipt_number}</td>
                  <td className="px-4 py-3">{g.purchase_order?.po_number}</td>
                  <td className="px-4 py-3">{g.project?.name}</td>
                  <td className="px-4 py-3">{g.supplier?.company_name}</td>
                  <td className="px-4 py-3">{formatDate(g.received_date)}</td>
                  <td className="px-4 py-3 font-bold">{formatINR(g.total_received_value)}</td>
                  <td className="px-4 py-3"><Badge>{g.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Material Request Modal */}
      <Modal open={reqModal} onClose={() => setReqModal(false)} title="New Material Request" size="md">
        <form onSubmit={handleCreateRequest} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="bt-label">Project</label>
              <select value={reqForm.project_id} onChange={(e) => setReqForm((f) => ({ ...f, project_id: e.target.value }))} className="bt-input">
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">Material</label>
              <select value={reqForm.material_id} onChange={(e) => setReqForm((f) => ({ ...f, material_id: e.target.value }))} className="bt-input">
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="bt-label">Quantity</label>
              <input type="number" min="1" required value={reqForm.requested_quantity} onChange={(e) => setReqForm((f) => ({ ...f, requested_quantity: Number(e.target.value) }))} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Urgency</label>
              <select value={reqForm.urgency} onChange={(e) => setReqForm((f) => ({ ...f, urgency: e.target.value as MaterialRequest['urgency'] }))} className="bt-input">
                {['Low', 'Normal', 'High', 'Critical'].map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">Needed By</label>
              <input type="date" value={reqForm.needed_by} onChange={(e) => setReqForm((f) => ({ ...f, needed_by: e.target.value }))} className="bt-input" />
            </div>
          </div>
          <div>
            <label className="bt-label">Site Notes</label>
            <input type="text" value={reqForm.notes} onChange={(e) => setReqForm((f) => ({ ...f, notes: e.target.value }))} className="bt-input" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReqModal(false)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={processing}>Submit Request</Button>
          </div>
        </form>
      </Modal>

      {/* Create Purchase Order Modal */}
      <Modal open={poModal} onClose={() => setPoModal(false)} title="Create Purchase Order" size="lg">
        <form onSubmit={handleCreatePO} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="bt-label">PO Number</label>
              <input type="text" required value={poForm.po_number} onChange={(e) => setPoForm((f) => ({ ...f, po_number: e.target.value }))} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Project</label>
              <select value={poForm.project_id} onChange={(e) => setPoForm((f) => ({ ...f, project_id: e.target.value }))} className="bt-input">
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">Supplier</label>
              <select value={poForm.supplier_id} onChange={(e) => setPoForm((f) => ({ ...f, supplier_id: e.target.value }))} className="bt-input">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.company_name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase text-slate-500">Order Line Items</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const first = materials[0];
                  if (!first) return;
                  setPoForm((f) => ({
                    ...f,
                    items: [...f.items, { material_id: first.id, quantity: 10, unit_price: first.unit_price, unit: first.unit }],
                  }));
                }}
              >
                + Add Line
              </Button>
            </div>
            {poForm.items.map((item, idx) => (
              <div key={idx} className="grid items-end gap-2 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label className="bt-label">Material</label>
                  <select
                    value={item.material_id}
                    onChange={(e) => {
                      const mat = materials.find((m) => m.id === e.target.value);
                      setPoForm((f) => ({
                        ...f,
                        items: f.items.map((it, i) =>
                          i === idx
                            ? { ...it, material_id: e.target.value, unit: mat?.unit || it.unit, unit_price: mat?.unit_price ?? it.unit_price }
                            : it
                        ),
                      }));
                    }}
                    className="bt-input"
                  >
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="bt-label">Qty ({item.unit})</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={item.quantity}
                    onChange={(e) =>
                      setPoForm((f) => ({
                        ...f,
                        items: f.items.map((it, i) => (i === idx ? { ...it, quantity: Number(e.target.value) } : it)),
                      }))
                    }
                    className="bt-input"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="bt-label">Unit Price (₹)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={item.unit_price}
                    onChange={(e) =>
                      setPoForm((f) => ({
                        ...f,
                        items: f.items.map((it, i) => (i === idx ? { ...it, unit_price: Number(e.target.value) } : it)),
                      }))
                    }
                    className="bt-input"
                  />
                </div>
                <div className="sm:col-span-1">
                  {poForm.items.length > 1 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setPoForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }))}
                    >
                      ×
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="bt-label">GST / Tax (%)</label>
              <input type="number" min="0" max="50" value={poForm.tax_rate} onChange={(e) => setPoForm((f) => ({ ...f, tax_rate: Number(e.target.value) }))} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Discount (₹)</label>
              <input type="number" min="0" value={poForm.discount_amount} onChange={(e) => setPoForm((f) => ({ ...f, discount_amount: Number(e.target.value) }))} className="bt-input" />
            </div>
            <div>
              <label className="bt-label">Expected Delivery</label>
              <input type="date" value={poForm.expected_delivery} onChange={(e) => setPoForm((f) => ({ ...f, expected_delivery: e.target.value }))} className="bt-input" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
            <span>Subtotal: {formatINR(poTotals.subtotal)} • Tax: {formatINR(poTotals.taxAmount)}</span>
            <span className="text-lg font-extrabold text-navy-900 dark:text-white">Total: {formatINR(poTotals.total)}</span>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPoModal(false)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={processing}>Create Purchase Order</Button>
          </div>
        </form>
      </Modal>

      {/* Goods Receipt Modal */}
      <Modal
        open={Boolean(grnTarget)}
        onClose={() => setGrnTarget(null)}
        title={`Receive Goods — ${grnTarget?.po_number}`}
        subtitle="Only received quantities increase inventory and recognize project expenses (idempotent transaction)."
        size="md"
      >
        <form onSubmit={handleReceiveGoods} className="space-y-4">
          {(grnTarget?.items || []).map((item) => {
            const remaining = Math.max(0, Number(item.quantity) - Number(item.received_quantity));
            return (
              <div key={item.id} className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div>
                  <p className="text-sm font-bold">{item.material?.name}</p>
                  <p className="text-xs text-slate-500">
                    Ordered: {item.quantity} {item.unit} • Already Received: {item.received_quantity} • Remaining: {remaining}
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={remaining}
                  step="0.01"
                  value={grnQtys[item.id] ?? 0}
                  onChange={(e) => setGrnQtys((q) => ({ ...q, [item.id]: Number(e.target.value) }))}
                  className="bt-input w-28"
                />
              </div>
            );
          })}
          <div>
            <label className="bt-label">Delivery / Weighbridge Notes</label>
            <input type="text" value={grnNotes} onChange={(e) => setGrnNotes(e.target.value)} placeholder="Challan # verified at gate" className="bt-input" />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setGrnTarget(null)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={processing}>Process Goods Receipt</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
