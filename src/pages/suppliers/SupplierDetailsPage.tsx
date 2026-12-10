import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, IndianRupee } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, usePurchaseOrders, useSupplierPayments, useSuppliers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, formatINR } from '@/utils/formatters';
import { permissions } from '@/utils/permissions';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { Modal } from '@/components/common/Modal';
import { PageHeader } from '@/components/common/EmptyState';

export function SupplierDetailsPage() {
  const { supplierId } = useParams();
  const navigate = useNavigate();
  const { activeRole } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: suppliers = [] } = useSuppliers();
  const { data: purchases = [] } = usePurchaseOrders();
  const { data: payments = [] } = useSupplierPayments();

  const supplier = suppliers.find((s) => s.id === supplierId);
  const supOrders = useMemo(() => purchases.filter((po) => po.supplier_id === supplierId), [purchases, supplierId]);
  const supPayments = useMemo(() => payments.filter((p) => p.supplier_id === supplierId), [payments, supplierId]);

  const [payModal, setPayModal] = useState(false);
  const [payPoId, setPayPoId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Bank Transfer');
  const [payRef, setPayRef] = useState('');
  const [paying, setPaying] = useState(false);

  if (!supplier) {
    return (
      <div className="bt-card p-10 text-center">
        <p className="text-sm text-slate-500">Supplier not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/suppliers')}>Back</Button>
      </div>
    );
  }

  const canPay = permissions.canManageBudgetsAndExpenses(activeRole);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const linkedPo = supOrders.find((o) => o.id === payPoId);
    setPaying(true);
    try {
      await buildtrackService.recordSupplierPayment({
        supplierId: supplier.id,
        poId: payPoId || null,
        projectId: linkedPo?.project_id || null,
        amount: Number(payAmount),
        paymentDate: new Date().toISOString().slice(0, 10),
        paymentMethod: payMethod,
        referenceNumber: payRef.trim() || undefined,
        idempotencyKey: `PAY-${supplier.id}-${Date.now()}`,
      });
      await invalidateAll();
      toast.success('Supplier payment recorded (balance updated without creating a duplicate purchase expense).');
      setPayModal(false);
      setPayAmount('');
      setPayRef('');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={supplier.company_name}
        subtitle={`${supplier.contact_person} • ${supplier.phone} • Terms: ${supplier.payment_terms}`}
        actions={
          <>
            <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/suppliers')}>
              Suppliers
            </Button>
            {canPay && (
              <Button variant="accent" icon={<IndianRupee className="h-4 w-4" />} onClick={() => setPayModal(true)}>
                Record Payment
              </Button>
            )}
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Total Purchased (Recognized at GRN)</p>
          <p className="mt-1 text-2xl font-extrabold">{formatINR(supplier.total_purchased)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Total Paid</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">{formatINR(supplier.total_paid)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Outstanding Payable</p>
          <p className={`mt-1 text-2xl font-extrabold ${supplier.outstanding_balance > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
            {formatINR(supplier.outstanding_balance)}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bt-card p-5">
          <h3 className="mb-3 text-base font-bold">Purchase Orders ({supOrders.length})</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {supOrders.map((po) => (
              <div key={po.id} onClick={() => navigate(`/procurement/${po.id}`)} className="flex cursor-pointer items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-semibold">{po.po_number}</p>
                  <p className="text-xs text-slate-500">{formatDate(po.order_date)} • {po.project?.name}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold">{formatINR(po.total_amount)}</p>
                  <div className="mt-0.5 flex gap-1">
                    <Badge>{po.status}</Badge>
                    <Badge>{po.payment_status}</Badge>
                  </div>
                </div>
              </div>
            ))}
            {supOrders.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No purchase orders yet.</p>}
          </div>
        </div>

        <div className="bt-card p-5">
          <h3 className="mb-3 text-base font-bold">Payment History ({supPayments.length})</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {supPayments.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-semibold">{p.payment_method} {p.reference_number ? `• ${p.reference_number}` : ''}</p>
                  <p className="text-xs text-slate-500">{formatDate(p.payment_date)} • {p.purchase_order?.po_number || 'General Account'}</p>
                </div>
                <p className="font-bold text-emerald-600">{formatINR(p.amount)}</p>
              </div>
            ))}
            {supPayments.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No payments recorded yet.</p>}
          </div>
        </div>
      </div>

      <Modal open={payModal} onClose={() => setPayModal(false)} title="Record Supplier Payment" subtitle="Updates supplier payable and PO payment status without duplicating purchase expenses." size="sm">
        <form onSubmit={handleRecordPayment} className="space-y-4">
          <div>
            <label className="bt-label">Link to Purchase Order (Optional)</label>
            <select value={payPoId} onChange={(e) => setPayPoId(e.target.value)} className="bt-input">
              <option value="">General Account Payment</option>
              {supOrders
                .filter((o) => o.payment_status !== 'Paid' && o.status !== 'Cancelled')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.po_number} (Due: {formatINR(o.total_amount - o.paid_amount)})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Payment Amount (₹ INR)</label>
            <input type="number" min="1" step="0.01" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="bt-input" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="bt-label">Method</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="bt-input">
                {['Bank Transfer', 'UPI', 'Cheque', 'Cash'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="bt-label">UTR / Reference No.</label>
              <input type="text" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="UTR-123456" className="bt-input" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPayModal(false)}>Cancel</Button>
            <Button type="submit" variant="accent" loading={paying}>Record Payment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
