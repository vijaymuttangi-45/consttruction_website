import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useSuppliers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function SupplierFormPage() {
  const { supplierId } = useParams();
  const isEdit = Boolean(supplierId);
  const navigate = useNavigate();
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: suppliers = [] } = useSuppliers();

  const existing = suppliers.find((s) => s.id === supplierId);

  const [form, setForm] = useState({
    name: '',
    company_name: '',
    contact_person: '',
    phone: '',
    email: '',
    address: '',
    materials_supplied: '',
    payment_terms: 'Net 30',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit && existing) {
      setForm({
        name: existing.name,
        company_name: existing.company_name,
        contact_person: existing.contact_person,
        phone: existing.phone,
        email: existing.email || '',
        address: existing.address || '',
        materials_supplied: existing.materials_supplied.join(', '),
        payment_terms: existing.payment_terms,
      });
    }
  }, [isEdit, existing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    const materialsArr = form.materials_supplied
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (isEdit && existing) {
        await buildtrackService.updateSupplier(
          existing.id,
          activeCompany.id,
          {
            name: form.name.trim(),
            company_name: form.company_name.trim(),
            contact_person: form.contact_person.trim(),
            phone: form.phone.trim(),
            email: form.email.trim() || null,
            address: form.address.trim() || null,
            materials_supplied: materialsArr,
            payment_terms: form.payment_terms,
          },
          user?.id,
          profile?.full_name
        );
        toast.success('Supplier updated.');
        await invalidateAll();
        navigate(`/suppliers/${existing.id}`);
      } else {
        const created = await buildtrackService.createSupplier(
          {
            company_id: activeCompany.id,
            name: form.name.trim(),
            company_name: form.company_name.trim(),
            contact_person: form.contact_person.trim(),
            phone: form.phone.trim(),
            email: form.email.trim() || null,
            address: form.address.trim() || null,
            materials_supplied: materialsArr,
            payment_terms: form.payment_terms,
          },
          user?.id,
          profile?.full_name
        );
        toast.success('Supplier added.');
        await invalidateAll();
        navigate(`/suppliers/${created.id}`);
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
        title={isEdit ? 'Edit Supplier' : 'Add Supplier'}
        subtitle="Maintain supplier contacts, supplied material categories, and payment terms."
        actions={<Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/suppliers')}>Back</Button>}
      />

      <form onSubmit={handleSubmit} className="bt-card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Supplier Short Name</label>
            <input type="text" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="UltraTech Distributors" className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Registered Company Name</label>
            <input type="text" required value={form.company_name} onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))} placeholder="Sri Sai Cement Agencies" className="bt-input" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Contact Person</label>
            <input type="text" required value={form.contact_person} onChange={(e) => setForm((f) => ({ ...f, contact_person: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Phone</label>
            <input type="tel" required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Email</label>
            <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="bt-input" />
          </div>
        </div>

        <div>
          <label className="bt-label">Address</label>
          <input type="text" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} className="bt-input" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Materials Supplied (comma-separated)</label>
            <input type="text" value={form.materials_supplied} onChange={(e) => setForm((f) => ({ ...f, materials_supplied: e.target.value }))} placeholder="Cement, Steel, Concrete" className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Payment Terms</label>
            <select value={form.payment_terms} onChange={(e) => setForm((f) => ({ ...f, payment_terms: e.target.value }))} className="bt-input">
              {['Cash on Delivery', 'Net 15', 'Net 30', 'Net 45', 'Advance'].map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button variant="outline" onClick={() => navigate('/suppliers')}>Cancel</Button>
          <Button type="submit" variant="accent" loading={saving} icon={<Save className="h-4 w-4" />}>
            {isEdit ? 'Save Supplier' : 'Add Supplier'}
          </Button>
        </div>
      </form>
    </div>
  );
}
