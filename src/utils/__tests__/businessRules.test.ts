import { describe, expect, it } from 'vitest';
import { formatINR, formatINRCompact, getMonthDateRange, isTaskOverdue } from '../formatters';
import { computeProjectHealth } from '../healthScore';
import { permissions } from '../permissions';
import { filterWorkersAssignedToProject } from '../workers';
import type { Material, Project, SafetyIncident, SafetyInspection, TaskItem } from '@/types/database';

describe('BUILDTRACK Formatters & Utilities', () => {
  it('formats Indian Rupees accurately', () => {
    expect(formatINR(40000)).toBe('₹40,000');
    expect(formatINR(12500000)).toBe('₹1,25,00,000');
    expect(formatINRCompact(12500000)).toBe('₹1.25 Cr');
    expect(formatINRCompact(450000)).toBe('₹4.50 L');
  });

  it('detects overdue tasks accurately while ignoring completed tasks', () => {
    expect(isTaskOverdue('2020-01-01', 'Pending')).toBe(true);
    expect(isTaskOverdue('2020-01-01', 'Completed')).toBe(false);
    expect(isTaskOverdue('2099-12-31', 'In Progress')).toBe(false);
  });

  it('uses the real last calendar day for payroll month ranges', () => {
    expect(getMonthDateRange('2024-02')).toEqual({ startDate: '2024-02-01', endDate: '2024-02-29' });
    expect(getMonthDateRange('2026-04')).toEqual({ startDate: '2026-04-01', endDate: '2026-04-30' });
    expect(() => getMonthDateRange('2026-13')).toThrow(RangeError);
  });
});

describe('BUILDTRACK Role Permissions Matrix', () => {
  it('enforces admin, PM, site engineer, and supervisor privileges', () => {
    expect(permissions.canManageCompany('admin')).toBe(true);
    expect(permissions.canManageCompany('project_manager')).toBe(false);
    expect(permissions.canManageProjects('project_manager')).toBe(true);
    expect(permissions.canDeleteProjects('project_manager')).toBe(false);
    expect(permissions.canReceiveGoods('site_engineer')).toBe(true);
    expect(permissions.canManageBudgetsAndExpenses('site_engineer')).toBe(false);
    expect(permissions.canManageWorkers('supervisor')).toBe(true);
    expect(permissions.canOverrideNegativeStock('site_engineer')).toBe(false);
    expect(permissions.canOverrideNegativeStock('admin')).toBe(true);
  });
});

describe('BUILDTRACK Project Attendance Roster', () => {
  const workers = [
    { id: 'assigned', assigned_project_id: 'p1' },
    { id: 'other', assigned_project_id: 'p2' },
    { id: 'unassigned', assigned_project_id: null },
  ];

  it('includes only workers assigned to the selected project', () => {
    expect(filterWorkersAssignedToProject(workers, 'p1')).toEqual([workers[0]]);
  });

  it('returns no muster when no project is selected', () => {
    expect(filterWorkersAssignedToProject(workers, '')).toEqual([]);
  });
});

describe('BUILDTRACK 5-Factor Project Health Indicator', () => {
  const baseProject: Project = {
    id: 'p1',
    company_id: 'c1',
    project_code: 'PRJ-001',
    name: 'Residential Apartment Construction',
    description: null,
    client_name: 'Surya Homes',
    site_location: 'Bengaluru',
    project_manager_id: null,
    start_date: '2026-01-01',
    expected_completion_date: '2099-12-31',
    actual_completion_date: null,
    total_budget: 10000000,
    actual_expenses: 2000000,
    status: 'In Progress',
    progress_percentage: 50,
    image_url: null,
    is_demo: true,
    created_by: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };

  it('scores a well-paced project with zero alerts as Healthy', () => {
    const result = computeProjectHealth(baseProject, [], [], [], []);
    expect(result.status).toBe('Healthy');
    expect(result.overallScore).toBeGreaterThanOrEqual(75);
    expect(result.explanations.length).toBeGreaterThan(0);
  });

  it('flags budget overrun, overdue tasks, out-of-stock materials, and high safety issues as Critical', () => {
    const overrunProject: Project = {
      ...baseProject,
      actual_expenses: 13000000,
      status: 'Delayed',
      progress_percentage: 15,
    };
    const overdueTasks: TaskItem[] = [
      {
        id: 't1',
        company_id: 'c1',
        task_code: 'T1',
        project_id: 'p1',
        milestone_id: null,
        title: 'Delayed Truss',
        description: null,
        assigned_worker_id: null,
        start_date: '2026-01-01',
        due_date: '2026-02-01',
        actual_completion_date: null,
        priority: 'Critical',
        status: 'Overdue',
        estimated_duration: 10,
        weight: 2,
        is_demo: true,
        created_by: null,
        created_at: '',
        updated_at: '',
      },
      {
        id: 't2',
        company_id: 'c1',
        task_code: 'T2',
        project_id: 'p1',
        milestone_id: null,
        title: 'Delayed Slab',
        description: null,
        assigned_worker_id: null,
        start_date: '2026-01-01',
        due_date: '2026-02-01',
        actual_completion_date: null,
        priority: 'High',
        status: 'Overdue',
        estimated_duration: 10,
        weight: 2,
        is_demo: true,
        created_by: null,
        created_at: '',
        updated_at: '',
      },
    ];
    const emptyMats: Material[] = [
      {
        id: 'm1',
        company_id: 'c1',
        material_code: 'M1',
        name: 'Cement',
        category: 'Cement',
        quantity: 0,
        unit: 'Bags',
        unit_price: 400,
        stock_value: 0,
        minimum_stock: 100,
        supplier_id: null,
        project_id: 'p1',
        image_url: null,
        is_demo: true,
        created_at: '',
        updated_at: '',
      },
    ];
    const highInspections: SafetyInspection[] = [
      {
        id: 's1',
        company_id: 'c1',
        project_id: 'p1',
        inspection_date: '2026-02-01',
        inspection_officer: 'Safety Officer',
        observation: 'Missing guardrail',
        severity: 'Critical',
        corrective_action: 'Install guardrail',
        status: 'Open',
        resolved_at: null,
        created_by: null,
        created_at: '',
        updated_at: '',
      },
    ];
    const openIncidents: SafetyIncident[] = [
      {
        id: 'inc1',
        company_id: 'c1',
        project_id: 'p1',
        incident_date: '2026-02-02',
        title: 'Near miss',
        description: 'Scaffolding clamp slip',
        severity: 'High',
        injured_worker_id: null,
        corrective_action: null,
        status: 'Reported',
        reported_by: null,
        created_at: '',
        updated_at: '',
      },
    ];

    const result = computeProjectHealth(overrunProject, overdueTasks, emptyMats, highInspections, openIncidents);
    expect(result.status).toBe('Critical');
    expect(result.overallScore).toBeLessThan(50);
    expect(result.explanations.some((e) => e.includes('Budget overrun'))).toBe(true);
  });
});
