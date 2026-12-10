import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase, isSupabaseConfigured } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

const TABLE_TO_KEYS: Record<string, string[]> = {
  projects: ['projects', 'projectBudgets'],
  project_budgets: ['projectBudgets', 'projects'],
  project_milestones: ['milestones', 'projects'],
  workers: ['workers', 'workerAssignments'],
  worker_assignments: ['workerAssignments', 'workers'],
  attendance: ['attendance', 'expenses', 'projects'],
  materials: ['materials', 'materialTransactions'],
  material_transactions: ['materialTransactions', 'materials'],
  suppliers: ['suppliers'],
  supplier_payments: ['supplierPayments', 'suppliers', 'purchaseOrders'],
  material_requests: ['materialRequests'],
  purchase_orders: ['purchaseOrders', 'suppliers'],
  goods_receipts: ['goodsReceipts', 'purchaseOrders', 'materials', 'expenses'],
  expenses: ['expenses', 'projects'],
  tasks: ['tasks', 'projects'],
  site_reports: ['siteReports', 'notifications'],
  safety_inspections: ['safetyInspections', 'notifications'],
  safety_incidents: ['safetyIncidents', 'notifications'],
  project_documents: ['documents'],
  notifications: ['notifications'],
  audit_logs: ['auditLogs'],
};

export function useRealtimeSync() {
  const { activeCompany } = useAuth();
  const queryClient = useQueryClient();
  const companyId = activeCompany?.id;

  useEffect(() => {
    if (!companyId || !isSupabaseConfigured) return;

    const channel = supabase
      .channel(`buildtrack-sync-${companyId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', filter: `company_id=eq.${companyId}` },
        (payload) => {
          const keys = TABLE_TO_KEYS[payload.table];
          if (keys) {
            keys.forEach((k) => {
              queryClient.invalidateQueries({ queryKey: [k, companyId] });
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [companyId, queryClient]);
}
