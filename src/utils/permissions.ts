import type { UserRole } from '@/types/database';

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrator',
  project_manager: 'Project Manager',
  site_engineer: 'Site Engineer',
  supervisor: 'Supervisor',
};

export const permissions = {
  canManageCompany: (role: UserRole | null) => role === 'admin',
  canManageUsers: (role: UserRole | null) => role === 'admin',
  canManageProjects: (role: UserRole | null) => role === 'admin' || role === 'project_manager',
  canDeleteProjects: (role: UserRole | null) => role === 'admin',
  canManageBudgetsAndExpenses: (role: UserRole | null) => role === 'admin' || role === 'project_manager',
  canManageProcurement: (role: UserRole | null) => role === 'admin' || role === 'project_manager',
  canReceiveGoods: (role: UserRole | null) => role === 'admin' || role === 'project_manager' || role === 'site_engineer',
  canManageInventory: (role: UserRole | null) => role === 'admin' || role === 'project_manager' || role === 'site_engineer',
  canOverrideNegativeStock: (role: UserRole | null) => role === 'admin' || role === 'project_manager',
  canManageWorkers: (role: UserRole | null) => role === 'admin' || role === 'project_manager' || role === 'supervisor',
  canMarkAttendance: (role: UserRole | null) => Boolean(role),
  canManageTasks: (role: UserRole | null) => Boolean(role),
  canManageSiteAndSafety: (role: UserRole | null) => Boolean(role),
  canUploadDocuments: (role: UserRole | null) => role === 'admin' || role === 'project_manager' || role === 'site_engineer',
};
