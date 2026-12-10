import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useExpenses, useInvalidateAll, useProjects, useSuppliers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { generateCode } from '@/utils/formatters';
import type { ExpenseCategory, PaymentMethod } from '@/types/database';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

const CATEGORIES: ExpenseCategory[] = [
  'Labour',
  'Materials',
  'Equipment',
  'Transportation',
  'Contractor Payments',
  'Electricity',
  'Maintenance',
  'Miscellaneous',
];

const METHODS: PaymentMethod[] = ['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Credit Card'];

export function ExpenseFormPage() {
  const { expenseId } = useParams();
  const isEdit = Boolean(expenseId);
  const navigate = useNavigate();
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: expenses = [] } = useExpenses();
  const { data: projects = [] } = useProjects();
  const { data: suppliers = [] } = useSuppliers();

  const existing = expenses.find((e) => e.id === expenseId);

  const [form, setForm] = useState({
    expense_code: generateCode('EXP'),
    project_id: '',
    category: 'Labour' as ExpenseCategory,
    description: '',
    amount: 0,
    payment_method: 'Bank Transfer' as PaymentMethod,
    expense_date: new Date().toISOString().slice(0, 10),
    supplier_id: '',
  });
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit && existing) {
      setForm({
        expense_code: existing.expense_code,
        project_id: existing.project_id,
        category: existing.category,
        description: existing.description,
        amount: Number(existing.amount),
        payment_method: existing.payment_method,
        expense_date: existing.expense_date,
        supplier_id: existing.supplier_id || '',
      });
    } else if (projects[0] && !form.project_id) {
      setForm((f) => ({ ...f, project_id: projects[0].id }));
    }
  }, [isEdit, existing, projects, form.project_id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    try {
      let receiptUrl = existing?.receipt_url || null;
      if (receiptFile) {
        receiptUrl = await buildtrackService.uploadFile('expense-receipts', activeCompany.id, form.project_id || 'general', receiptFile);
      }

      if (isEdit && existing) {
        await buildtrackService.updateExpense(
          existing.id,
          activeCompany.id,
          {
            project_id: form.project_id,
            category: form.category,
            description: form.description.trim(),
            amount: Number(form.amount),
            payment_method: form.payment_method,
            expense_date: form.expense_date,
            supplier_id: form.supplier_id || null,
            receipt_url: receiptUrl,
          },
          user?.id,
          profile?.full_name
        );
        toast.success('Expense updated & project budget recalculated.');
        await invalidateAll();
        navigate(`/expenses/${existing.id}`);
      } else {
        const created = await buildtrackService.createExpense(
          {
            company_id: activeCompany.id,
            expense_code: form.expense_code.trim(),
            project_id: form.project_id || projects[0]?.id,
            category: form.category,
            description: form.description.trim(),
            amount: Number(form.amount),
            payment_method: form.payment_method,
            expense_date: form.expense_date,
            supplier_id: form.supplier_id || null,
            receipt_url: receiptUrl,
            created_by: user?.id || null,
          },
          user?.id,
          profile?.full_name
        );
        toast.success('Expense recorded! Project budget & dashboard charts updated.');
        await invalidateAll();
        navigate(`/expenses/${created.id}`);
      }
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={isEdit ? 'Edit Expense' : 'Record Expense'}
        subtitle="Direct project expenditure updates project remaining budget & utilization automatically."
        actions={<Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/expenses')}>Back</Button>}
      />

      <form onSubmit={handleSubmit} className="bt-card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Expense Code</label>
            <input type="text" required disabled={isEdit} value={form.expense_code} onChange={(e) => setForm((f) => ({ ...f, expense_code: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Project</label>
            <select required value={form.project_id} onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value }))} className="bt-input">
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Category</label>
            <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as ExpenseCategory }))} className="bt-input">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="bt-label">Description</label>
          <input type="text" required value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Concrete pump rental / Site diesel / Subcontractor bill" className="bt-input" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Amount (₹ INR)</label>
            <input type="number" min="1" step="0.01" required value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: Number(e.target.value) }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Payment Method</label>
            <select value={form.payment_method} onChange={(e) => setForm((f) => ({ ...f, payment_method: e.target.value as PaymentMethod }))} className="bt-input">
              {METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Expense Date</label>
            <input type="date" required value={form.expense_date} onChange={(e) => setForm((f) => ({ ...f, expense_date: e.target.value }))} className="bt-input" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Supplier / Vendor (Optional)</label>
            <select value={form.supplier_id} onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))} className="bt-input">
              <option value="">Direct / Non-supplier expense</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.company_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Upload Bill / Receipt (PDF or Image)</label>
            <input type="file" accept="image/*,.pdf" onChange={(e) => setReceiptFile(e.target.files?.[0] || null)} className="bt-input" />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button variant="outline" onClick={() => navigate('/expenses')}>Cancel</Button>
          <Button type="submit" variant="accent" loading={saving} icon={<Save className="h-4 w-4" />}>
            {isEdit ? 'Save Expense' : 'Record Expense'}
          </Button>
        </div>
      </form>
    </div>
  );
}
