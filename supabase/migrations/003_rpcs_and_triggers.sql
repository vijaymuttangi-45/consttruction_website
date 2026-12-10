-- ============================================================================
-- BUILDTRACK - Migration 003: Transactional RPCs, Triggers & Cross-Module Sync
-- ============================================================================

-- 1. Auth Signup Trigger: Auto-create profile, company, and admin membership
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_company_name TEXT;
  v_phone TEXT;
  v_company_id UUID;
BEGIN
  v_full_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1));
  v_company_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'company_name'), ''), v_full_name || ' Constructions');
  v_phone := NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), '');

  INSERT INTO public.profiles (id, full_name, email, phone)
  VALUES (NEW.id, v_full_name, NEW.email, v_phone)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone);

  INSERT INTO public.companies (name, phone, email, created_by)
  VALUES (v_company_name, v_phone, NEW.email, NEW.id)
  RETURNING id INTO v_company_id;

  INSERT INTO public.company_members (company_id, user_id, role, is_active)
  VALUES (v_company_id, NEW.id, 'admin', TRUE)
  ON CONFLICT (company_id, user_id) DO NOTHING;

  UPDATE public.profiles
  SET default_company_id = v_company_id
  WHERE id = NEW.id AND default_company_id IS NULL;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Idempotent ensure_user_company RPC for existing auth users
CREATE OR REPLACE FUNCTION public.ensure_user_company(
  p_company_name TEXT DEFAULT NULL,
  p_full_name TEXT DEFAULT NULL,
  p_phone TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_company_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT email INTO v_email FROM auth.users WHERE id = v_uid;

  INSERT INTO public.profiles (id, full_name, email, phone)
  VALUES (v_uid, COALESCE(NULLIF(TRIM(p_full_name), ''), split_part(v_email, '@', 1)), v_email, p_phone)
  ON CONFLICT (id) DO NOTHING;

  SELECT company_id INTO v_company_id
  FROM public.company_members
  WHERE user_id = v_uid AND is_active = TRUE
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_company_id IS NULL THEN
    INSERT INTO public.companies (name, phone, email, created_by)
    VALUES (COALESCE(NULLIF(TRIM(p_company_name), ''), 'BuildTrack Enterprise'), p_phone, v_email, v_uid)
    RETURNING id INTO v_company_id;

    INSERT INTO public.company_members (company_id, user_id, role, is_active)
    VALUES (v_company_id, v_uid, 'admin', TRUE);

    UPDATE public.profiles SET default_company_id = v_company_id WHERE id = v_uid;
  END IF;

  RETURN v_company_id;
END;
$$;

-- 2. Automatic Project Actual Expenses Synchronization Trigger
CREATE OR REPLACE FUNCTION public.sync_project_actual_expenses()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project_id UUID;
  v_total NUMERIC(14, 2);
  v_budget NUMERIC(14, 2);
  v_company_id UUID;
  v_project_name TEXT;
BEGIN
  v_project_id := COALESCE(NEW.project_id, OLD.project_id);

  SELECT COALESCE(SUM(amount), 0) INTO v_total
  FROM public.expenses
  WHERE project_id = v_project_id;

  UPDATE public.projects
  SET actual_expenses = v_total
  WHERE id = v_project_id
  RETURNING total_budget, company_id, name INTO v_budget, v_company_id, v_project_name;

  IF v_budget IS NOT NULL AND v_total > v_budget THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.notifications
      WHERE project_id = v_project_id
        AND type = 'Budget Exceeded'
        AND is_read = FALSE
    ) THEN
      INSERT INTO public.notifications (company_id, project_id, type, title, message, link_path)
      VALUES (
        v_company_id,
        v_project_id,
        'Budget Exceeded',
        'Budget Exceeded: ' || v_project_name,
        format('Actual expenses (₹%s) have exceeded approved budget (₹%s).', to_char(v_total, 'FM999,999,990.00'), to_char(v_budget, 'FM999,999,990.00')),
        '/projects/' || v_project_id::TEXT
      );
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_expenses_sync_project ON public.expenses;
CREATE TRIGGER trg_expenses_sync_project
  AFTER INSERT OR UPDATE OR DELETE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.sync_project_actual_expenses();

-- 3. Automatic Project Progress Calculation (Weighted Milestones or Weighted Tasks)
CREATE OR REPLACE FUNCTION public.recalc_project_progress(p_project_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_milestone_weight_total NUMERIC;
  v_milestone_weight_done NUMERIC;
  v_task_weight_total NUMERIC;
  v_task_weight_done NUMERIC;
  v_progress NUMERIC(5, 2) := 0;
BEGIN
  SELECT
    COALESCE(SUM(weight), 0),
    COALESCE(SUM(CASE WHEN is_completed THEN weight ELSE 0 END), 0)
  INTO v_milestone_weight_total, v_milestone_weight_done
  FROM public.project_milestones
  WHERE project_id = p_project_id;

  IF v_milestone_weight_total > 0 THEN
    v_progress := ROUND((v_milestone_weight_done / v_milestone_weight_total) * 100.0, 2);
  ELSE
    SELECT
      COALESCE(SUM(weight * estimated_duration), 0),
      COALESCE(SUM(CASE WHEN status = 'Completed' THEN weight * estimated_duration ELSE 0 END), 0)
    INTO v_task_weight_total, v_task_weight_done
    FROM public.tasks
    WHERE project_id = p_project_id;

    IF v_task_weight_total > 0 THEN
      v_progress := ROUND((v_task_weight_done / v_task_weight_total) * 100.0, 2);
    END IF;
  END IF;

  UPDATE public.projects
  SET progress_percentage = LEAST(100, GREATEST(0, v_progress))
  WHERE id = p_project_id;

  RETURN v_progress;
END;
$$;

CREATE OR REPLACE FUNCTION public.trg_sync_project_progress()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.recalc_project_progress(COALESCE(NEW.project_id, OLD.project_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_tasks_sync_progress ON public.tasks;
CREATE TRIGGER trg_tasks_sync_progress
  AFTER INSERT OR UPDATE OF status, weight, estimated_duration OR DELETE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_project_progress();

DROP TRIGGER IF EXISTS trg_milestones_sync_progress ON public.project_milestones;
CREATE TRIGGER trg_milestones_sync_progress
  AFTER INSERT OR UPDATE OF is_completed, weight OR DELETE ON public.project_milestones
  FOR EACH ROW EXECUTE FUNCTION public.trg_sync_project_progress();

-- 4. Transactional Goods Receipt RPC (Atomic: PO Items + Inventory + Stock Tx + Expense + Supplier + Audit + Notification)
CREATE OR REPLACE FUNCTION public.receive_purchase_order_goods(
  p_po_id UUID,
  p_items JSONB,
  p_idempotency_key TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_po RECORD;
  v_existing_receipt_id UUID;
  v_receipt_id UUID;
  v_receipt_number TEXT;
  v_expense_code TEXT;
  v_item JSONB;
  v_po_item RECORD;
  v_mat RECORD;
  v_recv_qty NUMERIC(12, 2);
  v_item_value NUMERIC(14, 2);
  v_total_received_value NUMERIC(14, 2) := 0;
  v_new_mat_qty NUMERIC(12, 2);
  v_all_received BOOLEAN;
  v_any_received BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;

  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_po_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order not found';
  END IF;

  IF NOT public.has_company_role(v_po.company_id, ARRAY['admin', 'project_manager', 'site_engineer']) THEN
    RAISE EXCEPTION 'Insufficient permissions to receive goods';
  END IF;

  -- Idempotency check: prevent duplicate processing
  SELECT id INTO v_existing_receipt_id
  FROM public.goods_receipts
  WHERE company_id = v_po.company_id AND idempotency_key = p_idempotency_key;

  IF v_existing_receipt_id IS NOT NULL THEN
    RETURN v_existing_receipt_id;
  END IF;

  IF v_po.status NOT IN ('Approved', 'Ordered', 'Partially Received') THEN
    RAISE EXCEPTION 'Purchase order in status "%" cannot receive goods', v_po.status;
  END IF;

  v_receipt_number := 'GRN-' || to_char(NOW(), 'YYYYMMDD') || '-' || substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 5);

  INSERT INTO public.goods_receipts (
    company_id, receipt_number, purchase_order_id, project_id, supplier_id,
    idempotency_key, received_date, total_received_value, status, notes, received_by
  )
  VALUES (
    v_po.company_id, v_receipt_number, v_po.id, v_po.project_id, v_po.supplier_id,
    p_idempotency_key, CURRENT_DATE, 0, 'Processed', p_notes, v_uid
  )
  RETURNING id INTO v_receipt_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_recv_qty := COALESCE((v_item->>'receive_qty')::NUMERIC, 0);
    IF v_recv_qty <= 0 THEN
      CONTINUE;
    END IF;

    SELECT * INTO v_po_item
    FROM public.purchase_order_items
    WHERE id = (v_item->>'po_item_id')::UUID
      AND purchase_order_id = v_po.id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'PO item not found in this purchase order';
    END IF;

    IF (v_po_item.received_quantity + v_recv_qty) > v_po_item.quantity THEN
      RAISE EXCEPTION 'Received quantity exceeds ordered quantity for item %', v_po_item.id;
    END IF;

    -- Prorate line value including item tax/discount
    v_item_value := ROUND((v_po_item.line_total / v_po_item.quantity) * v_recv_qty, 2);
    v_total_received_value := v_total_received_value + v_item_value;

    UPDATE public.purchase_order_items
    SET received_quantity = received_quantity + v_recv_qty
    WHERE id = v_po_item.id;

    SELECT * INTO v_mat
    FROM public.materials
    WHERE id = v_po_item.material_id
    FOR UPDATE;

    v_new_mat_qty := v_mat.quantity + v_recv_qty;

    UPDATE public.materials
    SET quantity = v_new_mat_qty,
        unit_price = v_po_item.unit_price
    WHERE id = v_mat.id;

    INSERT INTO public.material_transactions (
      company_id, material_id, project_id, transaction_type,
      quantity_delta, quantity_after, unit_cost, total_cost,
      reference_id, reference_type, notes, performed_by
    )
    VALUES (
      v_po.company_id, v_mat.id, v_po.project_id, 'Purchase Receipt',
      v_recv_qty, v_new_mat_qty, v_po_item.unit_price, v_item_value,
      v_receipt_id, 'goods_receipt',
      format('Received via %s (PO: %s)', v_receipt_number, v_po.po_number),
      v_uid
    );
  END LOOP;

  IF v_total_received_value <= 0 THEN
    RAISE EXCEPTION 'At least one item must have a positive receive quantity';
  END IF;

  UPDATE public.goods_receipts
  SET total_received_value = v_total_received_value
  WHERE id = v_receipt_id;

  -- Recognize Material Purchase Expense ONCE at Goods Receipt
  v_expense_code := 'EXP-' || to_char(NOW(), 'YYMMDD') || '-' || substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 5);
  INSERT INTO public.expenses (
    company_id, expense_code, project_id, category, description,
    amount, payment_method, expense_date, supplier_id,
    purchase_order_id, goods_receipt_id, created_by
  )
  VALUES (
    v_po.company_id, v_expense_code, v_po.project_id, 'Materials',
    format('Goods Receipt %s for PO %s', v_receipt_number, v_po.po_number),
    v_total_received_value, 'Bank Transfer', CURRENT_DATE, v_po.supplier_id,
    v_po.id, v_receipt_id, v_uid
  );

  -- Update supplier totals and payable balance
  UPDATE public.suppliers
  SET total_purchased = total_purchased + v_total_received_value,
      outstanding_balance = outstanding_balance + v_total_received_value
  WHERE id = v_po.supplier_id;

  -- Update PO status
  SELECT
    BOOL_AND(received_quantity >= quantity),
    BOOL_OR(received_quantity > 0)
  INTO v_all_received, v_any_received
  FROM public.purchase_order_items
  WHERE purchase_order_id = v_po.id;

  UPDATE public.purchase_orders
  SET status = CASE
    WHEN v_all_received THEN 'Received'
    WHEN v_any_received THEN 'Partially Received'
    ELSE status
  END
  WHERE id = v_po.id;

  -- Notification & Immutable Audit Log
  INSERT INTO public.notifications (company_id, project_id, type, title, message, link_path)
  VALUES (
    v_po.company_id, v_po.project_id, 'Goods Received',
    'Goods Received: ' || v_po.po_number,
    format('GRN %s processed for ₹%s. Inventory & project budget updated.', v_receipt_number, to_char(v_total_received_value, 'FM999,999,990.00')),
    '/procurement'
  );

  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label, new_values
  )
  VALUES (
    v_po.company_id, v_uid, v_actor_name, 'Goods Received', 'Procurement',
    v_receipt_id::TEXT, v_receipt_number,
    jsonb_build_object('po_number', v_po.po_number, 'received_value', v_total_received_value)
  );

  RETURN v_receipt_id;
END;
$$;

-- 5. Reverse / Cancel Purchase Order RPC (Preserves history via reversal records)
CREATE OR REPLACE FUNCTION public.reverse_purchase_order(
  p_po_id UUID,
  p_reason TEXT DEFAULT 'Purchase cancelled / goods returned'
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_po RECORD;
  v_po_item RECORD;
  v_mat RECORD;
  v_exp RECORD;
  v_receipt RECORD;
  v_new_qty NUMERIC(12, 2);
  v_rev_total NUMERIC(14, 2) := 0;
  v_expense_code TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;

  SELECT * INTO v_po FROM public.purchase_orders WHERE id = p_po_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order not found';
  END IF;

  IF NOT public.has_company_role(v_po.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Only administrators or project managers can reverse purchase orders';
  END IF;

  IF v_po.status = 'Cancelled' THEN
    RETURN TRUE;
  END IF;

  -- Reverse received inventory quantities
  FOR v_po_item IN
    SELECT * FROM public.purchase_order_items WHERE purchase_order_id = v_po.id AND received_quantity > 0
  LOOP
    SELECT * INTO v_mat FROM public.materials WHERE id = v_po_item.material_id FOR UPDATE;
    v_new_qty := GREATEST(0, v_mat.quantity - v_po_item.received_quantity);

    UPDATE public.materials SET quantity = v_new_qty WHERE id = v_mat.id;

    INSERT INTO public.material_transactions (
      company_id, material_id, project_id, transaction_type,
      quantity_delta, quantity_after, unit_cost, total_cost,
      reference_id, reference_type, notes, performed_by
    )
    VALUES (
      v_po.company_id, v_mat.id, v_po.project_id, 'Return',
      -v_po_item.received_quantity, v_new_qty, v_po_item.unit_price,
      ROUND((v_po_item.line_total / v_po_item.quantity) * v_po_item.received_quantity, 2),
      v_po.id, 'purchase_reversal',
      format('Reversed PO %s: %s', v_po.po_number, p_reason),
      v_uid
    );
  END LOOP;

  -- Insert negative reversal expense entries (never delete original financial records)
  FOR v_exp IN
    SELECT * FROM public.expenses
    WHERE purchase_order_id = v_po.id AND is_reversal = FALSE
      AND NOT EXISTS (SELECT 1 FROM public.expenses r WHERE r.reversed_expense_id = expenses.id)
  LOOP
    v_expense_code := 'REV-' || substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 8);
    INSERT INTO public.expenses (
      company_id, expense_code, project_id, category, description,
      amount, payment_method, expense_date, supplier_id,
      purchase_order_id, goods_receipt_id, is_reversal, reversed_expense_id, created_by
    )
    VALUES (
      v_exp.company_id, v_expense_code, v_exp.project_id, v_exp.category,
      'Reversal of ' || v_exp.expense_code || ': ' || p_reason,
      -v_exp.amount, v_exp.payment_method, CURRENT_DATE, v_exp.supplier_id,
      v_exp.purchase_order_id, v_exp.goods_receipt_id, TRUE, v_exp.id, v_uid
    );
    v_rev_total := v_rev_total + v_exp.amount;
  END LOOP;

  UPDATE public.goods_receipts
  SET status = 'Reversed'
  WHERE purchase_order_id = v_po.id AND status = 'Processed';

  IF v_rev_total > 0 THEN
    UPDATE public.suppliers
    SET total_purchased = GREATEST(0, total_purchased - v_rev_total),
        outstanding_balance = outstanding_balance - v_rev_total
    WHERE id = v_po.supplier_id;
  END IF;

  UPDATE public.purchase_orders
  SET status = 'Cancelled'
  WHERE id = v_po.id;

  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label, previous_values, new_values
  )
  VALUES (
    v_po.company_id, v_uid, v_actor_name, 'Purchase Reversed', 'Procurement',
    v_po.id::TEXT, v_po.po_number,
    jsonb_build_object('status', v_po.status),
    jsonb_build_object('status', 'Cancelled', 'reversed_amount', v_rev_total, 'reason', p_reason)
  );

  RETURN TRUE;
END;
$$;

-- 6. Material Consumption / Transfer / Adjustment RPC (No duplicate purchase expense!)
CREATE OR REPLACE FUNCTION public.consume_or_transfer_material(
  p_material_id UUID,
  p_project_id UUID,
  p_quantity NUMERIC,
  p_type TEXT,
  p_target_material_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_override_negative BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_mat RECORD;
  v_target_mat RECORD;
  v_new_qty NUMERIC(12, 2);
  v_target_new_qty NUMERIC(12, 2);
  v_tx_id UUID;
  v_delta NUMERIC(12, 2);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;

  SELECT * INTO v_mat FROM public.materials WHERE id = p_material_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Material not found';
  END IF;

  IF NOT public.has_company_role(v_mat.company_id, ARRAY['admin', 'project_manager', 'site_engineer']) THEN
    RAISE EXCEPTION 'Insufficient permissions for inventory transactions';
  END IF;

  IF p_type IN ('Consumption', 'Transfer Out', 'Return') THEN
    v_delta := -p_quantity;
  ELSIF p_type IN ('Adjustment', 'Transfer In') THEN
    v_delta := p_quantity;
  ELSE
    RAISE EXCEPTION 'Unsupported transaction type: %', p_type;
  END IF;

  v_new_qty := v_mat.quantity + v_delta;

  IF v_new_qty < 0 THEN
    IF NOT (p_override_negative AND public.has_company_role(v_mat.company_id, ARRAY['admin', 'project_manager'])) THEN
      RAISE EXCEPTION 'Insufficient stock for % (Available: % %, Requested: % %)', v_mat.name, v_mat.quantity, v_mat.unit, p_quantity, v_mat.unit;
    END IF;
  END IF;

  UPDATE public.materials SET quantity = v_new_qty WHERE id = v_mat.id;

  INSERT INTO public.material_transactions (
    company_id, material_id, project_id, transaction_type,
    quantity_delta, quantity_after, unit_cost, total_cost,
    notes, override_negative, performed_by
  )
  VALUES (
    v_mat.company_id, v_mat.id, COALESCE(p_project_id, v_mat.project_id), p_type,
    v_delta, v_new_qty, v_mat.unit_price, ROUND(ABS(v_delta) * v_mat.unit_price, 2),
    p_notes, p_override_negative, v_uid
  )
  RETURNING id INTO v_tx_id;

  -- Handle destination stock for transfers
  IF p_type = 'Transfer Out' AND p_target_material_id IS NOT NULL THEN
    SELECT * INTO v_target_mat FROM public.materials WHERE id = p_target_material_id FOR UPDATE;
    IF FOUND AND v_target_mat.company_id = v_mat.company_id THEN
      v_target_new_qty := v_target_mat.quantity + p_quantity;
      UPDATE public.materials SET quantity = v_target_new_qty WHERE id = v_target_mat.id;

      INSERT INTO public.material_transactions (
        company_id, material_id, project_id, transaction_type,
        quantity_delta, quantity_after, unit_cost, total_cost,
        reference_id, reference_type, notes, performed_by
      )
      VALUES (
        v_target_mat.company_id, v_target_mat.id, v_target_mat.project_id, 'Transfer In',
        p_quantity, v_target_new_qty, v_mat.unit_price, ROUND(p_quantity * v_mat.unit_price, 2),
        v_tx_id, 'stock_transfer', COALESCE(p_notes, 'Transferred from ' || v_mat.name), v_uid
      );
    END IF;
  END IF;

  -- Trigger Low Stock Alert if below minimum threshold
  IF v_new_qty <= v_mat.minimum_stock THEN
    INSERT INTO public.notifications (company_id, project_id, type, title, message, link_path)
    VALUES (
      v_mat.company_id, COALESCE(p_project_id, v_mat.project_id), 'Low Stock',
      'Low Stock Alert: ' || v_mat.name,
      format('%s stock is %s %s (Minimum: %s %s).', v_mat.name, v_new_qty, v_mat.unit, v_mat.minimum_stock, v_mat.unit),
      '/materials/' || v_mat.id::TEXT
    );
  END IF;

  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label, previous_values, new_values
  )
  VALUES (
    v_mat.company_id, v_uid, v_actor_name, p_type, 'Materials',
    v_mat.id::TEXT, v_mat.name,
    jsonb_build_object('quantity', v_mat.quantity),
    jsonb_build_object('quantity', v_new_qty, 'delta', v_delta, 'notes', p_notes)
  );

  RETURN v_tx_id;
END;
$$;

-- 7. Record Supplier Payment RPC (Never creates a duplicate purchase expense!)
CREATE OR REPLACE FUNCTION public.record_supplier_payment(
  p_supplier_id UUID,
  p_po_id UUID DEFAULT NULL,
  p_project_id UUID DEFAULT NULL,
  p_amount NUMERIC DEFAULT 0,
  p_payment_date DATE DEFAULT CURRENT_DATE,
  p_payment_method TEXT DEFAULT 'Bank Transfer',
  p_reference_number TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_sup RECORD;
  v_po RECORD;
  v_payment_id UUID;
  v_key TEXT;
  v_new_paid NUMERIC(14, 2);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_sup FROM public.suppliers WHERE id = p_supplier_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier not found';
  END IF;

  IF NOT public.has_company_role(v_sup.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permissions to record supplier payments';
  END IF;

  v_key := COALESCE(NULLIF(p_idempotency_key, ''), gen_random_uuid()::TEXT);

  SELECT id INTO v_payment_id
  FROM public.supplier_payments
  WHERE company_id = v_sup.company_id AND idempotency_key = v_key;

  IF v_payment_id IS NOT NULL THEN
    RETURN v_payment_id;
  END IF;

  INSERT INTO public.supplier_payments (
    company_id, supplier_id, purchase_order_id, project_id,
    amount, payment_date, payment_method, reference_number, notes, idempotency_key, recorded_by
  )
  VALUES (
    v_sup.company_id, v_sup.id, p_po_id, p_project_id,
    p_amount, p_payment_date, p_payment_method, p_reference_number, p_notes, v_key, v_uid
  )
  RETURNING id INTO v_payment_id;

  UPDATE public.suppliers
  SET total_paid = total_paid + p_amount,
      outstanding_balance = GREATEST(0, outstanding_balance - p_amount)
  WHERE id = v_sup.id;

  IF p_po_id IS NOT NULL THEN
    SELECT * INTO v_po FROM public.purchase_orders WHERE id = p_po_id FOR UPDATE;
    IF FOUND THEN
      v_new_paid := v_po.paid_amount + p_amount;
      UPDATE public.purchase_orders
      SET paid_amount = v_new_paid,
          payment_status = CASE
            WHEN v_new_paid >= total_amount THEN 'Paid'
            WHEN v_new_paid > 0 THEN 'Partially Paid'
            ELSE 'Unpaid'
          END
      WHERE id = v_po.id;
    END IF;
  END IF;

  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label, new_values
  )
  VALUES (
    v_sup.company_id, v_uid, v_actor_name, 'Supplier Payment Recorded', 'Suppliers',
    v_payment_id::TEXT, v_sup.company_name,
    jsonb_build_object('amount', p_amount, 'method', p_payment_method, 'reference', p_reference_number)
  );

  RETURN v_payment_id;
END;
$$;

-- 8. Assign Worker to Project RPC
CREATE OR REPLACE FUNCTION public.assign_worker_to_project(
  p_worker_id UUID,
  p_project_id UUID,
  p_role TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_worker RECORD;
  v_project RECORD;
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_worker FROM public.workers WHERE id = p_worker_id FOR UPDATE;
  SELECT * INTO v_project FROM public.projects WHERE id = p_project_id;

  IF v_worker IS NULL OR v_project IS NULL THEN
    RAISE EXCEPTION 'Worker or Project not found';
  END IF;

  IF NOT public.has_company_role(v_worker.company_id, ARRAY['admin', 'project_manager', 'supervisor']) THEN
    RAISE EXCEPTION 'Insufficient permissions to assign workers';
  END IF;

  v_role := COALESCE(NULLIF(p_role, ''), v_worker.job_role);

  UPDATE public.worker_assignments
  SET is_current = FALSE, end_date = CURRENT_DATE
  WHERE worker_id = v_worker.id AND is_current = TRUE;

  INSERT INTO public.worker_assignments (company_id, worker_id, project_id, assigned_role, start_date, is_current, assigned_by)
  VALUES (v_worker.company_id, v_worker.id, v_project.id, v_role, CURRENT_DATE, TRUE, v_uid);

  UPDATE public.workers
  SET assigned_project_id = v_project.id,
      job_role = v_role
  WHERE id = v_worker.id;

  INSERT INTO public.notifications (company_id, project_id, type, title, message, link_path)
  VALUES (
    v_worker.company_id, v_project.id, 'Project Assignment',
    'Worker Assigned: ' || v_worker.full_name,
    format('%s (%s) has been assigned to %s.', v_worker.full_name, v_role, v_project.name),
    '/projects/' || v_project.id::TEXT
  );

  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label, previous_values, new_values
  )
  VALUES (
    v_worker.company_id, v_uid, v_actor_name, 'Worker Assigned', 'Workers',
    v_worker.id::TEXT, v_worker.full_name,
    jsonb_build_object('assigned_project_id', v_worker.assigned_project_id),
    jsonb_build_object('assigned_project_id', v_project.id, 'project_name', v_project.name, 'role', v_role)
  );

  RETURN TRUE;
END;
$$;

-- 9. Process Attendance Payroll RPC (Creates one Labour Expense & links attendance rows so wages never double-count)
CREATE OR REPLACE FUNCTION public.process_attendance_payroll(
  p_project_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_project RECORD;
  v_total_wage NUMERIC(14, 2) := 0;
  v_count INTEGER := 0;
  v_expense_id UUID;
  v_expense_code TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_project FROM public.projects WHERE id = p_project_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project not found';
  END IF;

  IF NOT public.has_company_role(v_project.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permissions to process payroll';
  END IF;

  SELECT COALESCE(SUM(wage_amount), 0), COUNT(*)
  INTO v_total_wage, v_count
  FROM public.attendance
  WHERE project_id = p_project_id
    AND attendance_date BETWEEN p_start_date AND p_end_date
    AND status IN ('Present', 'Half Day')
    AND payroll_expense_id IS NULL
    AND wage_amount > 0;

  IF v_count = 0 OR v_total_wage <= 0 THEN
    RAISE EXCEPTION 'No unbilled attendance wage records found in this date range';
  END IF;

  v_expense_code := 'LAB-' || to_char(NOW(), 'YYMMDD') || '-' || substr(replace(gen_random_uuid()::TEXT, '-', ''), 1, 5);

  INSERT INTO public.expenses (
    company_id, expense_code, project_id, category, description,
    amount, payment_method, expense_date, created_by
  )
  VALUES (
    v_project.company_id, v_expense_code, p_project_id, 'Labour',
    format('Worker Payroll (%s to %s) - %s attendance entries', p_start_date, p_end_date, v_count),
    v_total_wage, 'Bank Transfer', CURRENT_DATE, v_uid
  )
  RETURNING id INTO v_expense_id;

  UPDATE public.attendance
  SET payroll_expense_id = v_expense_id
  WHERE project_id = p_project_id
    AND attendance_date BETWEEN p_start_date AND p_end_date
    AND status IN ('Present', 'Half Day')
    AND payroll_expense_id IS NULL
    AND wage_amount > 0;

  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label, new_values
  )
  VALUES (
    v_project.company_id, v_uid, v_actor_name, 'Payroll Processed', 'Attendance',
    v_expense_id::TEXT, v_expense_code,
    jsonb_build_object('project', v_project.name, 'entries', v_count, 'total_wage', v_total_wage)
  );

  RETURN v_expense_id;
END;
$$;

-- 10. Revise Project Budget RPC (Auditable)
CREATE OR REPLACE FUNCTION public.revise_project_budget(
  p_project_id UUID,
  p_new_budget NUMERIC,
  p_reason TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_project RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_project FROM public.projects WHERE id = p_project_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project not found';
  END IF;

  IF NOT public.has_company_role(v_project.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permissions to revise budget';
  END IF;

  INSERT INTO public.project_budgets (company_id, project_id, previous_budget, approved_budget, revision_reason, revised_by)
  VALUES (v_project.company_id, v_project.id, v_project.total_budget, p_new_budget, p_reason, v_uid);

  UPDATE public.projects SET total_budget = p_new_budget WHERE id = v_project.id;

  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label, previous_values, new_values
  )
  VALUES (
    v_project.company_id, v_uid, v_actor_name, 'Budget Revised', 'Budgets',
    v_project.id::TEXT, v_project.name,
    jsonb_build_object('total_budget', v_project.total_budget),
    jsonb_build_object('total_budget', p_new_budget, 'reason', p_reason)
  );

  RETURN TRUE;
END;
$$;

-- 11. Idempotent Indian Construction Demonstration Data Seeder
CREATE OR REPLACE FUNCTION public.seed_indian_demo_data(p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_p1 UUID; v_p2 UUID; v_p3 UUID;
  v_s1 UUID; v_s2 UUID; v_s3 UUID; v_s4 UUID; v_s5 UUID;
  v_m1 UUID; v_m2 UUID; v_m3 UUID; v_m4 UUID; v_m5 UUID;
  v_m6 UUID; v_m7 UUID; v_m8 UUID; v_m9 UUID; v_m10 UUID;
  v_w1 UUID; v_w2 UUID; v_w3 UUID; v_w4 UUID; v_w5 UUID;
  v_w6 UUID; v_w7 UUID; v_w8 UUID; v_w9 UUID; v_w10 UUID;
  v_w11 UUID; v_w12 UUID; v_w13 UUID; v_w14 UUID; v_w15 UUID;
  v_po1 UUID; v_po2 UUID; v_po3 UUID;
  v_grn1 UUID; v_grn2 UUID;
BEGIN
  IF v_uid IS NULL OR NOT public.is_company_member(p_company_id) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  -- Prevent duplicate seeding
  IF EXISTS (SELECT 1 FROM public.projects WHERE company_id = p_company_id) THEN
    RETURN FALSE;
  END IF;

  -- 3 Projects
  INSERT INTO public.projects (company_id, project_code, name, description, client_name, site_location, project_manager_id, start_date, expected_completion_date, total_budget, status, is_demo, created_by)
  VALUES (p_company_id, 'PRJ-2026-001', 'Residential Apartment Construction', 'G+12 luxury residential apartment tower with basement parking and clubhouse.', 'Surya Homes Pvt Ltd', 'Whitefield, Bengaluru', v_uid, CURRENT_DATE - 90, CURRENT_DATE + 180, 12500000, 'In Progress', TRUE, v_uid)
  RETURNING id INTO v_p1;

  INSERT INTO public.projects (company_id, project_code, name, description, client_name, site_location, project_manager_id, start_date, expected_completion_date, total_budget, status, is_demo, created_by)
  VALUES (p_company_id, 'PRJ-2026-002', 'Commercial Shopping Complex', '4-storey retail shopping complex with central atrium and multi-level parking.', 'Metro Retail Ventures', 'Banjara Hills, Hyderabad', v_uid, CURRENT_DATE - 120, CURRENT_DATE + 90, 24000000, 'Delayed', TRUE, v_uid)
  RETURNING id INTO v_p2;

  INSERT INTO public.projects (company_id, project_code, name, description, client_name, site_location, project_manager_id, start_date, expected_completion_date, total_budget, status, is_demo, created_by)
  VALUES (p_company_id, 'PRJ-2026-003', 'Office Building Construction', 'LEED-certified corporate IT park annex with modular glass facade.', 'TechNova Infrastructure', 'Hinjewadi Phase 2, Pune', v_uid, CURRENT_DATE - 45, CURRENT_DATE + 240, 18500000, 'In Progress', TRUE, v_uid)
  RETURNING id INTO v_p3;

  -- Initial project budgets
  INSERT INTO public.project_budgets (company_id, project_id, previous_budget, approved_budget, revision_reason, revised_by) VALUES
  (p_company_id, v_p1, 0, 12500000, 'Initial Approved Contract Budget', v_uid),
  (p_company_id, v_p2, 0, 24000000, 'Initial Approved Contract Budget', v_uid),
  (p_company_id, v_p3, 0, 18500000, 'Initial Approved Contract Budget', v_uid);

  -- 5 Suppliers
  INSERT INTO public.suppliers (company_id, name, company_name, contact_person, phone, email, address, materials_supplied, payment_terms, is_demo)
  VALUES (p_company_id, 'UltraTech Distributors', 'Sri Sai Cement & Building Agencies', 'Ramesh Nair', '+91 98450 11223', 'orders@srisaicement.in', 'Peenya Industrial Area, Bengaluru', ARRAY['Cement','Concrete'], 'Net 30', TRUE) RETURNING id INTO v_s1;
  INSERT INTO public.suppliers (company_id, name, company_name, contact_person, phone, email, address, materials_supplied, payment_terms, is_demo)
  VALUES (p_company_id, 'JSW Steel Depot', 'Deccan TMT Steel & Metals', 'Vikram Reddy', '+91 98490 22334', 'sales@deccantmt.in', 'Jeedimetla, Hyderabad', ARRAY['Steel'], 'Net 15', TRUE) RETURNING id INTO v_s2;
  INSERT INTO public.suppliers (company_id, name, company_name, contact_person, phone, email, address, materials_supplied, payment_terms, is_demo)
  VALUES (p_company_id, 'Kaveri Aggregates', 'Kaveri Sand, Bricks & Quarry Co.', 'Suresh Gowda', '+91 99001 33445', 'dispatch@kaveriquarry.in', 'Kanakapura Road, Bengaluru', ARRAY['Sand','Bricks','Gravel'], 'Cash on Delivery', TRUE) RETURNING id INTO v_s3;
  INSERT INTO public.suppliers (company_id, name, company_name, contact_person, phone, email, address, materials_supplied, payment_terms, is_demo)
  VALUES (p_company_id, 'Asian Paints & Tiles Hub', 'Apex Finishes & Ceramics', 'Meenakshi Iyer', '+91 97650 44556', 'billing@apexfinishes.in', 'Wakad, Pune', ARRAY['Tiles','Paint'], 'Net 30', TRUE) RETURNING id INTO v_s4;
  INSERT INTO public.suppliers (company_id, name, company_name, contact_person, phone, email, address, materials_supplied, payment_terms, is_demo)
  VALUES (p_company_id, 'Finolex & Havells Supply', 'VoltFlow MEP Distributors', 'Arjun Deshmukh', '+91 98220 55667', 'mep@voltflow.in', 'Pimpri-Chinchwad, Pune', ARRAY['Pipes','Electrical Materials'], 'Net 45', TRUE) RETURNING id INTO v_s5;

  -- 10 Materials
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-001', 'OPC 53 Grade Cement', 'Cement', 420, 'Bags', 400, 150, v_s1, v_p1, TRUE) RETURNING id INTO v_m1;
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-002', 'Fe-550D TMT Steel Bars (12mm)', 'Steel', 18, 'MT', 64000, 8, v_s2, v_p2, TRUE) RETURNING id INTO v_m2;
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-003', 'Washed River M-Sand', 'Sand', 85, 'Brass', 4800, 30, v_s3, v_p1, TRUE) RETURNING id INTO v_m3;
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-004', 'AAC Concrete Blocks (600x200x150)', 'Bricks', 2800, 'Nos', 62, 1000, v_s3, v_p3, TRUE) RETURNING id INTO v_m4;
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-005', '20mm Crushed Blue Metal Gravel', 'Gravel', 22, 'Brass', 3900, 25, v_s3, v_p2, TRUE) RETURNING id INTO v_m5; -- Low stock!
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-006', 'M30 Ready-Mix Concrete', 'Concrete', 45, 'Cum', 5400, 15, v_s1, v_p1, TRUE) RETURNING id INTO v_m6;
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-007', 'Vitrified Floor Tiles (800x800)', 'Tiles', 950, 'Sq.Ft', 88, 300, v_s4, v_p2, TRUE) RETURNING id INTO v_m7;
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-008', 'Exterior WeatherShield Emulsion', 'Paint', 18, 'Buckets (20L)', 4200, 20, v_s4, v_p3, TRUE) RETURNING id INTO v_m8; -- Low stock!
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-009', 'CPVC Plumbing Pipes (1 inch)', 'Pipes', 340, 'Lengths', 320, 100, v_s5, v_p1, TRUE) RETURNING id INTO v_m9;
  INSERT INTO public.materials (company_id, material_code, name, category, quantity, unit, unit_price, minimum_stock, supplier_id, project_id, is_demo)
  VALUES (p_company_id, 'MAT-010', 'FRLS Copper Wiring Coils (2.5 sqmm)', 'Electrical Materials', 65, 'Coils', 2150, 25, v_s5, v_p3, TRUE) RETURNING id INTO v_m10;

  -- 15 Workers
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-001', 'Rajesh Kumar Sharma', '+91 98111 10001', 'rajesh.sharma@buildtrack.demo', 'Indiranagar, Bengaluru', 'Project Manager', 2800, v_p1, CURRENT_DATE - 180, 'Active', TRUE) RETURNING id INTO v_w1;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-002', 'Ananya Verma', '+91 98111 10002', 'ananya.verma@buildtrack.demo', 'Jubilee Hills, Hyderabad', 'Site Engineer', 2100, v_p2, CURRENT_DATE - 150, 'Active', TRUE) RETURNING id INTO v_w2;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-003', 'Karthik Subramanian', '+91 98111 10003', 'karthik.s@buildtrack.demo', 'Baner, Pune', 'Site Engineer', 2000, v_p3, CURRENT_DATE - 120, 'Active', TRUE) RETURNING id INTO v_w3;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-004', 'Mahesh Yadav', '+91 98111 10004', 'mahesh.y@buildtrack.demo', 'KR Puram, Bengaluru', 'Supervisor', 1450, v_p1, CURRENT_DATE - 200, 'Active', TRUE) RETURNING id INTO v_w4;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-005', 'Imran Sheikh', '+91 98111 10005', 'imran.s@buildtrack.demo', 'Kukatpally, Hyderabad', 'Supervisor', 1400, v_p2, CURRENT_DATE - 160, 'Active', TRUE) RETURNING id INTO v_w5;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-006', 'Venkatesh Rao', '+91 98111 10006', NULL, 'Marathahalli, Bengaluru', 'Mason', 950, v_p1, CURRENT_DATE - 90, 'Active', TRUE) RETURNING id INTO v_w6;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-007', 'Raju Mistry', '+91 98111 10007', NULL, 'Madhapur, Hyderabad', 'Mason', 920, v_p2, CURRENT_DATE - 110, 'Active', TRUE) RETURNING id INTO v_w7;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-008', 'Santosh Patil', '+91 98111 10008', NULL, 'Hinjewadi, Pune', 'Electrician', 1100, v_p3, CURRENT_DATE - 80, 'Active', TRUE) RETURNING id INTO v_w8;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-009', 'Dinesh Solanki', '+91 98111 10009', NULL, 'Whitefield, Bengaluru', 'Plumber', 1050, v_p1, CURRENT_DATE - 75, 'Active', TRUE) RETURNING id INTO v_w9;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-010', 'Prakash Vishwakarma', '+91 98111 10010', NULL, 'Ameerpet, Hyderabad', 'Carpenter', 1000, v_p2, CURRENT_DATE - 100, 'Active', TRUE) RETURNING id INTO v_w10;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-011', 'Nitin Kamble', '+91 98111 10011', NULL, 'Chinchwad, Pune', 'Painter', 880, v_p3, CURRENT_DATE - 60, 'Active', TRUE) RETURNING id INTO v_w11;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-012', 'Ramesh Paswan', '+91 98111 10012', NULL, 'Hoodi, Bengaluru', 'General Labour', 650, v_p1, CURRENT_DATE - 85, 'Active', TRUE) RETURNING id INTO v_w12;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-013', 'Babu Lal Meena', '+91 98111 10013', NULL, 'Banjara Hills, Hyderabad', 'General Labour', 650, v_p2, CURRENT_DATE - 95, 'Active', TRUE) RETURNING id INTO v_w13;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-014', 'Ganesh Bhosale', '+91 98111 10014', NULL, 'Wakad, Pune', 'General Labour', 680, v_p3, CURRENT_DATE - 40, 'On Leave', TRUE) RETURNING id INTO v_w14;
  INSERT INTO public.workers (company_id, worker_code, full_name, phone, email, address, job_role, daily_wage, assigned_project_id, joining_date, employment_status, is_demo)
  VALUES (p_company_id, 'WRK-015', 'Deepak Chauhan', '+91 98111 10015', NULL, 'Varthur, Bengaluru', 'Electrician', 1150, v_p1, CURRENT_DATE - 70, 'Active', TRUE) RETURNING id INTO v_w15;

  -- Worker assignments
  INSERT INTO public.worker_assignments (company_id, worker_id, project_id, assigned_role, start_date, is_current, assigned_by)
  SELECT p_company_id, id, assigned_project_id, job_role, joining_date, TRUE, v_uid
  FROM public.workers WHERE company_id = p_company_id AND assigned_project_id IS NOT NULL;

  -- Sample Attendance Records (Today & Yesterday)
  INSERT INTO public.attendance (company_id, worker_id, project_id, attendance_date, status, hours_worked, wage_amount, marked_by)
  SELECT p_company_id, id, assigned_project_id, CURRENT_DATE,
    CASE WHEN worker_code IN ('WRK-014') THEN 'Absent' WHEN worker_code IN ('WRK-012') THEN 'Half Day' ELSE 'Present' END,
    CASE WHEN worker_code IN ('WRK-014') THEN 0 WHEN worker_code IN ('WRK-012') THEN 4 ELSE 8 END,
    CASE WHEN worker_code IN ('WRK-014') THEN 0 WHEN worker_code IN ('WRK-012') THEN daily_wage * 0.5 ELSE daily_wage END,
    v_uid
  FROM public.workers WHERE company_id = p_company_id AND assigned_project_id IS NOT NULL;

  INSERT INTO public.attendance (company_id, worker_id, project_id, attendance_date, status, hours_worked, wage_amount, marked_by)
  SELECT p_company_id, id, assigned_project_id, CURRENT_DATE - 1, 'Present', 8, daily_wage, v_uid
  FROM public.workers WHERE company_id = p_company_id AND assigned_project_id IS NOT NULL;

  -- 10 Tasks (triggers will calculate initial project progress!)
  INSERT INTO public.tasks (company_id, task_code, project_id, title, description, assigned_worker_id, start_date, due_date, actual_completion_date, priority, status, estimated_duration, weight, is_demo, created_by) VALUES
  (p_company_id, 'TSK-001', v_p1, 'Foundation Excavation & PCC Pouring', 'Complete footing excavation and M15 PCC bed.', v_w6, CURRENT_DATE - 60, CURRENT_DATE - 40, CURRENT_DATE - 41, 'High', 'Completed', 10, 2, TRUE, v_uid),
  (p_company_id, 'TSK-002', v_p1, 'Basement Retaining Wall Shuttering', 'RCC retaining wall reinforcement and pouring.', v_w4, CURRENT_DATE - 38, CURRENT_DATE - 15, CURRENT_DATE - 14, 'High', 'Completed', 14, 2, TRUE, v_uid),
  (p_company_id, 'TSK-003', v_p1, '4th Floor Slab Concrete Pour', 'M30 RMC pump pour for 4th floor slab.', v_w1, CURRENT_DATE - 5, CURRENT_DATE + 10, NULL, 'Critical', 'In Progress', 8, 2, TRUE, v_uid),
  (p_company_id, 'TSK-004', v_p1, 'CPVC Shaft Riser Installation', 'Vertical plumbing risers for Wings A & B.', v_w9, CURRENT_DATE + 2, CURRENT_DATE + 18, NULL, 'Medium', 'Pending', 12, 1.5, TRUE, v_uid),
  (p_company_id, 'TSK-005', v_p2, 'Atrium Steel Truss Fabrication', 'Structural steel erection for central skylight.', v_w2, CURRENT_DATE - 40, CURRENT_DATE - 5, NULL, 'Critical', 'Overdue', 18, 2.5, TRUE, v_uid),
  (p_company_id, 'TSK-006', v_p2, 'Ground Floor Vitrified Tiling', 'Laser-leveled granite & vitrified flooring.', v_w7, CURRENT_DATE - 12, CURRENT_DATE + 14, NULL, 'High', 'In Progress', 15, 2, TRUE, v_uid),
  (p_company_id, 'TSK-007', v_p2, 'Basement Fire Sprinkler Rough-in', 'Firefighting hydrant main lines.', v_w5, CURRENT_DATE - 35, CURRENT_DATE - 20, CURRENT_DATE - 21, 'High', 'Completed', 10, 1.5, TRUE, v_uid),
  (p_company_id, 'TSK-008', v_p3, 'AAC Block Masonry — Level 2', 'External & partition blockwork with mortar.', v_w3, CURRENT_DATE - 15, CURRENT_DATE + 7, NULL, 'Medium', 'In Progress', 14, 2, TRUE, v_uid),
  (p_company_id, 'TSK-009', v_p3, 'HT Panel & Conduit Concealment', 'Electrical trunking and DB box installation.', v_w8, CURRENT_DATE - 4, CURRENT_DATE + 20, NULL, 'High', 'In Progress', 12, 1.5, TRUE, v_uid),
  (p_company_id, 'TSK-010', v_p3, 'Facade Structural Glazing Survey', 'Curtain wall anchor alignment audit.', v_w11, CURRENT_DATE + 5, CURRENT_DATE + 25, NULL, 'Low', 'Pending', 6, 1, TRUE, v_uid);

  -- Purchase Orders & Goods Receipts (linked to expenses & supplier balances!)
  INSERT INTO public.purchase_orders (company_id, po_number, project_id, supplier_id, order_date, expected_delivery, subtotal, tax_amount, discount_amount, total_amount, status, payment_status, paid_amount, notes, is_demo, created_by, approved_by)
  VALUES (p_company_id, 'PO-2026-101', v_p1, v_s1, CURRENT_DATE - 25, CURRENT_DATE - 20, 160000, 28800, 0, 188800, 'Received', 'Paid', 188800, 'Bulk OPC 53 cement delivery for slab casting.', TRUE, v_uid, v_uid)
  RETURNING id INTO v_po1;

  INSERT INTO public.purchase_order_items (purchase_order_id, material_id, quantity, received_quantity, unit, unit_price, tax_amount, discount_amount, line_total)
  VALUES (v_po1, v_m1, 400, 400, 'Bags', 400, 28800, 0, 188800);

  INSERT INTO public.goods_receipts (company_id, receipt_number, purchase_order_id, project_id, supplier_id, idempotency_key, received_date, total_received_value, status, notes, received_by)
  VALUES (p_company_id, 'GRN-2026-101', v_po1, v_p1, v_s1, 'DEMO-GRN-101', CURRENT_DATE - 20, 188800, 'Processed', 'Verified 400 bags in dry godown.', v_uid)
  RETURNING id INTO v_grn1;

  INSERT INTO public.purchase_orders (company_id, po_number, project_id, supplier_id, order_date, expected_delivery, subtotal, tax_amount, discount_amount, total_amount, status, payment_status, paid_amount, notes, is_demo, created_by, approved_by)
  VALUES (p_company_id, 'PO-2026-102', v_p2, v_s2, CURRENT_DATE - 15, CURRENT_DATE - 10, 960000, 172800, 12800, 1120000, 'Received', 'Partially Paid', 600000, 'Fe-550D TMT reinforcement steel.', TRUE, v_uid, v_uid)
  RETURNING id INTO v_po2;

  INSERT INTO public.purchase_order_items (purchase_order_id, material_id, quantity, received_quantity, unit, unit_price, tax_amount, discount_amount, line_total)
  VALUES (v_po2, v_m2, 15, 15, 'MT', 64000, 172800, 12800, 1120000);

  INSERT INTO public.goods_receipts (company_id, receipt_number, purchase_order_id, project_id, supplier_id, idempotency_key, received_date, total_received_value, status, notes, received_by)
  VALUES (p_company_id, 'GRN-2026-102', v_po2, v_p2, v_s2, 'DEMO-GRN-102', CURRENT_DATE - 10, 1120000, 'Processed', 'Weighbridge verified 15 MT.', v_uid)
  RETURNING id INTO v_grn2;

  INSERT INTO public.purchase_orders (company_id, po_number, project_id, supplier_id, order_date, expected_delivery, subtotal, tax_amount, discount_amount, total_amount, status, payment_status, paid_amount, notes, is_demo, created_by, approved_by)
  VALUES (p_company_id, 'PO-2026-103', v_p3, v_s4, CURRENT_DATE - 2, CURRENT_DATE + 4, 126000, 22680, 0, 148680, 'Ordered', 'Unpaid', 0, 'Exterior emulsion replenishment order.', TRUE, v_uid, v_uid)
  RETURNING id INTO v_po3;

  INSERT INTO public.purchase_order_items (purchase_order_id, material_id, quantity, received_quantity, unit, unit_price, tax_amount, discount_amount, line_total)
  VALUES (v_po3, v_m8, 30, 0, 'Buckets (20L)', 4200, 22680, 0, 148680);

  -- Update supplier financial totals consistently
  UPDATE public.suppliers SET total_purchased = 188800, total_paid = 188800, outstanding_balance = 0 WHERE id = v_s1;
  UPDATE public.suppliers SET total_purchased = 1120000, total_paid = 600000, outstanding_balance = 520000 WHERE id = v_s2;

  INSERT INTO public.supplier_payments (company_id, supplier_id, purchase_order_id, project_id, amount, payment_date, payment_method, reference_number, idempotency_key, recorded_by) VALUES
  (p_company_id, v_s1, v_po1, v_p1, 188800, CURRENT_DATE - 18, 'Bank Transfer', 'UTR-9910021', 'DEMO-PAY-101', v_uid),
  (p_company_id, v_s2, v_po2, v_p2, 600000, CURRENT_DATE - 8, 'Bank Transfer', 'UTR-9910088', 'DEMO-PAY-102', v_uid);

  -- 10 Expenses (including the 2 GRN-linked expenses + 8 operational expenses)
  INSERT INTO public.expenses (company_id, expense_code, project_id, category, description, amount, payment_method, expense_date, supplier_id, purchase_order_id, goods_receipt_id, is_demo, created_by) VALUES
  (p_company_id, 'EXP-001', v_p1, 'Materials', 'Goods Receipt GRN-2026-101 for PO-2026-101 (400 Bags Cement)', 188800, 'Bank Transfer', CURRENT_DATE - 20, v_s1, v_po1, v_grn1, TRUE, v_uid),
  (p_company_id, 'EXP-002', v_p2, 'Materials', 'Goods Receipt GRN-2026-102 for PO-2026-102 (15 MT TMT Steel)', 1120000, 'Bank Transfer', CURRENT_DATE - 10, v_s2, v_po2, v_grn2, TRUE, v_uid),
  (p_company_id, 'EXP-003', v_p1, 'Labour', 'Monthly Site Masonry & Bar Bending Gang Wages', 425000, 'Bank Transfer', CURRENT_DATE - 15, NULL, NULL, NULL, TRUE, v_uid),
  (p_company_id, 'EXP-004', v_p1, 'Equipment', 'Tower Crane & Transit Mixer Monthly Hire', 310000, 'Cheque', CURRENT_DATE - 12, NULL, NULL, NULL, TRUE, v_uid),
  (p_company_id, 'EXP-005', v_p2, 'Contractor Payments', 'MEP & HVAC Subcontractor Stage 1 Billing', 890000, 'Bank Transfer', CURRENT_DATE - 9, NULL, NULL, NULL, TRUE, v_uid),
  (p_company_id, 'EXP-006', v_p2, 'Transportation', 'Heavy Structural Steel Haulage & Trailer Unloading', 74500, 'UPI', CURRENT_DATE - 8, NULL, NULL, NULL, TRUE, v_uid),
  (p_company_id, 'EXP-007', v_p3, 'Materials', 'AAC Blocks & M-Sand Initial Site Stocking', 268000, 'Bank Transfer', CURRENT_DATE - 14, v_s3, NULL, NULL, TRUE, v_uid),
  (p_company_id, 'EXP-008', v_p3, 'Electricity', 'Temporary HT Site Power Connection & DG Diesel', 58400, 'UPI', CURRENT_DATE - 6, NULL, NULL, NULL, TRUE, v_uid),
  (p_company_id, 'EXP-009', v_p1, 'Maintenance', 'Scaffolding Clamps & Shuttering Plywood Repair', 42000, 'Cash', CURRENT_DATE - 4, NULL, NULL, NULL, TRUE, v_uid),
  (p_company_id, 'EXP-010', v_p3, 'Miscellaneous', 'Soil Bearing Capacity Testing & Municipal Approvals', 95000, 'Bank Transfer', CURRENT_DATE - 18, NULL, NULL, NULL, TRUE, v_uid);

  -- Sample Site Reports & Safety Inspections
  INSERT INTO public.site_reports (company_id, project_id, report_date, work_completed, description, progress_percentage, weather, worker_count, uploaded_by) VALUES
  (p_company_id, v_p1, CURRENT_DATE - 1, '3rd Floor Slab Deshuttering & 4th Floor Centering', 'Completed centering props checking and MEP sleeve placement on Wing A.', 44, 'Clear Sunny (29°C)', 6, v_uid),
  (p_company_id, v_p2, CURRENT_DATE - 2, 'Ground Floor Lobby Tile Laying & Atrium Scaffolding', 'Laid 1,200 sq.ft vitrified flooring; awaiting truss crane slot.', 38, 'Partly Cloudy (32°C)', 5, v_uid);

  INSERT INTO public.safety_inspections (company_id, project_id, inspection_date, inspection_officer, observation, severity, corrective_action, status, created_by) VALUES
  (p_company_id, v_p2, CURRENT_DATE - 3, 'Ananya Verma (Safety Lead)', 'Edge protection guardrail missing near Atrium Level 3 opening.', 'High', 'Install double-rail MS safety barricade and toe-board immediately.', 'Open', v_uid),
  (p_company_id, v_p1, CURRENT_DATE - 5, 'Mahesh Yadav', 'All slab gang workers wearing ISI helmets and reflective vests.', 'Low', 'Continue daily toolbox talk.', 'Resolved', v_uid);

  -- Sample Notifications
  INSERT INTO public.notifications (company_id, project_id, type, title, message, link_path) VALUES
  (p_company_id, v_p2, 'Low Stock', 'Low Stock: 20mm Crushed Blue Metal Gravel', 'Available stock (22 Brass) is below minimum threshold (25 Brass).', '/materials'),
  (p_company_id, v_p3, 'Low Stock', 'Low Stock: Exterior WeatherShield Emulsion', 'Available stock (18 Buckets) is below minimum threshold (20 Buckets).', '/materials'),
  (p_company_id, v_p2, 'Overdue Task', 'Overdue Task: Atrium Steel Truss Fabrication', 'Due date passed 5 days ago. Immediate review required.', '/tasks'),
  (p_company_id, v_p2, 'Safety Issue', 'High Severity Safety Issue Open', 'Edge protection guardrail missing near Atrium Level 3 opening.', '/safety');

  INSERT INTO public.audit_logs (company_id, actor_id, actor_name, action, module, record_id, record_label, new_values)
  VALUES (p_company_id, v_uid, 'System Seeder', 'Demo Dataset Initialized', 'System', p_company_id::TEXT, 'Indian Construction Demo Data', jsonb_build_object('projects', 3, 'workers', 15, 'materials', 10, 'suppliers', 5));

  RETURN TRUE;
END;
$$;
