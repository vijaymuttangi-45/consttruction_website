-- ============================================================================
-- BUILDTRACK - Migration 002: Row Level Security (RLS) & Role Permissions
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_company_member(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.company_members cm
    WHERE cm.company_id = p_company_id
      AND cm.user_id = auth.uid()
      AND cm.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.get_company_role(p_company_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT cm.role
  FROM public.company_members cm
  WHERE cm.company_id = p_company_id
    AND cm.user_id = auth.uid()
    AND cm.is_active = TRUE
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.has_company_role(p_company_id UUID, p_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.company_members cm
    WHERE cm.company_id = p_company_id
      AND cm.user_id = auth.uid()
      AND cm.is_active = TRUE
      AND cm.role = ANY(p_roles)
  );
$$;

-- Enable RLS on all 26 tables
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_budgets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.material_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goods_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safety_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_change_orders ENABLE ROW LEVEL SECURITY;

-- 1. companies
DROP POLICY IF EXISTS companies_select ON public.companies;
CREATE POLICY companies_select ON public.companies FOR SELECT
  USING (public.is_company_member(id) OR created_by = auth.uid());

DROP POLICY IF EXISTS companies_insert ON public.companies;
CREATE POLICY companies_insert ON public.companies FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS companies_update ON public.companies;
CREATE POLICY companies_update ON public.companies FOR UPDATE
  USING (public.has_company_role(id, ARRAY['admin']));

-- 2. profiles
DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles FOR SELECT
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.company_members cm1
      JOIN public.company_members cm2 ON cm1.company_id = cm2.company_id
      WHERE cm1.user_id = auth.uid() AND cm2.user_id = profiles.id
    )
  );

DROP POLICY IF EXISTS profiles_insert ON public.profiles;
CREATE POLICY profiles_insert ON public.profiles FOR INSERT
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE
  USING (id = auth.uid());

-- 3. company_members
DROP POLICY IF EXISTS company_members_select ON public.company_members;
CREATE POLICY company_members_select ON public.company_members FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS company_members_insert ON public.company_members;
CREATE POLICY company_members_insert ON public.company_members FOR INSERT
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin']) OR user_id = auth.uid());

DROP POLICY IF EXISTS company_members_update ON public.company_members;
CREATE POLICY company_members_update ON public.company_members FOR UPDATE
  USING (public.has_company_role(company_id, ARRAY['admin']));

DROP POLICY IF EXISTS company_members_delete ON public.company_members;
CREATE POLICY company_members_delete ON public.company_members FOR DELETE
  USING (public.has_company_role(company_id, ARRAY['admin']));

-- 4. projects (Admin & PM manage; all company members can read)
DROP POLICY IF EXISTS projects_select ON public.projects;
CREATE POLICY projects_select ON public.projects FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS projects_insert ON public.projects;
CREATE POLICY projects_insert ON public.projects FOR INSERT
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

DROP POLICY IF EXISTS projects_update ON public.projects;
CREATE POLICY projects_update ON public.projects FOR UPDATE
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));

DROP POLICY IF EXISTS projects_delete ON public.projects;
CREATE POLICY projects_delete ON public.projects FOR DELETE
  USING (public.has_company_role(company_id, ARRAY['admin']));

-- 5. project_budgets
DROP POLICY IF EXISTS project_budgets_select ON public.project_budgets;
CREATE POLICY project_budgets_select ON public.project_budgets FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS project_budgets_insert ON public.project_budgets;
CREATE POLICY project_budgets_insert ON public.project_budgets FOR INSERT
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

-- 6. workers & 7. worker_assignments & 8. attendance
DROP POLICY IF EXISTS workers_select ON public.workers;
CREATE POLICY workers_select ON public.workers FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS workers_write ON public.workers;
CREATE POLICY workers_write ON public.workers FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'supervisor']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'supervisor']));

DROP POLICY IF EXISTS worker_assignments_select ON public.worker_assignments;
CREATE POLICY worker_assignments_select ON public.worker_assignments FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS worker_assignments_write ON public.worker_assignments;
CREATE POLICY worker_assignments_write ON public.worker_assignments FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'supervisor']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'supervisor']));

DROP POLICY IF EXISTS attendance_select ON public.attendance;
CREATE POLICY attendance_select ON public.attendance FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS attendance_write ON public.attendance;
CREATE POLICY attendance_write ON public.attendance FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']));

-- 9. materials & 10. material_transactions & 11. suppliers & 12. material_requests
DROP POLICY IF EXISTS materials_select ON public.materials;
CREATE POLICY materials_select ON public.materials FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS materials_write ON public.materials;
CREATE POLICY materials_write ON public.materials FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));

DROP POLICY IF EXISTS material_transactions_select ON public.material_transactions;
CREATE POLICY material_transactions_select ON public.material_transactions FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS material_transactions_insert ON public.material_transactions;
CREATE POLICY material_transactions_insert ON public.material_transactions FOR INSERT
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));

DROP POLICY IF EXISTS suppliers_select ON public.suppliers;
CREATE POLICY suppliers_select ON public.suppliers FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS suppliers_write ON public.suppliers;
CREATE POLICY suppliers_write ON public.suppliers FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

DROP POLICY IF EXISTS material_requests_select ON public.material_requests;
CREATE POLICY material_requests_select ON public.material_requests FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS material_requests_write ON public.material_requests;
CREATE POLICY material_requests_write ON public.material_requests FOR ALL
  USING (public.is_company_member(company_id))
  WITH CHECK (public.is_company_member(company_id));

-- 13. purchase_orders & 14. purchase_order_items & 15. goods_receipts
DROP POLICY IF EXISTS purchase_orders_select ON public.purchase_orders;
CREATE POLICY purchase_orders_select ON public.purchase_orders FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS purchase_orders_write ON public.purchase_orders;
CREATE POLICY purchase_orders_write ON public.purchase_orders FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

DROP POLICY IF EXISTS po_items_select ON public.purchase_order_items;
CREATE POLICY po_items_select ON public.purchase_order_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND public.is_company_member(po.company_id)
    )
  );

DROP POLICY IF EXISTS po_items_write ON public.purchase_order_items;
CREATE POLICY po_items_write ON public.purchase_order_items FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND public.has_company_role(po.company_id, ARRAY['admin', 'project_manager'])
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.purchase_orders po
      WHERE po.id = purchase_order_items.purchase_order_id
        AND public.has_company_role(po.company_id, ARRAY['admin', 'project_manager'])
    )
  );

DROP POLICY IF EXISTS goods_receipts_select ON public.goods_receipts;
CREATE POLICY goods_receipts_select ON public.goods_receipts FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS goods_receipts_insert ON public.goods_receipts;
CREATE POLICY goods_receipts_insert ON public.goods_receipts FOR INSERT
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));

-- 16. expenses & 17. supplier_payments
DROP POLICY IF EXISTS expenses_select ON public.expenses;
CREATE POLICY expenses_select ON public.expenses FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS expenses_write ON public.expenses;
CREATE POLICY expenses_write ON public.expenses FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

DROP POLICY IF EXISTS supplier_payments_select ON public.supplier_payments;
CREATE POLICY supplier_payments_select ON public.supplier_payments FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS supplier_payments_insert ON public.supplier_payments;
CREATE POLICY supplier_payments_insert ON public.supplier_payments FOR INSERT
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

-- 18. tasks & 19. project_milestones
DROP POLICY IF EXISTS tasks_select ON public.tasks;
CREATE POLICY tasks_select ON public.tasks FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS tasks_write ON public.tasks;
CREATE POLICY tasks_write ON public.tasks FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']));

DROP POLICY IF EXISTS milestones_select ON public.project_milestones;
CREATE POLICY milestones_select ON public.project_milestones FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS milestones_write ON public.project_milestones;
CREATE POLICY milestones_write ON public.project_milestones FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

-- 20. notifications
DROP POLICY IF EXISTS notifications_select ON public.notifications;
CREATE POLICY notifications_select ON public.notifications FOR SELECT
  USING (public.is_company_member(company_id) AND (user_id IS NULL OR user_id = auth.uid()));

DROP POLICY IF EXISTS notifications_write ON public.notifications;
CREATE POLICY notifications_write ON public.notifications FOR ALL
  USING (public.is_company_member(company_id))
  WITH CHECK (public.is_company_member(company_id));

-- 21. project_documents & 22. site_reports & 23. safety_inspections & 24. safety_incidents & 26. change_orders
DROP POLICY IF EXISTS documents_select ON public.project_documents;
CREATE POLICY documents_select ON public.project_documents FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS documents_write ON public.project_documents;
CREATE POLICY documents_write ON public.project_documents FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));

DROP POLICY IF EXISTS site_reports_select ON public.site_reports;
CREATE POLICY site_reports_select ON public.site_reports FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS site_reports_write ON public.site_reports;
CREATE POLICY site_reports_write ON public.site_reports FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']));

DROP POLICY IF EXISTS safety_inspections_select ON public.safety_inspections;
CREATE POLICY safety_inspections_select ON public.safety_inspections FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS safety_inspections_write ON public.safety_inspections;
CREATE POLICY safety_inspections_write ON public.safety_inspections FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']));

DROP POLICY IF EXISTS safety_incidents_select ON public.safety_incidents;
CREATE POLICY safety_incidents_select ON public.safety_incidents FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS safety_incidents_write ON public.safety_incidents;
CREATE POLICY safety_incidents_write ON public.safety_incidents FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']));

DROP POLICY IF EXISTS change_orders_select ON public.project_change_orders;
CREATE POLICY change_orders_select ON public.project_change_orders FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS change_orders_write ON public.project_change_orders;
CREATE POLICY change_orders_write ON public.project_change_orders FOR ALL
  USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager']))
  WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

-- 25. audit_logs (IMMUTABLE: Select + Insert only, NO Update or Delete)
DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select ON public.audit_logs FOR SELECT
  USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;
CREATE POLICY audit_logs_insert ON public.audit_logs FOR INSERT
  WITH CHECK (public.is_company_member(company_id));
