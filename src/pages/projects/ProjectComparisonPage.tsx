import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  useMaterials,
  useProjects,
  useSafetyIncidents,
  useSafetyInspections,
  useTasks,
  useWorkers,
} from '@/hooks/useCompanyData';
import { formatINRCompact } from '@/utils/formatters';
import { computeProjectHealth } from '@/utils/healthScore';
import { Badge } from '@/components/common/Badge';
import { Button } from '@/components/common/Button';
import { PageHeader } from '@/components/common/EmptyState';

export function ProjectComparisonPage() {
  const navigate = useNavigate();
  const { data: projects = [] } = useProjects();
  const { data: workers = [] } = useWorkers();
  const { data: tasks = [] } = useTasks();
  const { data: materials = [] } = useMaterials();
  const { data: inspections = [] } = useSafetyInspections();
  const { data: incidents = [] } = useSafetyIncidents();

  const rows = projects.map((p) => {
    const health = computeProjectHealth(p, tasks, materials, inspections, incidents);
    const workerCount = workers.filter((w) => w.assigned_project_id === p.id).length;
    const projTasks = tasks.filter((t) => t.project_id === p.id);
    const completedTasks = projTasks.filter((t) => t.status === 'Completed').length;
    const util = p.total_budget > 0 ? Math.round((p.actual_expenses / p.total_budget) * 100) : 0;
    return { project: p, health, workerCount, completedTasks, totalTasks: projTasks.length, util };
  });

  const chartData = rows.map((r) => ({
    name: r.project.project_code,
    Progress: Math.round(r.project.progress_percentage),
    BudgetUtilization: r.util,
    HealthScore: r.health.overallScore,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Project Comparison"
        subtitle="Side-by-side financial, operational, and health comparison across all active sites."
        actions={
          <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/projects')}>
            Back to Projects
          </Button>
        }
      />

      <div className="bt-card p-5">
        <h3 className="text-base font-bold text-navy-900 dark:text-white">Performance Comparison (%)</h3>
        <div className="mt-4 h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="name" />
              <YAxis domain={[0, 100]} />
              <Tooltip formatter={(val: number) => `${val}%`} />
              <Legend />
              <Bar dataKey="Progress" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="BudgetUtilization" fill="#f97316" radius={[4, 4, 0, 0]} />
              <Bar dataKey="HealthScore" fill="#0f2042" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bt-card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
            <tr>
              <th className="px-4 py-3">Project</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Progress</th>
              <th className="px-4 py-3">Budget</th>
              <th className="px-4 py-3">Expenses</th>
              <th className="px-4 py-3">Utilization</th>
              <th className="px-4 py-3">Workers</th>
              <th className="px-4 py-3">Tasks Done</th>
              <th className="px-4 py-3">Health</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map(({ project, health, workerCount, completedTasks, totalTasks, util }) => (
              <tr
                key={project.id}
                onClick={() => navigate(`/projects/${project.id}`)}
                className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <td className="px-4 py-3 font-semibold">{project.name}</td>
                <td className="px-4 py-3"><Badge>{project.status}</Badge></td>
                <td className="px-4 py-3">{project.progress_percentage}%</td>
                <td className="px-4 py-3">{formatINRCompact(project.total_budget)}</td>
                <td className="px-4 py-3">{formatINRCompact(project.actual_expenses)}</td>
                <td className="px-4 py-3">{util}%</td>
                <td className="px-4 py-3">{workerCount}</td>
                <td className="px-4 py-3">{completedTasks}/{totalTasks}</td>
                <td className="px-4 py-3">
                  <Badge>{`${health.status} (${health.overallScore})`}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
