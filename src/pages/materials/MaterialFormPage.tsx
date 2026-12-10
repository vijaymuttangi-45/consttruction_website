import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useMaterials, useProjects, useSuppliers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { generateCode } from '@/utils/formatters';
import type { MaterialCategory } from '@/types/database';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

const CATEGORIES: MaterialCategory[] = [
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

export function MaterialFormPage() {
  const { materialId } = useParams();
  const isEdit = Boolean(materialId);
  const navigate = useNavigate();
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();

  const { data: materials = [] } = useMaterials();
  const { data: suppliers = [] } = useSuppliers();
  const { data: projects = [] } = useProjects();

  const existing = materials.find((m) => m.id === materialId);

  const [form, setForm] = useState({
    material_code: generateCode('MAT'),
    name: '',
    category: 'Cement' as MaterialCategory,
    quantity: 0,
    unit: 'Bags',
    unit_price: 400,
    minimum_stock: 50,
    supplier_id: '',
    project_id: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isEdit && existing) {
      setForm({
        material_code: existing.material_code,
        name: existing.name,
        category: existing.category,
        quantity: Number(existing.quantity),
        unit: existing.unit,
        unit_price: Number(existing.unit_price),
        minimum_stock: Number(existing.minimum_stock),
        supplier_id: existing.supplier_id || '',
        project_id: existing.project_id || '',
      });
    }
  }, [isEdit, existing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    try {
      if (isEdit && existing) {
        await buildtrackService.updateMaterial(
          existing.id,
          activeCompany.id,
          {
            name: form.name.trim(),
            category: form.category,
            unit: form.unit.trim(),
            unit_price: Number(form.unit_price),
            minimum_stock: Number(form.minimum_stock),
            supplier_id: form.supplier_id || null,
            project_id: form.project_id || null,
          },
          user?.id,
          profile?.full_name
        );
        toast.success('Material updated.');
        await invalidateAll();
        navigate(`/materials/${existing.id}`);
      } else {
        const created = await buildtrackService.createMaterial(
          {
            company_id: activeCompany.id,
            material_code: form.material_code.trim(),
            name: form.name.trim(),
            category: form.category,
            quantity: Number(form.quantity),
            unit: form.unit.trim(),
            unit_price: Number(form.unit_price),
            minimum_stock: Number(form.minimum_stock),
            supplier_id: form.supplier_id || null,
            project_id: form.project_id || null,
          },
          user?.id,
          profile?.full_name
        );
        toast.success('Material added to inventory.');
        await invalidateAll();
        navigate(`/materials/${created.id}`);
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
        title={isEdit ? 'Edit Material' : 'Add Material'}
        subtitle="Define material specifications, reorder threshold, valuation unit price, and primary supplier."
        actions={<Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/materials')}>Back</Button>}
      />

      <form onSubmit={handleSubmit} className="bt-card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Material Code</label>
            <input type="text" required disabled={isEdit} value={form.material_code} onChange={(e) => setForm((f) => ({ ...f, material_code: e.target.value }))} className="bt-input" />
          </div>
          <div className="sm:col-span-2">
            <label className="bt-label">Material Name</label>
            <input type="text" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="OPC 53 Grade Cement" className="bt-input" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="bt-label">Category</label>
            <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as MaterialCategory }))} className="bt-input">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Unit (e.g., Bags, MT, Brass)</label>
            <input type="text" required value={form.unit} onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Valuation Unit Price (₹)</label>
            <input type="number" min={0} step="0.01" required value={form.unit_price} onChange={(e) => setForm((f) => ({ ...f, unit_price: Number(e.target.value) }))} className="bt-input" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">{isEdit ? 'Current Quantity (Update via Transactions)' : 'Opening Quantity'}</label>
            <input type="number" min={0} step="0.01" disabled={isEdit} value={form.quantity} onChange={(e) => setForm((f) => ({ ...f, quantity: Number(e.target.value) }))} className="bt-input" />
          </div>
          <div>
            <label className="bt-label">Minimum Stock Alert Threshold</label>
            <input type="number" min={0} step="0.01" required value={form.minimum_stock} onChange={(e) => setForm((f) => ({ ...f, minimum_stock: Number(e.target.value) }))} className="bt-input" />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="bt-label">Preferred Supplier</label>
            <select value={form.supplier_id} onChange={(e) => setForm((f) => ({ ...f, supplier_id: e.target.value }))} className="bt-input">
              <option value="">None selected</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.company_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="bt-label">Assigned Project</label>
            <select value={form.project_id} onChange={(e) => setForm((f) => ({ ...f, project_id: e.target.value }))} className="bt-input">
              <option value="">Central Yard</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <Button variant="outline" onClick={() => navigate('/materials')}>Cancel</Button>
          <Button type="submit" variant="accent" loading={saving} icon={<Save className="h-4 w-4" />}>
            {isEdit ? 'Save Changes' : 'Add Material'}
          </Button>
        </div>
      </form>
    </div>
  );
}
