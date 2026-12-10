import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  FolderKanban,
  Users,
  Package,
  Truck,
  ShoppingCart,
  IndianRupee,
  CheckSquare,
  FileText,
  ArrowRight,
} from 'lucide-react';
import { Modal } from '@/components/common/Modal';
import {
  useProjects,
  useWorkers,
  useMaterials,
  useSuppliers,
  usePurchaseOrders,
  useExpenses,
  useTasks,
  useDocuments,
} from '@/hooks/useCompanyData';
import { formatINR } from '@/utils/formatters';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
}

interface SearchHit {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  path: string;
  icon: React.ReactNode;
}

export function GlobalSearchModal({ open, onClose }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();

  const { data: projects = [] } = useProjects();
  const { data: workers = [] } = useWorkers();
  const { data: materials = [] } = useMaterials();
  const { data: suppliers = [] } = useSuppliers();
  const { data: purchases = [] } = usePurchaseOrders();
  const { data: expenses = [] } = useExpenses();
  const { data: tasks = [] } = useTasks();
  const { data: documents = [] } = useDocuments();

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const hits: SearchHit[] = [];

    projects.forEach((p) => {
      if (`${p.name} ${p.project_code} ${p.client_name} ${p.site_location}`.toLowerCase().includes(q)) {
        hits.push({
          id: `prj-${p.id}`,
          category: 'Project',
          title: p.name,
          subtitle: `${p.project_code} • ${p.site_location} • ${p.status}`,
          path: `/projects/${p.id}`,
          icon: <FolderKanban className="h-4 w-4 text-navy-600" />,
        });
      }
    });

    workers.forEach((w) => {
      if (`${w.full_name} ${w.worker_code} ${w.job_role} ${w.phone}`.toLowerCase().includes(q)) {
        hits.push({
          id: `wrk-${w.id}`,
          category: 'Worker',
          title: w.full_name,
          subtitle: `${w.worker_code} • ${w.job_role} • ${formatINR(w.daily_wage)}/day`,
          path: `/workers/${w.id}`,
          icon: <Users className="h-4 w-4 text-sky-600" />,
        });
      }
    });

    materials.forEach((m) => {
      if (`${m.name} ${m.material_code} ${m.category}`.toLowerCase().includes(q)) {
        hits.push({
          id: `mat-${m.id}`,
          category: 'Material',
          title: m.name,
          subtitle: `${m.category} • ${m.quantity} ${m.unit} in stock`,
          path: `/materials/${m.id}`,
          icon: <Package className="h-4 w-4 text-amber-600" />,
        });
      }
    });

    suppliers.forEach((s) => {
      if (`${s.company_name} ${s.name} ${s.contact_person}`.toLowerCase().includes(q)) {
        hits.push({
          id: `sup-${s.id}`,
          category: 'Supplier',
          title: s.company_name,
          subtitle: `${s.contact_person} • Balance: ${formatINR(s.outstanding_balance)}`,
          path: `/suppliers/${s.id}`,
          icon: <Truck className="h-4 w-4 text-emerald-600" />,
        });
      }
    });

    purchases.forEach((po) => {
      if (`${po.po_number} ${po.supplier?.company_name ?? ''} ${po.status}`.toLowerCase().includes(q)) {
        hits.push({
          id: `po-${po.id}`,
          category: 'Purchase Order',
          title: po.po_number,
          subtitle: `${po.supplier?.company_name ?? 'Supplier'} • ${formatINR(po.total_amount)} • ${po.status}`,
          path: `/procurement/${po.id}`,
          icon: <ShoppingCart className="h-4 w-4 text-orange-600" />,
        });
      }
    });

    expenses.forEach((e) => {
      if (`${e.expense_code} ${e.description} ${e.category}`.toLowerCase().includes(q)) {
        hits.push({
          id: `exp-${e.id}`,
          category: 'Expense',
          title: `${e.expense_code} — ${e.category}`,
          subtitle: `${e.description} • ${formatINR(e.amount)}`,
          path: `/expenses/${e.id}`,
          icon: <IndianRupee className="h-4 w-4 text-rose-600" />,
        });
      }
    });

    tasks.forEach((t) => {
      if (`${t.title} ${t.task_code} ${t.priority}`.toLowerCase().includes(q)) {
        hits.push({
          id: `tsk-${t.id}`,
          category: 'Task',
          title: t.title,
          subtitle: `${t.task_code} • ${t.priority} • ${t.status}`,
          path: `/tasks/${t.id}`,
          icon: <CheckSquare className="h-4 w-4 text-violet-600" />,
        });
      }
    });

    documents.forEach((d) => {
      if (`${d.title} ${d.file_name} ${d.category}`.toLowerCase().includes(q)) {
        hits.push({
          id: `doc-${d.id}`,
          category: 'Document',
          title: d.title,
          subtitle: `${d.category} • ${d.file_name}`,
          path: '/documents',
          icon: <FileText className="h-4 w-4 text-slate-600" />,
        });
      }
    });

    return hits.slice(0, 20);
  }, [query, projects, workers, materials, suppliers, purchases, expenses, tasks, documents]);

  const handleSelect = (path: string) => {
    onClose();
    setQuery('');
    navigate(path);
  };

  return (
    <Modal open={open} onClose={onClose} title="Global Search" subtitle="Search projects, workers, materials, suppliers, POs, expenses, tasks & documents" size="lg">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
        <input
          autoFocus
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type project name, PO number, material, worker, invoice..."
          className="bt-input pl-10"
        />
      </div>

      <div className="mt-4 max-h-96 space-y-1.5 overflow-y-auto">
        {!query.trim() ? (
          <p className="py-8 text-center text-sm text-slate-500">Start typing to search across all BUILDTRACK modules.</p>
        ) : results.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No matching records found for "{query}".</p>
        ) : (
          results.map((hit) => (
            <button
              key={hit.id}
              type="button"
              onClick={() => handleSelect(hit.path)}
              className="flex w-full items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-left transition hover:border-navy-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/70"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800">
                  {hit.icon}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-navy-900 dark:text-white">{hit.title}</p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-accent-600 dark:text-accent-400">{hit.category}</span> • {hit.subtitle}
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}
