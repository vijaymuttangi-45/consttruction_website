import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { useExpenses } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, formatINR } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function ExpenseDetailsPage() {
  const { expenseId } = useParams();
  const navigate = useNavigate();
  const { data: expenses = [] } = useExpenses();

  const expense = expenses.find((e) => e.id === expenseId);

  if (!expense) {
    return (
      <div className="bt-card p-10 text-center">
        <p className="text-sm text-slate-500">Expense not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/expenses')}>Back</Button>
      </div>
    );
  }

  const handleOpenReceipt = async () => {
    if (!expense.receipt_url) return;
    try {
      const url = await buildtrackService.getSignedUrl('expense-receipts', expense.receipt_url);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={`${expense.expense_code} — ${expense.category}`}
        subtitle={`Project: ${expense.project?.name} • Recorded on ${formatDate(expense.expense_date)}`}
        actions={
          <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/expenses')}>
            All Expenses
          </Button>
        }
      />

      <div className="bt-card space-y-4 p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-400">Amount</p>
            <p className={`text-3xl font-extrabold ${expense.amount < 0 ? 'text-emerald-600' : 'text-navy-900 dark:text-white'}`}>
              {formatINR(expense.amount)}
            </p>
          </div>
          <div className="flex gap-2">
            <Badge>{expense.category}</Badge>
            {expense.is_reversal && <Badge tone="amber">Reversal</Badge>}
          </div>
        </div>

        <dl className="space-y-2.5 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Description</dt>
            <dd className="font-semibold text-right">{expense.description}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Payment Method</dt>
            <dd className="font-semibold">{expense.payment_method}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Supplier / Vendor</dt>
            <dd className="font-semibold">{expense.supplier?.company_name || 'Direct'}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Source Purchase Order</dt>
            <dd className="font-semibold">{expense.purchase_order?.po_number || 'Direct Operational Expense'}</dd>
          </div>
        </dl>

        {expense.receipt_url && (
          <div className="pt-2">
            <Button variant="outline" icon={<ExternalLink className="h-4 w-4" />} onClick={handleOpenReceipt}>
              View Attached Receipt
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
