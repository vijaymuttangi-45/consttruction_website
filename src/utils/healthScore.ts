import type {
  Project,
  TaskItem,
  Material,
  SafetyInspection,
  SafetyIncident,
  ProjectHealthResult,
  HealthDimension,
} from '@/types/database';
import { isTaskOverdue } from './formatters';

function scoreToStatus(score: number): 'Healthy' | 'At Risk' | 'Critical' {
  if (score >= 75) return 'Healthy';
  if (score >= 50) return 'At Risk';
  return 'Critical';
}

export function computeProjectHealth(
  project: Project,
  tasks: TaskItem[],
  materials: Material[],
  inspections: SafetyInspection[],
  incidents: SafetyIncident[]
): ProjectHealthResult {
  const explanations: string[] = [];

  // 1. Budget Health (actual vs budget vs progress)
  const budget = Math.max(project.total_budget, 1);
  const utilization = (project.actual_expenses / budget) * 100;
  let budgetScore = 100;
  let budgetReason = `Utilization at ${utilization.toFixed(1)}% of approved budget.`;

  if (utilization > 100) {
    budgetScore = Math.max(10, 45 - (utilization - 100));
    budgetReason = `Budget overrun by ${(utilization - 100).toFixed(1)}%.`;
    explanations.push(`Budget overrun: expenses exceed approved budget by ${(utilization - 100).toFixed(1)}%.`);
  } else if (utilization > project.progress_percentage + 25 && project.progress_percentage < 90) {
    budgetScore = 62;
    budgetReason = `Spend (${utilization.toFixed(0)}%) outpaces completion (${project.progress_percentage.toFixed(0)}%).`;
    explanations.push(`Cost pacing warning: ${utilization.toFixed(0)}% budget spent at ${project.progress_percentage.toFixed(0)}% progress.`);
  } else if (utilization > 88 && project.progress_percentage < 75) {
    budgetScore = 68;
    budgetReason = `High budget utilization (${utilization.toFixed(0)}%) with remaining scope.`;
    explanations.push(budgetReason);
  }

  const budgetDim: HealthDimension = {
    label: 'Budget Health',
    score: Math.round(budgetScore),
    status: scoreToStatus(budgetScore),
    reason: budgetReason,
  };

  // 2. Schedule Health (overdue tasks & project expected completion date)
  const projectTasks = tasks.filter((t) => t.project_id === project.id);
  const overdueTasks = projectTasks.filter((t) => t.status === 'Overdue' || isTaskOverdue(t.due_date, t.status));
  const today = new Date().toISOString().slice(0, 10);
  const pastDeadline = project.status !== 'Completed' && project.expected_completion_date < today;

  let scheduleScore = 100;
  let scheduleReason = `${overdueTasks.length} overdue tasks.`;
  if (project.status === 'Delayed' || pastDeadline) {
    scheduleScore -= 35;
    scheduleReason = project.status === 'Delayed' ? 'Project marked Delayed.' : 'Expected completion date has passed.';
    explanations.push(scheduleReason);
  }
  if (overdueTasks.length > 0) {
    scheduleScore -= Math.min(45, overdueTasks.length * 15);
    scheduleReason = `${overdueTasks.length} task(s) past due date.`;
    explanations.push(`${overdueTasks.length} overdue task(s) impacting critical schedule.`);
  }
  scheduleScore = Math.max(10, scheduleScore);

  const scheduleDim: HealthDimension = {
    label: 'Schedule Health',
    score: Math.round(scheduleScore),
    status: scoreToStatus(scheduleScore),
    reason: scheduleReason,
  };

  // 3. Progress Health (actual progress vs elapsed timeline)
  const startMs = new Date(project.start_date).getTime();
  const endMs = new Date(project.expected_completion_date).getTime();
  const nowMs = Date.now();
  const totalSpan = Math.max(1, endMs - startMs);
  const elapsedPct = Math.min(100, Math.max(0, ((nowMs - startMs) / totalSpan) * 100));
  const variance = project.progress_percentage - elapsedPct;

  let progressScore = 95;
  let progressReason = `Progress ${project.progress_percentage.toFixed(0)}% vs ${elapsedPct.toFixed(0)}% elapsed timeline.`;
  if (project.status === 'Completed') {
    progressScore = 100;
    progressReason = 'Project delivered and marked Completed.';
  } else if (variance < -25) {
    progressScore = 45;
    explanations.push(`Behind schedule: ${project.progress_percentage.toFixed(0)}% completed vs ${elapsedPct.toFixed(0)}% time elapsed.`);
  } else if (variance < -10) {
    progressScore = 70;
    explanations.push(`Slightly behind planned timeline (${Math.abs(variance).toFixed(0)}% lag).`);
  }

  const progressDim: HealthDimension = {
    label: 'Progress Health',
    score: Math.round(progressScore),
    status: scoreToStatus(progressScore),
    reason: progressReason,
  };

  // 4. Inventory Health (low stock / zero stock materials assigned to project)
  const projMaterials = materials.filter((m) => m.project_id === project.id || !m.project_id);
  const criticalShortages = projMaterials.filter((m) => m.quantity <= 0);
  const lowStock = projMaterials.filter((m) => m.quantity > 0 && m.quantity <= m.minimum_stock);

  let invScore = 100 - criticalShortages.length * 30 - lowStock.length * 15;
  invScore = Math.max(15, invScore);
  const invReason =
    criticalShortages.length > 0
      ? `${criticalShortages.length} out-of-stock and ${lowStock.length} low-stock material(s).`
      : lowStock.length > 0
      ? `${lowStock.length} material(s) below minimum reorder threshold.`
      : 'All tracked materials adequately stocked.';

  if (criticalShortages.length > 0 || lowStock.length > 0) {
    explanations.push(`Inventory alert: ${invReason}`);
  }

  const inventoryDim: HealthDimension = {
    label: 'Inventory Health',
    score: Math.round(invScore),
    status: scoreToStatus(invScore),
    reason: invReason,
  };

  // 5. Safety Health (open high/critical inspections & open incidents)
  const openHighInspections = inspections.filter(
    (i) => i.project_id === project.id && i.status !== 'Resolved' && (i.severity === 'High' || i.severity === 'Critical')
  );
  const openAnyInspections = inspections.filter(
    (i) => i.project_id === project.id && i.status !== 'Resolved'
  );
  const openIncidents = incidents.filter(
    (inc) => inc.project_id === project.id && inc.status !== 'Closed'
  );

  let safetyScore = 100 - openHighInspections.length * 25 - openIncidents.length * 20 - (openAnyInspections.length - openHighInspections.length) * 8;
  safetyScore = Math.max(15, safetyScore);
  const safetyReason =
    openHighInspections.length > 0 || openIncidents.length > 0
      ? `${openHighInspections.length} high/critical inspection issue(s), ${openIncidents.length} open incident(s).`
      : openAnyInspections.length > 0
      ? `${openAnyInspections.length} minor safety observation(s) pending resolution.`
      : 'No open safety hazards or incidents.';

  if (openHighInspections.length > 0 || openIncidents.length > 0) {
    explanations.push(`Safety risk: ${safetyReason}`);
  }

  const safetyDim: HealthDimension = {
    label: 'Safety Health',
    score: Math.round(safetyScore),
    status: scoreToStatus(safetyScore),
    reason: safetyReason,
  };

  let overallScore = Math.round(
    budgetDim.score * 0.25 +
      scheduleDim.score * 0.25 +
      progressDim.score * 0.2 +
      inventoryDim.score * 0.15 +
      safetyDim.score * 0.15
  );

  if (
    utilization > 100 &&
    overdueTasks.length > 0 &&
    criticalShortages.length > 0 &&
    (openHighInspections.length > 0 || openIncidents.length > 0)
  ) {
    overallScore = Math.max(0, overallScore - 15);
  }

  if (explanations.length === 0) {
    explanations.push('All operational dimensions (budget, schedule, progress, inventory, safety) are within healthy thresholds.');
  }

  return {
    overallScore,
    status: scoreToStatus(overallScore),
    dimensions: {
      budget: budgetDim,
      schedule: scheduleDim,
      progress: progressDim,
      inventory: inventoryDim,
      safety: safetyDim,
    },
    explanations,
  };
}
