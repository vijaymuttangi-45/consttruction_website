import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { buildtrackService } from '@/services/buildtrackService';
import { isSupabaseConfigured } from '@/integrations/supabase/client';

export function useCompanyQuery<T>(key: string, fetcher: (companyId: string) => Promise<T>) {
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;

  return useQuery({
    queryKey: [key, companyId],
    queryFn: () => fetcher(companyId!),
    enabled: Boolean(companyId && isSupabaseConfigured),
    staleTime: 15_000,
  });
}

export function useInvalidateAll() {
  const queryClient = useQueryClient();
  const { activeCompany } = useAuth();
  const companyId = activeCompany?.id;

  return useCallback(async () => {
    if (!companyId) return;
    await queryClient.invalidateQueries({
      predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[1] === companyId,
    });
  }, [queryClient, companyId]);
}

export function useProjects() {
  return useCompanyQuery('projects', buildtrackService.getProjects);
}

export function useProjectBudgets() {
  return useCompanyQuery('projectBudgets', buildtrackService.getProjectBudgets);
}

export function useMilestones() {
  return useCompanyQuery('milestones', buildtrackService.getMilestones);
}

export function useWorkers() {
  return useCompanyQuery('workers', buildtrackService.getWorkers);
}

export function useWorkerAssignments() {
  return useCompanyQuery('workerAssignments', buildtrackService.getWorkerAssignments);
}

export function useAttendance() {
  return useCompanyQuery('attendance', buildtrackService.getAttendance);
}

export function useMaterials() {
  return useCompanyQuery('materials', buildtrackService.getMaterials);
}

export function useMaterialTransactions() {
  return useCompanyQuery('materialTransactions', buildtrackService.getMaterialTransactions);
}

export function useSuppliers() {
  return useCompanyQuery('suppliers', buildtrackService.getSuppliers);
}

export function useSupplierPayments() {
  return useCompanyQuery('supplierPayments', buildtrackService.getSupplierPayments);
}

export function useMaterialRequests() {
  return useCompanyQuery('materialRequests', buildtrackService.getMaterialRequests);
}

export function usePurchaseOrders() {
  return useCompanyQuery('purchaseOrders', buildtrackService.getPurchaseOrders);
}

export function useGoodsReceipts() {
  return useCompanyQuery('goodsReceipts', buildtrackService.getGoodsReceipts);
}

export function useExpenses() {
  return useCompanyQuery('expenses', buildtrackService.getExpenses);
}

export function useTasks() {
  return useCompanyQuery('tasks', buildtrackService.getTasks);
}

export function useSiteReports() {
  return useCompanyQuery('siteReports', buildtrackService.getSiteReports);
}

export function useSafetyInspections() {
  return useCompanyQuery('safetyInspections', buildtrackService.getSafetyInspections);
}

export function useSafetyIncidents() {
  return useCompanyQuery('safetyIncidents', buildtrackService.getSafetyIncidents);
}

export function useDocuments() {
  return useCompanyQuery('documents', buildtrackService.getDocuments);
}

export function useNotifications() {
  return useCompanyQuery('notifications', buildtrackService.getNotifications);
}

export function useAuditLogs() {
  return useCompanyQuery('auditLogs', buildtrackService.getAuditLogs);
}

export function useCompanyMembers() {
  return useCompanyQuery('companyMembers', buildtrackService.getCompanyMembers);
}
