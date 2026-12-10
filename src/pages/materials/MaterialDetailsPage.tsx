import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit } from 'lucide-react';
import { useMaterials, useMaterialTransactions } from '@/hooks/useCompanyData';
import { formatDateTime, formatINR } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function MaterialDetailsPage() {
  const { materialId } = useParams();
  const navigate = useNavigate();
  const { data: materials = [] } = useMaterials();
  const { data: transactions = [] } = useMaterialTransactions();

  const material = materials.find((m) => m.id === materialId);
  const history = useMemo(() => transactions.filter((t) => t.material_id === materialId), [transactions, materialId]);

  if (!material) {
    return (
      <div className="bt-card p-10 text-center">
        <p className="text-sm text-slate-500">Material not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/materials')}>Back</Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={material.name}
        subtitle={`${material.material_code} • ${material.category} • Supplier: ${material.supplier?.company_name || 'Not linked'}`}
        actions={
          <>
            <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/materials')}>Inventory</Button>
            <Button variant="accent" icon={<Edit className="h-4 w-4" />} onClick={() => navigate(`/materials/${material.id}/edit`)}>Edit</Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Available Stock</p>
          <p className="mt-1 text-2xl font-extrabold">{material.quantity} {material.unit}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Unit Cost</p>
          <p className="mt-1 text-2xl font-extrabold">{formatINR(material.unit_price)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Stock Valuation</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-white">{formatINR(material.stock_value)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs text-slate-400">Reorder Level</p>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-xl font-extrabold">{material.minimum_stock} {material.unit}</span>
            <Badge>{material.quantity <= material.minimum_stock ? 'Low Stock' : 'Healthy'}</Badge>
          </div>
        </div>
      </div>

      <div className="bt-card p-5">
        <h3 className="mb-4 text-base font-bold">Stock Transaction Ledger ({history.length})</h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {history.map((tx) => (
            <div key={tx.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <div className="flex items-center gap-2">
                  <Badge>{tx.transaction_type}</Badge>
                  <span className="font-semibold">{tx.project?.name || 'Central Yard'}</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{formatDateTime(tx.created_at)} • {tx.notes || '—'}</p>
              </div>
              <div className="text-right">
                <p className={`font-bold ${tx.quantity_delta < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {tx.quantity_delta > 0 ? `+${tx.quantity_delta}` : tx.quantity_delta} {material.unit}
                </p>
                <p className="text-xs text-slate-500">Bal: {tx.quantity_after} • {formatINR(tx.total_cost)}</p>
              </div>
            </div>
          ))}
          {history.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No stock transactions yet.</p>}
        </div>
      </div>
    </div>
  );
}
