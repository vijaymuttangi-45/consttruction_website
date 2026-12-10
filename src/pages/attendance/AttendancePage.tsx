import { useMemo, useState } from 'react';
import { CalendarCheck, IndianRupee, Search } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useAttendance, useInvalidateAll, useProjects, useWorkers } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, formatINR, getMonthDateRange } from '@/utils/formatters';
import { filterWorkersAssignedToProject } from '@/utils/workers';
import { permissions } from '@/utils/permissions';
import type { AttendanceStatus } from '@/types/database';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function AttendancePage() {
  const { activeCompany, activeRole, user } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: projects = [] } = useProjects();
  const { data: workers = [] } = useWorkers();
  const { data: attendance = [] } = useAttendance();

  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'daily' | 'monthly'>('daily');
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [processingPayroll, setProcessingPayroll] = useState(false);

  const effectiveProjectId = selectedProjectId || projects[0]?.id || '';
  const canProcessPayroll = permissions.canManageBudgetsAndExpenses(activeRole);

  const projectWorkers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return filterWorkersAssignedToProject(workers, effectiveProjectId)
      .filter((worker) => !q || `${worker.full_name} ${worker.worker_code} ${worker.job_role}`.toLowerCase().includes(q));
  }, [workers, effectiveProjectId, search]);

  const dailyRecordsMap = useMemo(() => {
    const map = new Map<string, (typeof attendance)[number]>();
    attendance
      .filter((a) => a.attendance_date === selectedDate && (!effectiveProjectId || a.project_id === effectiveProjectId))
      .forEach((a) => map.set(a.worker_id, a));
    return map;
  }, [attendance, selectedDate, effectiveProjectId]);

  const monthlySummary = useMemo(() => {
    const q = search.trim().toLowerCase();
    return workers.flatMap((w) => {
      const logs = attendance.filter(
        (a) =>
          a.worker_id === w.id &&
          a.attendance_date.startsWith(monthFilter) &&
          (!effectiveProjectId || a.project_id === effectiveProjectId)
      );
      if (!effectiveProjectId || (w.assigned_project_id !== effectiveProjectId && logs.length === 0)) return [];
      if (q && !`${w.full_name} ${w.worker_code} ${w.job_role}`.toLowerCase().includes(q)) return [];
      const present = logs.filter((l) => l.status === 'Present').length;
      const half = logs.filter((l) => l.status === 'Half Day').length;
      const absent = logs.filter((l) => l.status === 'Absent').length;
      const pct = logs.length > 0 ? Math.round(((present + half * 0.5) / logs.length) * 100) : 0;
      const wages = logs.reduce((s, l) => s + Number(l.wage_amount || 0), 0);
      return [{ worker: w, present, half, absent, total: logs.length, pct, wages }];
    });
  }, [workers, attendance, monthFilter, effectiveProjectId, search]);

  const handleMark = async (workerId: string, dailyWage: number, status: AttendanceStatus) => {
    if (!activeCompany || !effectiveProjectId) {
      toast.error('Please select a project first.');
      return;
    }
    const existing = dailyRecordsMap.get(workerId);
    if (existing?.payroll_expense_id) {
      toast.error('This attendance entry has already been posted to payroll and cannot be modified.');
      return;
    }
    const hours = status === 'Present' ? 8 : status === 'Half Day' ? 4 : 0;
    const wage = status === 'Present' ? dailyWage : status === 'Half Day' ? dailyWage * 0.5 : 0;

    try {
      await buildtrackService.upsertAttendance({
        company_id: activeCompany.id,
        worker_id: workerId,
        project_id: effectiveProjectId,
        attendance_date: selectedDate,
        status,
        hours_worked: hours,
        wage_amount: wage,
        marked_by: user?.id,
      });
      await invalidateAll();
      toast.success(`Marked ${status} for ${formatDate(selectedDate)}`);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const handleRunPayroll = async () => {
    if (!effectiveProjectId) {
      toast.error('Select a project to run payroll.');
      return;
    }
    const { startDate, endDate } = getMonthDateRange(monthFilter);
    setProcessingPayroll(true);
    try {
      await buildtrackService.processAttendancePayroll(effectiveProjectId, startDate, endDate);
      await invalidateAll();
      toast.success('Payroll posted as a single Labour Expense without duplicate entries!');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setProcessingPayroll(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance Management"
        subtitle="Mark daily site attendance with duplicate-date protection and one-time payroll posting."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant={viewMode === 'daily' ? 'primary' : 'outline'} onClick={() => setViewMode('daily')}>
              Daily Muster Roll
            </Button>
            <Button variant={viewMode === 'monthly' ? 'primary' : 'outline'} onClick={() => setViewMode('monthly')}>
              Monthly Summary
            </Button>
            {canProcessPayroll && (
              <Button
                variant="accent"
                disabled={!effectiveProjectId}
                loading={processingPayroll}
                icon={<IndianRupee className="h-4 w-4" />}
                onClick={handleRunPayroll}
              >
                Post Unbilled Wages to Expenses
              </Button>
            )}
          </div>
        }
      />

      <div className="bt-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <select value={effectiveProjectId} onChange={(e) => setSelectedProjectId(e.target.value)} className="bt-input sm:w-64">
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>

        {viewMode === 'daily' ? (
          <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="bt-input sm:w-44" />
        ) : (
          <input type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} className="bt-input sm:w-44" />
        )}

        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter workers..."
            className="bt-input pl-9"
          />
        </div>
      </div>

      {viewMode === 'daily' ? (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Worker</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Daily Wage</th>
                <th className="px-4 py-3">Status on {formatDate(selectedDate)}</th>
                <th className="px-4 py-3 text-right">Mark Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {projectWorkers.map((w) => {
                const record = dailyRecordsMap.get(w.id);
                return (
                  <tr key={w.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <p className="font-semibold">{w.full_name}</p>
                      <p className="text-xs text-slate-500">{w.worker_code}</p>
                    </td>
                    <td className="px-4 py-3">{w.job_role}</td>
                    <td className="px-4 py-3 font-medium">{formatINR(w.daily_wage)}</td>
                    <td className="px-4 py-3">
                      {record ? (
                        <div className="flex items-center gap-2">
                          <Badge>{record.status}</Badge>
                          {record.payroll_expense_id && <Badge tone="navy">Payroll Posted</Badge>}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Not marked</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        {(['Present', 'Half Day', 'Absent'] as AttendanceStatus[]).map((st) => (
                          <Button
                            key={st}
                            size="sm"
                            variant={record?.status === st ? 'accent' : 'outline'}
                            onClick={() => handleMark(w.id, w.daily_wage, st)}
                          >
                            {st}
                          </Button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {projectWorkers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                    <CalendarCheck className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                    No workers assigned to this project.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bt-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Worker</th>
                <th className="px-4 py-3">Present</th>
                <th className="px-4 py-3">Half Day</th>
                <th className="px-4 py-3">Absent</th>
                <th className="px-4 py-3">Attendance %</th>
                <th className="px-4 py-3">Accrued Wages</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {monthlySummary.map((row) => (
                <tr key={row.worker.id}>
                  <td className="px-4 py-3 font-semibold">{row.worker.full_name} ({row.worker.job_role})</td>
                  <td className="px-4 py-3 text-emerald-600 font-bold">{row.present}</td>
                  <td className="px-4 py-3 text-amber-600 font-bold">{row.half}</td>
                  <td className="px-4 py-3 text-rose-600 font-bold">{row.absent}</td>
                  <td className="px-4 py-3 font-bold">{row.pct}%</td>
                  <td className="px-4 py-3 font-bold">{formatINR(row.wages)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
