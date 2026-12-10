import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useExpenses, useGoodsReceipts, usePurchaseOrders } from '@/hooks/useCompanyData';
import { formatDate, formatINR } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function PurchaseOrderDetailsPage() {
  const { poId } = useParams();
  const navigate = useNavigate();
  const { data: orders = [] } = usePurchaseOrders();
  const { data: receipts = [] } = useGoodsReceipts();
  const { data: expenses = [] } = useExpenses();

  const po = orders.find((o) => o.id === poId);
  const poReceipts = useMemo(() => receipts.filter((g) => g.purchase_order_id === poId), [receipts, poId]);
  const poExpenses = useMemo(() => expenses.filter((e) => e.purchase_order_id === poId), [expenses, poId]);

  if (!po) {
    return (
      <div className="bt-card p-10 text-center">
        <p className="text-sm text-slate-500">Purchase Order not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/procurement')}>Back</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={po.po_number}
        subtitle={`Project: ${po.project?.name} • Supplier: ${po.supplier?.company_name} • Ordered ${formatDate(po.order_date)}`}
        actions={
          <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/procurement')}>
            Back to Procurement
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">PO Total</p>
          <p className="mt-1 text-2xl font-extrabold">{formatINR(po.total_amount)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Paid Amount</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">{formatINR(po.paid_amount)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Delivery Status</p>
          <div className="mt-2"><Badge>{po.status}</Badge></div>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Payment Status</p>
          <div className="mt-2"><Badge>{po.payment_status}</Badge></div>
        </div>
      </div>

      <div className="bt-card p-5">
        <h3 className="mb-3 text-base font-bold">Line Items</h3>
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
            <tr>
              <th className="py-2">Material</th>
              <th className="py-2">Ordered</th>
              <th className="py-2">Received</th>
              <th className="py-2">Unit Price</th>
              <th className="py-2 text-right">Line Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(po.items || []).map((it) => (
              <tr key={it.id}>
                <td className="py-2.5 font-semibold">{it.material?.name}</td>
                <td className="py-2.5">{it.quantity} {it.unit}</td>
                <td className="py-2.5 font-bold text-emerald-600">{it.received_quantity} {it.unit}</td>
                <td className="py-2.5">{formatINR(it.unit_price)}</td>
                <td className="py-2.5 text-right font-bold">{formatINR(it.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bt-card p-5">
          <h3 className="mb-3 text-base font-bold">Goods Receipts ({poReceipts.length})</h3>
          {poReceipts.map((g) => (
            <div key={g.id} className="flex items-center justify-between border-b border-slate-100 py-2.5 text-sm last:border-none dark:border-slate-800">
              <div>
                <p className="font-semibold">{g.receipt_number}</p>
                <p className="text-xs text-slate-500">{formatDate(g.received_date)}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">{formatINR(g.total_received_value)}</p>
                <Badge>{g.status}</Badge>
              </div>
            </div>
          ))}
          {poReceipts.length === 0 && <p className="text-xs text-slate-500">No goods received yet.</p>}
        </div>

        <div className="bt-card p-5">
          <h3 className="mb-3 text-base font-bold">Linked Financial Expenses ({poExpenses.length})</h3>
          {poExpenses.map((e) => (
            <div key={e.id} className="flex items-center justify-between border-b border-slate-100 py-2.5 text-sm last:border-none dark:border-slate-800">
              <div>
                <p className="font-semibold">{e.expense_code}</p>
                <p className="text-xs text-slate-500">{e.description}</p>
              </div>
              <p className={`font-bold ${e.amount < 0 ? 'text-emerald-600' : ''}`}>{formatINR(e.amount)}</p>
            </div>
          ))}
          {poExpenses.length === 0 && <p className="text-xs text-slate-500">Expense recognized upon goods receipt.</p>}
        </div>
      </div>
    </div>
  );
}
