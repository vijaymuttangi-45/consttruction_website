BEGIN;

DROP POLICY IF EXISTS company_members_insert ON public.company_members;
CREATE POLICY company_members_insert ON public.company_members
FOR INSERT TO authenticated
WITH CHECK (public.has_company_role(company_id, ARRAY['admin']));

REVOKE ALL ON FUNCTION public.recalc_project_progress(UUID)
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.prevent_project_financial_history_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.purchase_orders WHERE project_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.goods_receipts WHERE project_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.expenses WHERE project_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.supplier_payments WHERE project_id = OLD.id)
    OR EXISTS (SELECT 1 FROM public.material_transactions WHERE project_id = OLD.id)
  THEN
    RAISE EXCEPTION
      'Project cannot be deleted while procurement, expense, payment, or inventory history is linked. Retain the project for audit purposes.'
      USING ERRCODE = '23503';
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_project_financial_history_delete ON public.projects;
CREATE TRIGGER trg_prevent_project_financial_history_delete
BEFORE DELETE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.prevent_project_financial_history_delete();

COMMIT;
