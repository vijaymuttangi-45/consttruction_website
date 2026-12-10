import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { toast } from 'sonner';
import {
  useAttendance,
  useExpenses,
  useMaterials,
  useMaterialTransactions,
  useProjects,
  usePurchaseOrders,
  useSafetyInspections,
  useSiteReports,
  useTasks,
} from '@/hooks/useCompanyData';
import { useAuth } from '@/contexts/AuthContext';
import { exportToCSV, formatDate, formatINR } from '@/utils/formatters';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

type ReportType =
  | 'project_progress'
  | 'worker_attendance'
  | 'material_inventory'
  | 'material_consumption'
  | 'procurement'
  | 'project_expenses'
  | 'budget_utilization'
  | 'task_completion'
  | 'site_progress'
  | 'safety_inspections';

const REPORT_OPTIONS: { id: ReportType; label: string }[] = [
  { id: 'project_progress', label: '1. Project Progress Report' },
  { id: 'worker_attendance', label: '2. Worker Attendance Report' },
  { id: 'material_inventory', label: '3. Material Inventory Report' },
  { id: 'material_consumption', label: '4. Material Consumption Report' },
  { id: 'procurement', label: '5. Procurement Report' },
  { id: 'project_expenses', label: '6. Project Expenses Report' },
  { id: 'budget_utilization', label: '7. Budget Utilization Report' },
  { id: 'task_completion', label: '8. Task Completion Report' },
  { id: 'site_progress', label: '9. Site Progress Report' },
  { id: 'safety_inspections', label: '10. Safety Inspections Report' },
];

export function ReportsPage() {
  const { activeCompany } = useAuth();
  const { data: projects = [] } = useProjects();
  const { data: attendance = [] } = useAttendance();
  const { data: materials = [] } = useMaterials();
  const { data: materialTx = [] } = useMaterialTransactions();
  const { data: purchases = [] } = usePurchaseOrders();
  const { data: expenses = [] } = useExpenses();
  const { data: tasks = [] } = useTasks();
  const { data: siteReports = [] } = useSiteReports();
  const { data: safety = [] } = useSafetyInspections();

  const [reportType, setReportType] = useState<ReportType>('project_progress');
  const [projectId, setProjectId] = useState('All');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const inRange = (dateStr: string) => {
    if (fromDate && dateStr < fromDate) return false;
    if (toDate && dateStr > toDate) return false;
    return true;
  };

  const reportData = useMemo<{ title: string; headers: string[]; rows: (string | number)[][] }>(() => {
    const matchProj = (pid?: string | null) => projectId === 'All' || pid === projectId;

    switch (reportType) {
      case 'project_progress':
        return {
          title: 'Project Progress Report',
          headers: ['Code', 'Project', 'Client', 'Status', 'Progress %', 'Target Date'],
          rows: projects
            .filter((p) => matchProj(p.id))
            .map((p) => [p.project_code, p.name, p.client_name, p.status, `${p.progress_percentage}%`, formatDate(p.expected_completion_date)]),
        };
      case 'worker_attendance':
        return {
          title: 'Worker Attendance Report',
          headers: ['Date', 'Worker', 'Role', 'Project', 'Status', 'Hours', 'Wage (INR)'],
          rows: attendance
            .filter((a) => matchProj(a.project_id) && inRange(a.attendance_date))
            .map((a) => [
              formatDate(a.attendance_date),
              a.worker?.full_name || '',
              a.worker?.job_role || '',
              a.project?.name || '',
              a.status,
              a.hours_worked,
              formatINR(a.wage_amount),
            ]),
        };
      case 'material_inventory':
        return {
          title: 'Material Inventory Report',
          headers: ['Code', 'Material', 'Category', 'Quantity', 'Unit Price', 'Stock Value (INR)', 'Min Stock'],
          rows: materials
            .filter((m) => matchProj(m.project_id))
            .map((m) => [
              m.material_code,
              m.name,
              m.category,
              `${m.quantity} ${m.unit}`,
              formatINR(m.unit_price),
              formatINR(m.stock_value),
              `${m.minimum_stock} ${m.unit}`,
            ]),
        };
      case 'material_consumption':
        return {
          title: 'Material Consumption Report',
          headers: ['Date', 'Material', 'Project', 'Qty Used', 'Balance After', 'Allocated Cost (INR)', 'Notes'],
          rows: materialTx
            .filter((t) => t.transaction_type === 'Consumption' && matchProj(t.project_id) && inRange(t.created_at.slice(0, 10)))
            .map((t) => [
              formatDate(t.created_at),
              t.material?.name || '',
              t.project?.name || '',
              `${Math.abs(t.quantity_delta)} ${t.material?.unit || ''}`,
              t.quantity_after,
              formatINR(t.total_cost),
              t.notes || '—',
            ]),
        };
      case 'procurement':
        return {
          title: 'Procurement Report',
          headers: ['PO Number', 'Date', 'Project', 'Supplier', 'Status', 'Payment', 'Total (INR)'],
          rows: purchases
            .filter((po) => matchProj(po.project_id) && inRange(po.order_date))
            .map((po) => [
              po.po_number,
              formatDate(po.order_date),
              po.project?.name || '',
              po.supplier?.company_name || '',
              po.status,
              po.payment_status,
              formatINR(po.total_amount),
            ]),
        };
      case 'project_expenses':
        return {
          title: 'Project Expenses Report',
          headers: ['Code', 'Date', 'Project', 'Category', 'Description', 'Method', 'Amount (INR)'],
          rows: expenses
            .filter((e) => matchProj(e.project_id) && inRange(e.expense_date))
            .map((e) => [
              e.expense_code,
              formatDate(e.expense_date),
              e.project?.name || '',
              e.category,
              e.description,
              e.payment_method,
              formatINR(e.amount),
            ]),
        };
      case 'budget_utilization':
        return {
          title: 'Budget Utilization Report',
          headers: ['Project', 'Approved Budget', 'Actual Expenses', 'Remaining Budget', 'Utilization %'],
          rows: projects
            .filter((p) => matchProj(p.id))
            .map((p) => {
              const rem = p.total_budget - p.actual_expenses;
              const util = p.total_budget > 0 ? ((p.actual_expenses / p.total_budget) * 100).toFixed(1) : '0.0';
              return [p.name, formatINR(p.total_budget), formatINR(p.actual_expenses), formatINR(rem), `${util}%`];
            }),
        };
      case 'task_completion':
        return {
          title: 'Task Completion Report',
          headers: ['Code', 'Task', 'Project', 'Assignee', 'Due Date', 'Priority', 'Status'],
          rows: tasks
            .filter((t) => matchProj(t.project_id) && inRange(t.due_date))
            .map((t) => [
              t.task_code,
              t.title,
              t.project?.name || '',
              t.assigned_worker?.full_name || 'Unassigned',
              formatDate(t.due_date),
              t.priority,
              t.status,
            ]),
        };
      case 'site_progress':
        return {
          title: 'Site Progress Report',
          headers: ['Date', 'Project', 'Work Completed', 'Reported Progress %', 'Workers', 'Weather'],
          rows: siteReports
            .filter((r) => matchProj(r.project_id) && inRange(r.report_date))
            .map((r) => [
              formatDate(r.report_date),
              r.project?.name || '',
              r.work_completed,
              `${r.progress_percentage}%`,
              r.worker_count ?? 0,
              r.weather || '—',
            ]),
        };
      case 'safety_inspections':
        return {
          title: 'Safety Inspections Report',
          headers: ['Date', 'Project', 'Officer', 'Observation', 'Severity', 'Status', 'Corrective Action'],
          rows: safety
            .filter((s) => matchProj(s.project_id) && inRange(s.inspection_date))
            .map((s) => [
              formatDate(s.inspection_date),
              s.project?.name || '',
              s.inspection_officer,
              s.observation,
              s.severity,
              s.status,
              s.corrective_action,
            ]),
        };
    }
  }, [reportType, projectId, fromDate, toDate, projects, attendance, materials, materialTx, purchases, expenses, tasks, siteReports, safety]);

  const handleDownloadPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(16);
    doc.text(`BUILDTRACK — ${reportData.title}`, 14, 16);
    doc.setFontSize(10);
    doc.text(`Company: ${activeCompany?.name || 'BuildTrack'} | Generated: ${new Date().toLocaleString('en-IN')}`, 14, 23);

    autoTable(doc, {
      startY: 28,
      head: [reportData.headers],
      body: reportData.rows.map((r) => r.map(String)),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [15, 32, 66] },
    });

    doc.save(`buildtrack-${reportType}.pdf`);
    toast.success('PDF report downloaded.');
  };

  const handleExportCSV = () => {
    exportToCSV(`buildtrack-${reportType}.csv`, reportData.headers, reportData.rows);
    toast.success('CSV report exported.');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Generate, preview, print, or download PDF & CSV operational reports from live PostgreSQL records."
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <Button variant="outline" icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>
              Print
            </Button>
            <Button variant="outline" icon={<FileSpreadsheet className="h-4 w-4" />} onClick={handleExportCSV}>
              Export CSV
            </Button>
            <Button variant="accent" icon={<Download className="h-4 w-4" />} onClick={handleDownloadPDF}>
              Download PDF
            </Button>
          </div>
        }
      />

      <div className="no-print bt-card grid gap-3 p-4 sm:grid-cols-4">
        <div>
          <label className="bt-label">Report Type (10 Available)</label>
          <select value={reportType} onChange={(e) => setReportType(e.target.value as ReportType)} className="bt-input">
            {REPORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="bt-label">Project Selector</label>
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="bt-input">
            <option value="All">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="bt-label">From Date</label>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="bt-input" />
        </div>
        <div>
          <label className="bt-label">To Date</label>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="bt-input" />
        </div>
      </div>

      <div className="bt-card overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h2 className="text-lg font-bold text-navy-900 dark:text-white">{reportData.title}</h2>
          <p className="text-xs text-slate-500">
            {reportData.rows.length} record(s) • Live database export
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                {reportData.headers.map((h) => (
                  <th key={h} className="whitespace-nowrap px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {reportData.rows.map((row, idx) => (
                <tr key={idx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-4 py-3">{cell}</td>
                  ))}
                </tr>
              ))}
              {reportData.rows.length === 0 && (
                <tr>
                  <td colSpan={reportData.headers.length} className="px-4 py-10 text-center text-sm text-slate-500">
                    No matching records for the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
