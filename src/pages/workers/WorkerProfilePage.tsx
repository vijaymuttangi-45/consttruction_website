import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Edit, Phone, MapPin } from 'lucide-react';
import { useAttendance, useWorkerAssignments, useWorkers } from '@/hooks/useCompanyData';
import { formatDate, formatINR } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function WorkerProfilePage() {
  const { workerId } = useParams();
  const navigate = useNavigate();
  const { data: workers = [] } = useWorkers();
  const { data: attendance = [] } = useAttendance();
  const { data: assignments = [] } = useWorkerAssignments();

  const worker = workers.find((w) => w.id === workerId);
  const workerAttendance = useMemo(() => attendance.filter((a) => a.worker_id === workerId), [attendance, workerId]);
  const workerAssignments = useMemo(() => assignments.filter((a) => a.worker_id === workerId), [assignments, workerId]);

  if (!worker) {
    return (
      <div className="bt-card p-10 text-center">
        <p className="text-sm text-slate-500">Worker not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/workers')}>Back to Workers</Button>
      </div>
    );
  }

  const presentDays = workerAttendance.filter((a) => a.status === 'Present').length;
  const halfDays = workerAttendance.filter((a) => a.status === 'Half Day').length;
  const attendancePct =
    workerAttendance.length > 0 ? Math.round(((presentDays + halfDays * 0.5) / workerAttendance.length) * 100) : 0;
  const totalEarned = workerAttendance.reduce((s, a) => s + Number(a.wage_amount || 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={worker.full_name}
        subtitle={`${worker.worker_code} • ${worker.job_role}`}
        actions={
          <>
            <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/workers')}>
              Directory
            </Button>
            <Button variant="accent" icon={<Edit className="h-4 w-4" />} onClick={() => navigate(`/workers/${worker.id}/edit`)}>
              Edit Worker
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bt-card p-4">
          <p className="text-xs font-semibold text-slate-400">Daily Wage</p>
          <p className="mt-1 text-2xl font-extrabold">{formatINR(worker.daily_wage)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs font-semibold text-slate-400">Attendance Rate</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-600">{attendancePct}%</p>
          <p className="text-xs text-slate-500">{workerAttendance.length} logged days</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs font-semibold text-slate-400">Logged Wage Total</p>
          <p className="mt-1 text-2xl font-extrabold text-navy-900 dark:text-white">{formatINR(totalEarned)}</p>
        </div>
        <div className="bt-card p-4">
          <p className="text-xs font-semibold text-slate-400">Current Assignment</p>
          <p className="mt-1 truncate text-base font-bold text-accent-600">{worker.assigned_project?.name || 'Unassigned'}</p>
          <Badge className="mt-1">{worker.employment_status}</Badge>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bt-card p-5">
          <h3 className="text-base font-bold">Contact & Employment Details</h3>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Phone</dt>
              <dd className="flex items-center gap-1 font-semibold"><Phone className="h-3.5 w-3.5 text-accent-500" /> {worker.phone}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Email</dt>
              <dd className="font-semibold">{worker.email || '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Address</dt>
              <dd className="flex items-center gap-1 font-semibold"><MapPin className="h-3.5 w-3.5 text-accent-500" /> {worker.address || '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Joining Date</dt>
              <dd className="font-semibold">{formatDate(worker.joining_date)}</dd>
            </div>
          </dl>

          <h4 className="mt-6 text-sm font-bold">Assignment History</h4>
          <div className="mt-2 space-y-2">
            {workerAssignments.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-100 p-2.5 text-xs dark:border-slate-800">
                <div>
                  <p className="font-semibold">{a.project?.name || 'Project'}</p>
                  <p className="text-slate-500">{a.assigned_role} • {formatDate(a.start_date)} to {a.end_date ? formatDate(a.end_date) : 'Present'}</p>
                </div>
                {a.is_current && <Badge tone="green">Current</Badge>}
              </div>
            ))}
          </div>
        </div>

        <div className="bt-card p-5">
          <h3 className="text-base font-bold">Attendance History</h3>
          <div className="mt-4 max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {workerAttendance.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-2.5 text-sm">
                <div>
                  <p className="font-semibold">{formatDate(a.attendance_date)}</p>
                  <p className="text-xs text-slate-500">{a.project?.name} • {a.hours_worked} hrs • {formatINR(a.wage_amount)}</p>
                </div>
                <Badge>{a.status}</Badge>
              </div>
            ))}
            {workerAttendance.length === 0 && <p className="py-6 text-center text-xs text-slate-500">No attendance logged yet.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
