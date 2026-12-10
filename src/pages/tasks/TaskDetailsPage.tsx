import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Edit } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { useInvalidateAll, useTasks } from '@/hooks/useCompanyData';
import { buildtrackService } from '@/services/buildtrackService';
import { formatDate, isTaskOverdue } from '@/utils/formatters';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function TaskDetailsPage() {
  const { taskId } = useParams();
  const navigate = useNavigate();
  const { activeCompany, user, profile } = useAuth();
  const invalidateAll = useInvalidateAll();
  const { data: tasks = [] } = useTasks();

  const task = tasks.find((t) => t.id === taskId);

  if (!task) {
    return (
      <div className="bt-card p-10 text-center">
        <p className="text-sm text-slate-500">Task not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/tasks')}>Back</Button>
      </div>
    );
  }

  const effectiveStatus = task.status !== 'Completed' && isTaskOverdue(task.due_date, task.status) ? 'Overdue' : task.status;

  const handleComplete = async () => {
    if (!activeCompany) return;
    try {
      await buildtrackService.updateTask(task.id, activeCompany.id, { status: 'Completed' }, user?.id, profile?.full_name);
      await invalidateAll();
      toast.success('Task completed & project progress updated!');
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={task.title}
        subtitle={`${task.task_code} • ${task.project?.name}`}
        actions={
          <>
            <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/tasks')}>Tasks</Button>
            <Button variant="outline" icon={<Edit className="h-4 w-4" />} onClick={() => navigate(`/tasks/${task.id}/edit`)}>Edit</Button>
            {task.status !== 'Completed' && (
              <Button variant="accent" icon={<CheckCircle2 className="h-4 w-4" />} onClick={handleComplete}>
                Mark Completed
              </Button>
            )}
          </>
        }
      />

      <div className="bt-card space-y-4 p-6">
        <div className="flex gap-2">
          <Badge>{effectiveStatus}</Badge>
          <Badge>{task.priority} Priority</Badge>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">{task.description || 'No additional description provided.'}</p>
        <dl className="grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2 dark:border-slate-800">
          <div>
            <dt className="text-xs text-slate-400">Assigned Worker</dt>
            <dd className="font-semibold">{task.assigned_worker?.full_name || 'Unassigned'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Estimated Duration & Weight</dt>
            <dd className="font-semibold">{task.estimated_duration} days (Weight: {task.weight})</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Start Date</dt>
            <dd className="font-semibold">{formatDate(task.start_date)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-400">Due Date</dt>
            <dd className="font-semibold">{formatDate(task.due_date)}</dd>
          </div>
          {task.actual_completion_date && (
            <div>
              <dt className="text-xs text-slate-400">Completed On</dt>
              <dd className="font-semibold text-emerald-600">{formatDate(task.actual_completion_date)}</dd>
            </div>
          )}
        </dl>
      </div>
    </div>
  );
}
