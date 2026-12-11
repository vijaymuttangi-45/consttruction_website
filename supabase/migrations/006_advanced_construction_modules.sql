BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_company_id_id
  ON public.projects (company_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_project_documents_company_id_id
  ON public.project_documents (company_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_workers_company_id_id
  ON public.workers (company_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_company_id_id
  ON public.suppliers (company_id, id);

ALTER TABLE public.project_documents
  ADD COLUMN IF NOT EXISTS client_visible BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.site_reports
  ADD COLUMN IF NOT EXISTS client_visible BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.project_change_orders
  ADD COLUMN IF NOT EXISTS change_order_number TEXT DEFAULT
    ('CO-' || TO_CHAR(CURRENT_DATE, 'YYMMDD') || '-' || UPPER(SUBSTR(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 6))),
  ADD COLUMN IF NOT EXISTS reason TEXT,
  ADD COLUMN IF NOT EXISTS original_scope TEXT,
  ADD COLUMN IF NOT EXISTS proposed_scope TEXT,
  ADD COLUMN IF NOT EXISTS schedule_days INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS proposed_completion_date DATE,
  ADD COLUMN IF NOT EXISTS additional_materials JSONB NOT NULL DEFAULT '[]'::JSONB,
  ADD COLUMN IF NOT EXISTS additional_labour JSONB NOT NULL DEFAULT '[]'::JSONB,
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS implemented_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS applied_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS client_review_required BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT;

ALTER TABLE public.project_change_orders
  DROP CONSTRAINT IF EXISTS project_change_orders_status_check;
ALTER TABLE public.project_change_orders
  ADD CONSTRAINT project_change_orders_status_check
  CHECK (status IN ('Pending', 'Draft', 'Submitted', 'Under Review', 'Approved', 'Rejected', 'Implemented'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_change_orders_company_number
  ON public.project_change_orders (company_id, change_order_number)
  WHERE change_order_number IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_change_orders_company_id_id
  ON public.project_change_orders (company_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_change_orders_company_project_id
  ON public.project_change_orders (company_id, project_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_change_orders_idempotency
  ON public.project_change_orders (company_id, idempotency_key);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.project_change_orders AS change_order
    LEFT JOIN public.projects AS project
      ON project.company_id = change_order.company_id
     AND project.id = change_order.project_id
    WHERE project.id IS NULL
  ) THEN
    RAISE EXCEPTION 'Existing change orders reference projects in a different company; reconcile them before applying Migration 006';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'project_change_orders_company_project_fk'
      AND conrelid = 'public.project_change_orders'::REGCLASS
  ) THEN
    ALTER TABLE public.project_change_orders
      ADD CONSTRAINT project_change_orders_company_project_fk
      FOREIGN KEY (company_id, project_id)
      REFERENCES public.projects(company_id, id)
      ON DELETE CASCADE;
  END IF;
END;
$$;

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'Low Stock', 'Upcoming Deadline', 'Overdue Task', 'Budget Exceeded',
    'Purchase Approval', 'Goods Received', 'Project Assignment', 'Safety Issue',
    'Site Report Added', 'RFI Update', 'Submittal Update', 'Change Order Update',
    'Punch List Update', 'Client Update', 'Offline Sync Failed'
  ));

ALTER TABLE public.project_milestones
  ADD COLUMN IF NOT EXISTS client_visible BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS public.rfis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  rfi_number TEXT NOT NULL DEFAULT
    ('RFI-' || TO_CHAR(CURRENT_DATE, 'YYMMDD') || '-' || UPPER(SUBSTR(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 6))),
  title TEXT NOT NULL,
  question TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General'
    CHECK (category IN ('General', 'Design', 'Structural', 'Electrical', 'Mechanical', 'Materials', 'Safety', 'Other')),
  priority TEXT NOT NULL DEFAULT 'Medium'
    CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
  related_document_id UUID,
  assigned_to UUID,
  responsible_party TEXT,
  status TEXT NOT NULL DEFAULT 'Draft'
    CHECK (status IN ('Draft', 'Submitted', 'Under Review', 'Answered', 'Closed', 'Reopened', 'Overdue')),
  response TEXT,
  due_date DATE,
  submitted_at TIMESTAMPTZ,
  responded_at TIMESTAMPTZ,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, rfi_number),
  UNIQUE (company_id, idempotency_key),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, related_document_id)
    REFERENCES public.project_documents(company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, assigned_to)
    REFERENCES public.company_members(company_id, user_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.rfi_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  rfi_id UUID NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  question TEXT NOT NULL,
  response TEXT,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  revised_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, rfi_id, revision_number),
  FOREIGN KEY (company_id, rfi_id)
    REFERENCES public.rfis(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.rfi_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  rfi_id UUID NOT NULL,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  comment TEXT NOT NULL,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, rfi_id)
    REFERENCES public.rfis(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.rfi_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  rfi_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  mime_type TEXT,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, rfi_id)
    REFERENCES public.rfis(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.submittals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  submittal_number TEXT NOT NULL DEFAULT
    ('SUB-' || TO_CHAR(CURRENT_DATE, 'YYMMDD') || '-' || UPPER(SUBSTR(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 6))),
  title TEXT NOT NULL,
  submittal_type TEXT NOT NULL DEFAULT 'Product Data'
    CHECK (submittal_type IN ('Product Data', 'Shop Drawing', 'Sample', 'Specification', 'Mockup', 'Other')),
  specification_section TEXT,
  supplier_id UUID,
  contractor TEXT,
  status TEXT NOT NULL DEFAULT 'Draft'
    CHECK (status IN ('Draft', 'Submitted', 'Under Review', 'Approved', 'Approved as Noted', 'Revise and Resubmit', 'Rejected', 'Closed')),
  current_revision INTEGER NOT NULL DEFAULT 0 CHECK (current_revision >= 0),
  reviewer_id UUID,
  review_comments TEXT,
  submitted_at TIMESTAMPTZ,
  required_approval_date DATE,
  reviewed_at TIMESTAMPTZ,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, submittal_number),
  UNIQUE (company_id, idempotency_key),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, supplier_id)
    REFERENCES public.suppliers(company_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (company_id, reviewer_id)
    REFERENCES public.company_members(company_id, user_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.submittal_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  submittal_id UUID NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  description TEXT,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, submittal_id, revision_number),
  FOREIGN KEY (company_id, submittal_id)
    REFERENCES public.submittals(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.submittal_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  submittal_id UUID NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  decision TEXT NOT NULL
    CHECK (decision IN ('Approved', 'Approved as Noted', 'Revise and Resubmit', 'Rejected')),
  comments TEXT,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, submittal_id)
    REFERENCES public.submittals(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.submittal_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  submittal_id UUID NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  mime_type TEXT,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, submittal_id)
    REFERENCES public.submittals(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.punch_list_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  item_number TEXT NOT NULL DEFAULT
    ('PL-' || TO_CHAR(CURRENT_DATE, 'YYMMDD') || '-' || UPPER(SUBSTR(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 6))),
  location TEXT NOT NULL,
  floor_or_room TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
  severity TEXT NOT NULL DEFAULT 'Medium' CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
  responsible_worker_id UUID,
  responsible_contractor TEXT,
  due_date DATE,
  target_completion_date DATE,
  status TEXT NOT NULL DEFAULT 'Open'
    CHECK (status IN ('Open', 'Assigned', 'In Progress', 'Ready for Inspection', 'Resolved', 'Closed', 'Reopened')),
  resolution TEXT,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  idempotency_key TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, item_number),
  UNIQUE (company_id, idempotency_key),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, responsible_worker_id)
    REFERENCES public.workers(company_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.punch_list_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  punch_list_item_id UUID NOT NULL,
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  comment TEXT NOT NULL,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, punch_list_item_id)
    REFERENCES public.punch_list_items(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.punch_list_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  punch_list_item_id UUID NOT NULL,
  photo_type TEXT NOT NULL DEFAULT 'defect'
    CHECK (photo_type IN ('defect', 'before', 'after', 'inspection')),
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  mime_type TEXT,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, punch_list_item_id)
    REFERENCES public.punch_list_items(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.punch_list_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  punch_list_item_id UUID NOT NULL,
  inspector_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  result TEXT NOT NULL CHECK (result IN ('Passed', 'Failed')),
  notes TEXT,
  client_visible BOOLEAN NOT NULL DEFAULT FALSE,
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, punch_list_item_id)
    REFERENCES public.punch_list_items(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.client_project_access (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  client_name TEXT NOT NULL,
  client_email TEXT NOT NULL,
  can_comment BOOLEAN NOT NULL DEFAULT TRUE,
  can_review_change_orders BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, project_id, user_id),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.client_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL
    CHECK (target_type IN ('project', 'rfi', 'submittal', 'change_order', 'punch_list')),
  target_id UUID,
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.client_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID NOT NULL,
  change_order_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('Approved', 'Rejected')),
  comments TEXT,
  idempotency_key TEXT NOT NULL DEFAULT gen_random_uuid()::TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, idempotency_key),
  UNIQUE (company_id, change_order_id, user_id),
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects(company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, project_id, change_order_id)
    REFERENCES public.project_change_orders(company_id, project_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.change_order_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  change_order_id UUID NOT NULL,
  revision_number INTEGER NOT NULL CHECK (revision_number > 0),
  snapshot JSONB NOT NULL,
  revised_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, change_order_id, revision_number),
  FOREIGN KEY (company_id, change_order_id)
    REFERENCES public.project_change_orders(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.change_order_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  change_order_id UUID NOT NULL,
  reviewer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  decision TEXT NOT NULL CHECK (decision IN ('Approved', 'Rejected')),
  comments TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (company_id, change_order_id)
    REFERENCES public.project_change_orders(company_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.offline_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  project_id UUID,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('punch_list_item', 'site_report')),
  entity_id UUID,
  status TEXT NOT NULL CHECK (status IN ('Synced', 'Conflict', 'Failed')),
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, idempotency_key),
  FOREIGN KEY (company_id, project_id)
    REFERENCES public.projects(company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rfis_company_project_status
  ON public.rfis (company_id, project_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_submittals_company_project_status
  ON public.submittals (company_id, project_id, status, required_approval_date);
CREATE INDEX IF NOT EXISTS idx_punch_company_project_status
  ON public.punch_list_items (company_id, project_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_client_access_user_project
  ON public.client_project_access (user_id, project_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_offline_sync_user_created
  ON public.offline_sync_logs (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.client_has_project_access(p_company_id UUID, p_project_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.client_project_access AS access
    WHERE access.company_id = p_company_id
      AND access.project_id = p_project_id
      AND access.user_id = auth.uid()
      AND access.is_active
  );
$$;

REVOKE ALL ON FUNCTION public.client_has_project_access(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.client_has_project_access(UUID, UUID) TO authenticated;

ALTER TABLE public.rfis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfi_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfi_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rfi_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submittals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submittal_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submittal_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submittal_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.punch_list_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.punch_list_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.punch_list_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.punch_list_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_project_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.change_order_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.change_order_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offline_sync_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS rfis_select ON public.rfis;
CREATE POLICY rfis_select ON public.rfis FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (client_visible AND public.client_has_project_access(company_id, project_id))
);
DROP POLICY IF EXISTS rfis_write ON public.rfis;
CREATE POLICY rfis_write ON public.rfis FOR INSERT TO authenticated
WITH CHECK (
  status = 'Draft'
  AND submitted_by = auth.uid()
  AND public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer'])
);
DROP POLICY IF EXISTS rfis_update ON public.rfis;
CREATE POLICY rfis_update ON public.rfis FOR UPDATE TO authenticated
USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']))
WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));
DROP POLICY IF EXISTS rfis_delete ON public.rfis;
CREATE POLICY rfis_delete ON public.rfis FOR DELETE TO authenticated
USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

DROP POLICY IF EXISTS rfi_revisions_access ON public.rfi_revisions;
CREATE POLICY rfi_revisions_access ON public.rfi_revisions FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR EXISTS (
    SELECT 1 FROM public.rfis AS r
    WHERE r.company_id = rfi_revisions.company_id
      AND r.id = rfi_revisions.rfi_id
      AND r.client_visible
      AND rfi_revisions.client_visible
      AND public.client_has_project_access(r.company_id, r.project_id)
  )
);
DROP POLICY IF EXISTS rfi_comments_select ON public.rfi_comments;
CREATE POLICY rfi_comments_select ON public.rfi_comments FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (
    client_visible
    AND EXISTS (
      SELECT 1 FROM public.rfis AS r
      WHERE r.company_id = rfi_comments.company_id
        AND r.id = rfi_comments.rfi_id
        AND r.client_visible
        AND public.client_has_project_access(r.company_id, r.project_id)
    )
  )
);
DROP POLICY IF EXISTS rfi_comments_insert ON public.rfi_comments;
CREATE POLICY rfi_comments_insert ON public.rfi_comments FOR INSERT TO authenticated
WITH CHECK (
  (author_id = auth.uid() AND public.is_company_member(company_id))
  OR (
    author_id = auth.uid()
    AND client_visible
    AND EXISTS (
      SELECT 1 FROM public.rfis AS r
      JOIN public.client_project_access AS access
        ON access.company_id = r.company_id
       AND access.project_id = r.project_id
       AND access.user_id = auth.uid()
       AND access.is_active
       AND access.can_comment
      WHERE r.company_id = rfi_comments.company_id
        AND r.id = rfi_comments.rfi_id
        AND r.client_visible
    )
  )
);
DROP POLICY IF EXISTS rfi_attachments_access ON public.rfi_attachments;
CREATE POLICY rfi_attachments_access ON public.rfi_attachments FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (
    client_visible
    AND EXISTS (
      SELECT 1 FROM public.rfis AS r
      WHERE r.company_id = rfi_attachments.company_id
        AND r.id = rfi_attachments.rfi_id
        AND r.client_visible
        AND public.client_has_project_access(r.company_id, r.project_id)
    )
  )
);
DROP POLICY IF EXISTS rfi_attachments_insert ON public.rfi_attachments;
CREATE POLICY rfi_attachments_insert ON public.rfi_attachments FOR INSERT TO authenticated
WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));

DROP POLICY IF EXISTS submittals_select ON public.submittals;
CREATE POLICY submittals_select ON public.submittals FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (client_visible AND public.client_has_project_access(company_id, project_id))
);
DROP POLICY IF EXISTS submittals_insert ON public.submittals;
CREATE POLICY submittals_insert ON public.submittals FOR INSERT TO authenticated
WITH CHECK (
  status = 'Draft'
  AND current_revision = 0
  AND created_by = auth.uid()
  AND public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer'])
);
DROP POLICY IF EXISTS submittals_update ON public.submittals;
CREATE POLICY submittals_update ON public.submittals FOR UPDATE TO authenticated
USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']))
WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));
DROP POLICY IF EXISTS submittals_delete ON public.submittals;
CREATE POLICY submittals_delete ON public.submittals FOR DELETE TO authenticated
USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

DROP POLICY IF EXISTS submittal_revisions_select ON public.submittal_revisions;
CREATE POLICY submittal_revisions_select ON public.submittal_revisions FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR EXISTS (
    SELECT 1 FROM public.submittals AS s
    WHERE s.company_id = submittal_revisions.company_id
      AND s.id = submittal_revisions.submittal_id
      AND s.client_visible
      AND submittal_revisions.client_visible
      AND public.client_has_project_access(s.company_id, s.project_id)
  )
);
DROP POLICY IF EXISTS submittal_reviews_select ON public.submittal_reviews;
CREATE POLICY submittal_reviews_select ON public.submittal_reviews FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (
    client_visible
    AND EXISTS (
      SELECT 1 FROM public.submittals AS s
      WHERE s.company_id = submittal_reviews.company_id
        AND s.id = submittal_reviews.submittal_id
        AND s.client_visible
        AND public.client_has_project_access(s.company_id, s.project_id)
    )
  )
);
DROP POLICY IF EXISTS submittal_attachments_select ON public.submittal_attachments;
CREATE POLICY submittal_attachments_select ON public.submittal_attachments FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (
    client_visible
    AND EXISTS (
      SELECT 1 FROM public.submittals AS s
      WHERE s.company_id = submittal_attachments.company_id
        AND s.id = submittal_attachments.submittal_id
        AND s.client_visible
        AND public.client_has_project_access(s.company_id, s.project_id)
    )
  )
);
DROP POLICY IF EXISTS submittal_attachments_insert ON public.submittal_attachments;
CREATE POLICY submittal_attachments_insert ON public.submittal_attachments FOR INSERT TO authenticated
WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));

DROP POLICY IF EXISTS punch_list_select ON public.punch_list_items;
CREATE POLICY punch_list_select ON public.punch_list_items FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (client_visible AND public.client_has_project_access(company_id, project_id))
);
DROP POLICY IF EXISTS punch_list_insert ON public.punch_list_items;
CREATE POLICY punch_list_insert ON public.punch_list_items FOR INSERT TO authenticated
WITH CHECK (
  status = 'Open'
  AND created_by = auth.uid()
  AND public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor'])
);
DROP POLICY IF EXISTS punch_list_update ON public.punch_list_items;
CREATE POLICY punch_list_update ON public.punch_list_items FOR UPDATE TO authenticated
USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']))
WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']));
DROP POLICY IF EXISTS punch_list_delete ON public.punch_list_items;
CREATE POLICY punch_list_delete ON public.punch_list_items FOR DELETE TO authenticated
USING (public.has_company_role(company_id, ARRAY['admin', 'project_manager']));

DROP POLICY IF EXISTS punch_list_comments_select ON public.punch_list_comments;
CREATE POLICY punch_list_comments_select ON public.punch_list_comments FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (
    client_visible
    AND EXISTS (
      SELECT 1 FROM public.punch_list_items AS p
      WHERE p.company_id = punch_list_comments.company_id
        AND p.id = punch_list_comments.punch_list_item_id
        AND p.client_visible
        AND public.client_has_project_access(p.company_id, p.project_id)
    )
  )
);
DROP POLICY IF EXISTS punch_list_comments_insert ON public.punch_list_comments;
CREATE POLICY punch_list_comments_insert ON public.punch_list_comments FOR INSERT TO authenticated
WITH CHECK (
  (author_id = auth.uid() AND public.is_company_member(company_id))
  OR (
    author_id = auth.uid()
    AND client_visible
    AND EXISTS (
      SELECT 1 FROM public.punch_list_items AS p
      JOIN public.client_project_access AS access
        ON access.company_id = p.company_id
       AND access.project_id = p.project_id
       AND access.user_id = auth.uid()
       AND access.is_active
       AND access.can_comment
      WHERE p.company_id = punch_list_comments.company_id
        AND p.id = punch_list_comments.punch_list_item_id
        AND p.client_visible
    )
  )
);
DROP POLICY IF EXISTS punch_list_attachments_select ON public.punch_list_attachments;
CREATE POLICY punch_list_attachments_select ON public.punch_list_attachments FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (
    client_visible
    AND EXISTS (
      SELECT 1 FROM public.punch_list_items AS p
      WHERE p.company_id = punch_list_attachments.company_id
        AND p.id = punch_list_attachments.punch_list_item_id
        AND p.client_visible
        AND public.client_has_project_access(p.company_id, p.project_id)
    )
  )
);
DROP POLICY IF EXISTS punch_list_attachments_insert ON public.punch_list_attachments;
CREATE POLICY punch_list_attachments_insert ON public.punch_list_attachments FOR INSERT TO authenticated
WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']));
DROP POLICY IF EXISTS punch_list_inspections_select ON public.punch_list_inspections;
CREATE POLICY punch_list_inspections_select ON public.punch_list_inspections FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (
    client_visible
    AND EXISTS (
      SELECT 1 FROM public.punch_list_items AS p
      WHERE p.company_id = punch_list_inspections.company_id
        AND p.id = punch_list_inspections.punch_list_item_id
        AND p.client_visible
        AND public.client_has_project_access(p.company_id, p.project_id)
    )
  )
);
DROP POLICY IF EXISTS punch_list_inspections_insert ON public.punch_list_inspections;
CREATE POLICY punch_list_inspections_insert ON public.punch_list_inspections FOR INSERT TO authenticated
WITH CHECK (public.has_company_role(company_id, ARRAY['admin', 'project_manager', 'site_engineer']));

DROP POLICY IF EXISTS client_access_select ON public.client_project_access;
CREATE POLICY client_access_select ON public.client_project_access FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_company_role(company_id, ARRAY['admin', 'project_manager']));
DROP POLICY IF EXISTS client_access_insert ON public.client_project_access;
CREATE POLICY client_access_insert ON public.client_project_access FOR INSERT TO authenticated
WITH CHECK (public.has_company_role(company_id, ARRAY['admin']));
DROP POLICY IF EXISTS client_access_update ON public.client_project_access;
CREATE POLICY client_access_update ON public.client_project_access FOR UPDATE TO authenticated
USING (public.has_company_role(company_id, ARRAY['admin']))
WITH CHECK (public.has_company_role(company_id, ARRAY['admin']));
DROP POLICY IF EXISTS client_access_delete ON public.client_project_access;
CREATE POLICY client_access_delete ON public.client_project_access FOR DELETE TO authenticated
USING (public.has_company_role(company_id, ARRAY['admin']));

DROP POLICY IF EXISTS client_comments_select ON public.client_comments;
CREATE POLICY client_comments_select ON public.client_comments FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR (
    public.client_has_project_access(company_id, project_id)
    AND (
      (target_type = 'project' AND EXISTS (
        SELECT 1 FROM public.projects AS p
        WHERE p.company_id = client_comments.company_id
          AND p.id = client_comments.project_id
      ))
      OR (target_type = 'rfi' AND EXISTS (
        SELECT 1 FROM public.rfis AS r
        WHERE r.company_id = client_comments.company_id
          AND r.project_id = client_comments.project_id
          AND r.id = client_comments.target_id
          AND r.client_visible
      ))
      OR (target_type = 'submittal' AND EXISTS (
        SELECT 1 FROM public.submittals AS s
        WHERE s.company_id = client_comments.company_id
          AND s.project_id = client_comments.project_id
          AND s.id = client_comments.target_id
          AND s.client_visible
      ))
      OR (target_type = 'change_order' AND EXISTS (
        SELECT 1 FROM public.project_change_orders AS co
        WHERE co.company_id = client_comments.company_id
          AND co.project_id = client_comments.project_id
          AND co.id = client_comments.target_id
          AND co.client_visible
      ))
      OR (target_type = 'punch_list' AND EXISTS (
        SELECT 1 FROM public.punch_list_items AS p
        WHERE p.company_id = client_comments.company_id
          AND p.project_id = client_comments.project_id
          AND p.id = client_comments.target_id
          AND p.client_visible
      ))
    )
  )
);
DROP POLICY IF EXISTS client_comments_insert ON public.client_comments;
CREATE POLICY client_comments_insert ON public.client_comments FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND (
    public.is_company_member(company_id)
    OR EXISTS (
      SELECT 1 FROM public.client_project_access AS access
      WHERE access.company_id = client_comments.company_id
        AND access.project_id = client_comments.project_id
        AND access.user_id = auth.uid()
        AND access.is_active
        AND access.can_comment
    )
  )
);

DROP POLICY IF EXISTS client_approvals_select ON public.client_approvals;
CREATE POLICY client_approvals_select ON public.client_approvals FOR SELECT TO authenticated
USING (public.is_company_member(company_id) OR user_id = auth.uid());
DROP POLICY IF EXISTS client_approvals_insert ON public.client_approvals;
CREATE POLICY client_approvals_insert ON public.client_approvals FOR INSERT TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND EXISTS (
    SELECT 1
    FROM public.client_project_access AS access
    JOIN public.project_change_orders AS co
      ON co.company_id = access.company_id
     AND co.project_id = access.project_id
     AND co.id = client_approvals.change_order_id
    WHERE access.company_id = client_approvals.company_id
      AND access.project_id = client_approvals.project_id
      AND access.user_id = auth.uid()
      AND access.is_active
      AND access.can_review_change_orders
      AND co.client_visible
      AND co.client_review_required
      AND co.status IN ('Submitted', 'Under Review')
  )
);

DROP POLICY IF EXISTS change_order_revisions_select ON public.change_order_revisions;
CREATE POLICY change_order_revisions_select ON public.change_order_revisions FOR SELECT TO authenticated
USING (
  public.is_company_member(company_id)
  OR EXISTS (
    SELECT 1 FROM public.project_change_orders AS co
    WHERE co.company_id = change_order_revisions.company_id
      AND co.id = change_order_revisions.change_order_id
      AND co.client_visible
      AND public.client_has_project_access(co.company_id, co.project_id)
  )
);
DROP POLICY IF EXISTS change_order_approvals_select ON public.change_order_approvals;
CREATE POLICY change_order_approvals_select ON public.change_order_approvals FOR SELECT TO authenticated
USING (public.is_company_member(company_id));

DROP POLICY IF EXISTS offline_sync_logs_select ON public.offline_sync_logs;
CREATE POLICY offline_sync_logs_select ON public.offline_sync_logs FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_company_role(company_id, ARRAY['admin']));

DROP POLICY IF EXISTS project_milestones_client_select ON public.project_milestones;
CREATE POLICY project_milestones_client_select ON public.project_milestones FOR SELECT TO authenticated
USING (client_visible AND public.client_has_project_access(company_id, project_id));
DROP POLICY IF EXISTS site_reports_client_select ON public.site_reports;
CREATE POLICY site_reports_client_select ON public.site_reports FOR SELECT TO authenticated
USING (client_visible AND public.client_has_project_access(company_id, project_id));
DROP POLICY IF EXISTS project_documents_client_select ON public.project_documents;
CREATE POLICY project_documents_client_select ON public.project_documents FOR SELECT TO authenticated
USING (client_visible AND public.client_has_project_access(company_id, project_id));
DROP POLICY IF EXISTS change_orders_client_select ON public.project_change_orders;
CREATE POLICY change_orders_client_select ON public.project_change_orders FOR SELECT TO authenticated
USING (client_visible AND public.client_has_project_access(company_id, project_id));

DROP POLICY IF EXISTS change_orders_write ON public.project_change_orders;
DROP POLICY IF EXISTS change_orders_insert ON public.project_change_orders;
CREATE POLICY change_orders_insert ON public.project_change_orders FOR INSERT TO authenticated
WITH CHECK (
  status = 'Draft'
  AND public.has_company_role(company_id, ARRAY['admin', 'project_manager'])
);
DROP POLICY IF EXISTS change_orders_update_draft ON public.project_change_orders;
CREATE POLICY change_orders_update_draft ON public.project_change_orders FOR UPDATE TO authenticated
USING (
  status = 'Draft'
  AND public.has_company_role(company_id, ARRAY['admin', 'project_manager'])
)
WITH CHECK (
  status = 'Draft'
  AND public.has_company_role(company_id, ARRAY['admin', 'project_manager'])
);
DROP POLICY IF EXISTS change_orders_delete_draft ON public.project_change_orders;
CREATE POLICY change_orders_delete_draft ON public.project_change_orders FOR DELETE TO authenticated
USING (
  status = 'Draft'
  AND public.has_company_role(company_id, ARRAY['admin', 'project_manager'])
);

DROP POLICY IF EXISTS bt_client_portal_files_select ON storage.objects;
CREATE POLICY bt_client_portal_files_select ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id IN ('project-documents', 'site-photos')
  AND EXISTS (
    SELECT 1
    FROM public.client_project_access AS access
    WHERE access.user_id = auth.uid()
      AND access.is_active
      AND (
        (bucket_id = 'project-documents' AND (
          EXISTS (
          SELECT 1 FROM public.project_documents AS doc
          WHERE doc.company_id = access.company_id
            AND doc.project_id = access.project_id
            AND doc.file_path = storage.objects.name
            AND doc.client_visible
          )
          OR EXISTS (
          SELECT 1
          FROM public.rfi_attachments AS attachment
          JOIN public.rfis AS r ON r.company_id = attachment.company_id AND r.id = attachment.rfi_id
          WHERE attachment.company_id = access.company_id
            AND attachment.file_path = storage.objects.name
            AND attachment.client_visible AND r.client_visible
            AND r.project_id = access.project_id
          )
          OR EXISTS (
          SELECT 1
          FROM public.submittal_attachments AS attachment
          JOIN public.submittals AS s ON s.company_id = attachment.company_id AND s.id = attachment.submittal_id
          WHERE attachment.company_id = access.company_id
            AND attachment.file_path = storage.objects.name
            AND attachment.client_visible AND s.client_visible
            AND s.project_id = access.project_id
          )
        ))
        OR (bucket_id = 'site-photos' AND (
          EXISTS (
            SELECT 1
            FROM public.site_reports AS report
            CROSS JOIN LATERAL unnest(report.image_paths) AS image(file_path)
            WHERE report.company_id = access.company_id
              AND report.project_id = access.project_id
              AND report.client_visible
              AND image.file_path = storage.objects.name
          )
          OR EXISTS (
            SELECT 1
            FROM public.punch_list_attachments AS attachment
            JOIN public.punch_list_items AS punch_item
              ON punch_item.company_id = attachment.company_id
             AND punch_item.id = attachment.punch_list_item_id
            WHERE attachment.company_id = access.company_id
              AND attachment.file_path = storage.objects.name
              AND attachment.client_visible
              AND punch_item.client_visible
              AND punch_item.project_id = access.project_id
          )
        ))
      )
  )
);

CREATE OR REPLACE FUNCTION public.validate_client_comment_target()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_visible BOOLEAN := FALSE;
BEGIN
  CASE NEW.target_type
    WHEN 'project' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.projects AS p
        WHERE p.company_id = NEW.company_id AND p.id = NEW.project_id
      ) INTO v_visible;
    WHEN 'rfi' THEN
      SELECT r.client_visible AND r.project_id = NEW.project_id
        INTO v_visible FROM public.rfis AS r
        WHERE r.company_id = NEW.company_id AND r.id = NEW.target_id;
    WHEN 'submittal' THEN
      SELECT s.client_visible AND s.project_id = NEW.project_id
        INTO v_visible FROM public.submittals AS s
        WHERE s.company_id = NEW.company_id AND s.id = NEW.target_id;
    WHEN 'change_order' THEN
      SELECT co.client_visible AND co.project_id = NEW.project_id
        INTO v_visible FROM public.project_change_orders AS co
        WHERE co.company_id = NEW.company_id AND co.id = NEW.target_id;
    WHEN 'punch_list' THEN
      SELECT p.client_visible AND p.project_id = NEW.project_id
        INTO v_visible FROM public.punch_list_items AS p
        WHERE p.company_id = NEW.company_id AND p.id = NEW.target_id;
  END CASE;

  IF NOT COALESCE(v_visible, FALSE)
     OR NOT (
       public.is_company_member(NEW.company_id)
       OR EXISTS (
         SELECT 1 FROM public.client_project_access AS access
         WHERE access.company_id = NEW.company_id
           AND access.project_id = NEW.project_id
           AND access.user_id = auth.uid()
           AND access.is_active
           AND access.can_comment
       )
     ) THEN
    RAISE EXCEPTION 'Client comments require access to a client-visible project record'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_client_comment_target ON public.client_comments;
CREATE TRIGGER trg_validate_client_comment_target
BEFORE INSERT ON public.client_comments
FOR EACH ROW EXECUTE FUNCTION public.validate_client_comment_target();

CREATE OR REPLACE FUNCTION public.audit_advanced_record()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_record JSONB;
  v_previous JSONB;
  v_company_id UUID;
  v_record_id TEXT;
  v_label TEXT;
  v_actor_name TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_record := TO_JSONB(OLD);
    v_previous := v_record;
  ELSE
    v_record := TO_JSONB(NEW);
    IF TG_OP = 'UPDATE' THEN v_previous := TO_JSONB(OLD); END IF;
  END IF;

  v_company_id := (v_record->>'company_id')::UUID;
  v_record_id := v_record->>'id';
  v_label := COALESCE(v_record->>'rfi_number', v_record->>'submittal_number',
    v_record->>'change_order_number', v_record->>'item_number', v_record->>'title');
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = auth.uid();

  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label,
    previous_values, new_values
  )
  VALUES (
    v_company_id, auth.uid(), v_actor_name, TG_OP, TG_ARGV[0], v_record_id, v_label,
    v_previous, CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE v_record END
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_rfis ON public.rfis;
CREATE TRIGGER trg_audit_rfis AFTER INSERT OR UPDATE OR DELETE ON public.rfis
FOR EACH ROW EXECUTE FUNCTION public.audit_advanced_record('RFI');
DROP TRIGGER IF EXISTS trg_audit_submittals ON public.submittals;
CREATE TRIGGER trg_audit_submittals AFTER INSERT OR UPDATE OR DELETE ON public.submittals
FOR EACH ROW EXECUTE FUNCTION public.audit_advanced_record('Submittals');
DROP TRIGGER IF EXISTS trg_audit_change_orders ON public.project_change_orders;
CREATE TRIGGER trg_audit_change_orders AFTER INSERT OR UPDATE OR DELETE ON public.project_change_orders
FOR EACH ROW EXECUTE FUNCTION public.audit_advanced_record('Change Orders');
DROP TRIGGER IF EXISTS trg_audit_punch_list ON public.punch_list_items;
CREATE TRIGGER trg_audit_punch_list AFTER INSERT OR UPDATE OR DELETE ON public.punch_list_items
FOR EACH ROW EXECUTE FUNCTION public.audit_advanced_record('Punch List');

CREATE OR REPLACE FUNCTION public.notify_advanced_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_record JSONB := TO_JSONB(NEW);
  v_status TEXT := v_record->>'status';
  v_previous_status TEXT;
  v_type TEXT := TG_ARGV[0];
  v_title TEXT := COALESCE(v_record->>'rfi_number', v_record->>'submittal_number',
    v_record->>'change_order_number', v_record->>'item_number', v_record->>'title');
BEGIN
  IF TG_OP = 'UPDATE' THEN v_previous_status := TO_JSONB(OLD)->>'status'; END IF;
  IF TG_OP = 'INSERT' OR v_previous_status IS DISTINCT FROM v_status THEN
    IF v_status IN ('Submitted', 'Under Review', 'Answered', 'Approved', 'Approved as Noted',
                    'Revise and Resubmit', 'Rejected', 'Ready for Inspection', 'Resolved', 'Closed') THEN
      INSERT INTO public.notifications (company_id, project_id, type, title, message, link_path)
      VALUES (
        (v_record->>'company_id')::UUID,
        (v_record->>'project_id')::UUID,
        v_type,
        v_type || ': ' || COALESCE(v_title, v_record->>'id'),
        'Status changed to ' || v_status,
        CASE v_type
          WHEN 'RFI Update' THEN '/rfis'
          WHEN 'Submittal Update' THEN '/submittals'
          WHEN 'Change Order Update' THEN '/change-orders'
          ELSE '/punch-list'
        END
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_rfis ON public.rfis;
CREATE TRIGGER trg_notify_rfis AFTER INSERT OR UPDATE OF status ON public.rfis
FOR EACH ROW EXECUTE FUNCTION public.notify_advanced_status_change('RFI Update');
DROP TRIGGER IF EXISTS trg_notify_submittals ON public.submittals;
CREATE TRIGGER trg_notify_submittals AFTER INSERT OR UPDATE OF status ON public.submittals
FOR EACH ROW EXECUTE FUNCTION public.notify_advanced_status_change('Submittal Update');
DROP TRIGGER IF EXISTS trg_notify_change_orders ON public.project_change_orders;
CREATE TRIGGER trg_notify_change_orders AFTER INSERT OR UPDATE OF status ON public.project_change_orders
FOR EACH ROW EXECUTE FUNCTION public.notify_advanced_status_change('Change Order Update');
DROP TRIGGER IF EXISTS trg_notify_punch_list ON public.punch_list_items;
CREATE TRIGGER trg_notify_punch_list AFTER INSERT OR UPDATE OF status ON public.punch_list_items
FOR EACH ROW EXECUTE FUNCTION public.notify_advanced_status_change('Punch List Update');

CREATE OR REPLACE FUNCTION public.notify_punch_list_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_worker_name TEXT;
BEGIN
  IF NEW.responsible_worker_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.responsible_worker_id IS NOT DISTINCT FROM OLD.responsible_worker_id THEN RETURN NEW; END IF;
  END IF;
  SELECT full_name INTO v_worker_name
  FROM public.workers
  WHERE company_id = NEW.company_id
    AND id = NEW.responsible_worker_id;
  INSERT INTO public.notifications (company_id, project_id, type, title, message, link_path)
  VALUES (
    NEW.company_id, NEW.project_id, 'Punch List Update',
    'Punch item assigned: ' || NEW.item_number,
    format('%s has been assigned to %s.', NEW.title, COALESCE(v_worker_name, 'a worker')),
    '/punch-list'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_punch_list_assignment ON public.punch_list_items;
CREATE TRIGGER trg_notify_punch_list_assignment
AFTER INSERT OR UPDATE OF responsible_worker_id ON public.punch_list_items
FOR EACH ROW EXECUTE FUNCTION public.notify_punch_list_assignment();

CREATE OR REPLACE FUNCTION public.submit_submittal_revision(
  p_submittal_id UUID,
  p_description TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submittal public.submittals%ROWTYPE;
  v_revision INTEGER;
BEGIN
  SELECT * INTO v_submittal
  FROM public.submittals
  WHERE id = p_submittal_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submittal not found'; END IF;
  IF NOT public.has_company_role(v_submittal.company_id, ARRAY['admin', 'project_manager', 'site_engineer']) THEN
    RAISE EXCEPTION 'Insufficient permission to submit this submittal' USING ERRCODE = '42501';
  END IF;
  IF v_submittal.status IN ('Approved', 'Approved as Noted', 'Closed') THEN
    RAISE EXCEPTION 'Create a new revision before submitting an approved submittal';
  END IF;

  v_revision := v_submittal.current_revision + 1;
  INSERT INTO public.submittal_revisions (
    company_id, submittal_id, revision_number, description, client_visible, submitted_by
  )
  VALUES (
    v_submittal.company_id, v_submittal.id, v_revision, p_description,
    v_submittal.client_visible, auth.uid()
  );
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.submittals
  SET current_revision = v_revision, status = 'Submitted', submitted_at = NOW(),
      review_comments = NULL
  WHERE id = v_submittal.id;
  RETURN v_revision;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_submittal(
  p_submittal_id UUID,
  p_decision TEXT,
  p_comments TEXT DEFAULT NULL,
  p_client_visible BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submittal public.submittals%ROWTYPE;
  v_review_id UUID;
BEGIN
  IF p_decision NOT IN ('Approved', 'Approved as Noted', 'Revise and Resubmit', 'Rejected') THEN
    RAISE EXCEPTION 'Invalid submittal decision';
  END IF;
  SELECT * INTO v_submittal FROM public.submittals WHERE id = p_submittal_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submittal not found'; END IF;
  IF NOT public.has_company_role(v_submittal.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permission to review this submittal' USING ERRCODE = '42501';
  END IF;
  IF v_submittal.status NOT IN ('Submitted', 'Under Review') THEN
    RAISE EXCEPTION 'Only submitted submittals can be reviewed';
  END IF;

  INSERT INTO public.submittal_reviews (
    company_id, submittal_id, revision_number, reviewer_id, decision, comments, client_visible
  )
  VALUES (
    v_submittal.company_id, v_submittal.id, v_submittal.current_revision,
    auth.uid(), p_decision, p_comments, p_client_visible
  )
  RETURNING id INTO v_review_id;
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.submittals
  SET status = p_decision, review_comments = p_comments, reviewed_at = NOW(),
      client_visible = client_visible OR p_client_visible
  WHERE id = v_submittal.id;
  RETURN v_review_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_submittal_review(p_submittal_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_submittal public.submittals%ROWTYPE;
BEGIN
  SELECT * INTO v_submittal
  FROM public.submittals
  WHERE id = p_submittal_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Submittal not found'; END IF;
  IF NOT public.has_company_role(v_submittal.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permission to review this submittal' USING ERRCODE = '42501';
  END IF;
  IF v_submittal.status = 'Under Review' THEN RETURN v_submittal.id; END IF;
  IF v_submittal.status <> 'Submitted' THEN RAISE EXCEPTION 'Only submitted submittals can enter review'; END IF;
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.submittals
  SET status = 'Under Review'
  WHERE id = v_submittal.id AND company_id = v_submittal.company_id;
  RETURN v_submittal.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.approve_project_change_order(
  p_change_order_id UUID,
  p_decision TEXT,
  p_rejection_reason TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.project_change_orders%ROWTYPE;
  v_budget NUMERIC(14, 2);
  v_new_budget NUMERIC(14, 2);
BEGIN
  IF p_decision NOT IN ('Approved', 'Rejected') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
  SELECT * INTO v_order
  FROM public.project_change_orders
  WHERE id = p_change_order_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Change order not found'; END IF;
  IF NOT public.has_company_role(v_order.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permission to review this change order' USING ERRCODE = '42501';
  END IF;
  IF v_order.status = p_decision THEN RETURN v_order.id; END IF;

  IF p_decision = 'Approved' AND v_order.client_review_required THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.client_project_access AS access
      WHERE access.company_id = v_order.company_id
        AND access.project_id = v_order.project_id
        AND access.is_active
        AND access.can_review_change_orders
    ) THEN
      RAISE EXCEPTION 'No client reviewer is assigned to this project';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.client_project_access AS access
      WHERE access.company_id = v_order.company_id
        AND access.project_id = v_order.project_id
        AND access.is_active
        AND access.can_review_change_orders
        AND NOT EXISTS (
          SELECT 1 FROM public.client_approvals AS approval
          WHERE approval.company_id = v_order.company_id
            AND approval.change_order_id = v_order.id
            AND approval.user_id = access.user_id
            AND approval.decision = 'Approved'
        )
    ) THEN
      RAISE EXCEPTION 'All assigned client reviewers must approve before company approval';
    END IF;
  END IF;

  IF v_order.status NOT IN ('Submitted', 'Under Review', 'Pending') THEN
    RAISE EXCEPTION 'Change order is not awaiting review';
  END IF;

  IF p_decision = 'Approved' THEN
    SELECT total_budget INTO v_budget
    FROM public.projects
    WHERE id = v_order.project_id
      AND company_id = v_order.company_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Change order project not found in its company'; END IF;
    v_new_budget := v_budget + v_order.amount_delta;
    IF v_new_budget < 0 THEN RAISE EXCEPTION 'Approved change would make the project budget negative'; END IF;
    UPDATE public.projects
    SET total_budget = v_new_budget,
        expected_completion_date = COALESCE(
          v_order.proposed_completion_date,
          CASE WHEN v_order.schedule_days <> 0
            THEN expected_completion_date + v_order.schedule_days
            ELSE expected_completion_date
          END
        )
    WHERE id = v_order.project_id
      AND company_id = v_order.company_id;
    INSERT INTO public.project_budgets (
      company_id, project_id, previous_budget, approved_budget, revision_reason, revised_by
    )
    VALUES (
      v_order.company_id, v_order.project_id, v_budget, v_new_budget,
      'Approved change order ' || COALESCE(v_order.change_order_number, v_order.id::TEXT), auth.uid()
    );
    PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
    UPDATE public.project_change_orders
    SET status = 'Approved', approved_by = auth.uid(), reviewed_at = NOW(),
        applied_at = NOW(), rejection_reason = NULL
    WHERE id = v_order.id;
  ELSE
    PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
    UPDATE public.project_change_orders
    SET status = 'Rejected', approved_by = auth.uid(), reviewed_at = NOW(),
        rejection_reason = p_rejection_reason
    WHERE id = v_order.id;
  END IF;

  INSERT INTO public.change_order_approvals (company_id, change_order_id, reviewer_id, decision, comments)
  VALUES (v_order.company_id, v_order.id, auth.uid(), p_decision, p_rejection_reason);
  RETURN v_order.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.grant_client_project_access_by_email(
  p_company_id UUID,
  p_project_id UUID,
  p_client_email TEXT,
  p_can_comment BOOLEAN DEFAULT TRUE,
  p_can_review_change_orders BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_client_name TEXT;
  v_email TEXT;
  v_access_id UUID;
BEGIN
  IF NOT public.has_company_role(p_company_id, ARRAY['admin']) THEN
    RAISE EXCEPTION 'Only a company administrator can grant client access'
      USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.projects
    WHERE company_id = p_company_id AND id = p_project_id
  ) THEN
    RAISE EXCEPTION 'Project not found in this company';
  END IF;

  SELECT u.id, profile.full_name, u.email
    INTO v_user_id, v_client_name, v_email
  FROM auth.users AS u
  JOIN public.profiles AS profile ON profile.id = u.id
  WHERE LOWER(u.email) = LOWER(TRIM(p_client_email))
    AND u.email_confirmed_at IS NOT NULL
    AND u.raw_user_meta_data->>'account_type' = 'client';
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No confirmed client account was found for that email';
  END IF;

  INSERT INTO public.client_project_access (
    company_id, project_id, user_id, client_name, client_email,
    can_comment, can_review_change_orders, created_by, is_active
  )
  VALUES (
    p_company_id, p_project_id, v_user_id, v_client_name, v_email,
    p_can_comment, p_can_review_change_orders, auth.uid(), TRUE
  )
  ON CONFLICT (company_id, project_id, user_id)
  DO UPDATE SET
    client_name = EXCLUDED.client_name,
    client_email = EXCLUDED.client_email,
    can_comment = EXCLUDED.can_comment,
    can_review_change_orders = EXCLUDED.can_review_change_orders,
    is_active = TRUE
  RETURNING id INTO v_access_id;
  RETURN v_access_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.client_registration_enabled()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT TRUE;
$$;

CREATE OR REPLACE FUNCTION public.client_portal_projects()
RETURNS TABLE (
  company_id UUID,
  project_id UUID,
  project_name TEXT,
  project_code TEXT,
  client_name TEXT,
  site_location TEXT,
  start_date DATE,
  expected_completion_date DATE,
  status TEXT,
  progress_percentage NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.company_id, p.id, p.name, p.project_code, p.client_name, p.site_location,
         p.start_date, p.expected_completion_date, p.status, p.progress_percentage
  FROM public.projects AS p
  JOIN public.client_project_access AS access
    ON access.company_id = p.company_id AND access.project_id = p.id
  WHERE access.user_id = auth.uid() AND access.is_active;
$$;

CREATE OR REPLACE FUNCTION public.create_offline_punch_list_item(
  p_company_id UUID,
  p_project_id UUID,
  p_idempotency_key TEXT,
  p_title TEXT,
  p_description TEXT,
  p_location TEXT,
  p_floor_or_room TEXT DEFAULT NULL,
  p_priority TEXT DEFAULT 'Medium',
  p_due_date DATE DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item_id UUID;
  v_existing public.punch_list_items%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF NOT public.has_company_role(p_company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']) THEN
    RAISE EXCEPTION 'Insufficient permission to create punch list items' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(TRIM(p_idempotency_key), '') IS NULL THEN
    RAISE EXCEPTION 'An idempotency key is required';
  END IF;
  SELECT * INTO v_existing FROM public.punch_list_items
  WHERE company_id = p_company_id AND idempotency_key = p_idempotency_key;
  IF FOUND THEN
    IF ROW(v_existing.project_id, v_existing.title, v_existing.description, v_existing.location,
           v_existing.floor_or_room, v_existing.priority, v_existing.due_date)
       IS DISTINCT FROM
       ROW(p_project_id, p_title, p_description, p_location, p_floor_or_room, p_priority, p_due_date) THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different punch list item';
    END IF;
    RETURN v_existing.id;
  END IF;

  INSERT INTO public.punch_list_items (
    company_id, project_id, title, description, location, floor_or_room,
    priority, severity, due_date, created_by, idempotency_key
  )
  VALUES (
    p_company_id, p_project_id, p_title, p_description, p_location, p_floor_or_room,
    p_priority, p_priority, p_due_date, auth.uid(), p_idempotency_key
  )
  ON CONFLICT (company_id, idempotency_key) DO NOTHING
  RETURNING id INTO v_item_id;
  IF v_item_id IS NULL THEN
    SELECT * INTO v_existing FROM public.punch_list_items
    WHERE company_id = p_company_id AND idempotency_key = p_idempotency_key
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Punch list retry could not be resolved'; END IF;
    IF ROW(v_existing.project_id, v_existing.title, v_existing.description, v_existing.location,
           v_existing.floor_or_room, v_existing.priority, v_existing.due_date)
       IS DISTINCT FROM
       ROW(p_project_id, p_title, p_description, p_location, p_floor_or_room, p_priority, p_due_date) THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different punch list item';
    END IF;
    RETURN v_existing.id;
  END IF;

  INSERT INTO public.offline_sync_logs (
    company_id, project_id, user_id, idempotency_key, entity_type, entity_id, status
  )
  VALUES (
    p_company_id, p_project_id, auth.uid(), p_idempotency_key,
    'punch_list_item', v_item_id, 'Synced'
  )
  ON CONFLICT (user_id, idempotency_key) DO NOTHING;
  RETURN v_item_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_rfi(
  p_rfi_id UUID,
  p_status TEXT,
  p_response TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_rfi public.rfis%ROWTYPE;
  v_allowed BOOLEAN := FALSE;
  v_revision INTEGER;
BEGIN
  SELECT * INTO v_rfi FROM public.rfis WHERE id = p_rfi_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RFI not found'; END IF;
  IF NOT public.has_company_role(v_rfi.company_id, ARRAY['admin', 'project_manager', 'site_engineer']) THEN
    RAISE EXCEPTION 'Insufficient permission to update this RFI' USING ERRCODE = '42501';
  END IF;

  v_allowed :=
    (v_rfi.status = 'Draft' AND p_status = 'Submitted')
    OR (v_rfi.status = 'Submitted' AND p_status = 'Under Review')
    OR (v_rfi.status = 'Under Review' AND p_status = 'Answered')
    OR (v_rfi.status = 'Answered' AND p_status = 'Closed')
    OR (v_rfi.status = 'Closed' AND p_status = 'Reopened')
    OR (v_rfi.status = 'Reopened' AND p_status IN ('Submitted', 'Under Review'));
  IF NOT v_allowed THEN RAISE EXCEPTION 'Invalid RFI status transition'; END IF;

  SELECT COALESCE(MAX(revision_number), 0) + 1 INTO v_revision
  FROM public.rfi_revisions
  WHERE company_id = v_rfi.company_id AND rfi_id = v_rfi.id;
  INSERT INTO public.rfi_revisions (
    company_id, rfi_id, revision_number, question, response, client_visible, revised_by
  )
  VALUES (
    v_rfi.company_id, v_rfi.id, v_revision, v_rfi.question,
    COALESCE(p_response, v_rfi.response), v_rfi.client_visible, auth.uid()
  );
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.rfis
  SET status = p_status,
      response = COALESCE(p_response, response),
      submitted_at = CASE WHEN p_status = 'Submitted' THEN NOW() ELSE submitted_at END,
      responded_at = CASE WHEN p_status = 'Answered' THEN NOW() ELSE responded_at END
  WHERE id = v_rfi.id;
  RETURN v_rfi.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_project_change_order(p_change_order_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.project_change_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.project_change_orders WHERE id = p_change_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Change order not found'; END IF;
  IF NOT public.has_company_role(v_order.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permission to submit this change order' USING ERRCODE = '42501';
  END IF;
  IF v_order.status = 'Submitted' THEN RETURN v_order.id; END IF;
  IF v_order.status <> 'Draft' THEN RAISE EXCEPTION 'Only draft change orders can be submitted'; END IF;
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.project_change_orders
  SET status = 'Submitted', submitted_at = NOW()
  WHERE id = v_order.id;
  RETURN v_order.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.start_project_change_order_review(p_change_order_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.project_change_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order
  FROM public.project_change_orders
  WHERE id = p_change_order_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Change order not found'; END IF;
  IF NOT public.has_company_role(v_order.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permission to review this change order' USING ERRCODE = '42501';
  END IF;
  IF v_order.status = 'Under Review' THEN RETURN v_order.id; END IF;
  IF v_order.status <> 'Submitted' THEN
    RAISE EXCEPTION 'Only submitted change orders can enter review';
  END IF;
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.project_change_orders
  SET status = 'Under Review', reviewed_at = COALESCE(reviewed_at, NOW())
  WHERE id = v_order.id
    AND company_id = v_order.company_id;
  RETURN v_order.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.implement_project_change_order(p_change_order_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.project_change_orders%ROWTYPE;
BEGIN
  SELECT * INTO v_order FROM public.project_change_orders WHERE id = p_change_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Change order not found'; END IF;
  IF NOT public.has_company_role(v_order.company_id, ARRAY['admin', 'project_manager']) THEN
    RAISE EXCEPTION 'Insufficient permission to implement this change order' USING ERRCODE = '42501';
  END IF;
  IF v_order.status = 'Implemented' THEN RETURN v_order.id; END IF;
  IF v_order.status <> 'Approved' OR v_order.applied_at IS NULL THEN
    RAISE EXCEPTION 'Only an approved and applied change order can be implemented';
  END IF;
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.project_change_orders
  SET status = 'Implemented', implemented_at = NOW()
  WHERE id = v_order.id;
  RETURN v_order.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_punch_list_inspection(
  p_item_id UUID,
  p_result TEXT,
  p_notes TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item public.punch_list_items%ROWTYPE;
  v_inspection_id UUID;
BEGIN
  IF p_result NOT IN ('Passed', 'Failed') THEN RAISE EXCEPTION 'Invalid inspection result'; END IF;
  SELECT * INTO v_item FROM public.punch_list_items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Punch list item not found'; END IF;
  IF NOT public.has_company_role(v_item.company_id, ARRAY['admin', 'project_manager', 'site_engineer']) THEN
    RAISE EXCEPTION 'Insufficient permission to inspect this item' USING ERRCODE = '42501';
  END IF;
  IF v_item.status <> 'Ready for Inspection' THEN
    RAISE EXCEPTION 'Item is not ready for inspection';
  END IF;
  INSERT INTO public.punch_list_inspections (
    company_id, punch_list_item_id, inspector_id, result, notes, client_visible
  )
  VALUES (v_item.company_id, v_item.id, auth.uid(), p_result, p_notes, v_item.client_visible)
  RETURNING id INTO v_inspection_id;
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.punch_list_items
  SET status = CASE WHEN p_result = 'Passed' THEN 'Resolved' ELSE 'Reopened' END,
      resolution = CASE WHEN p_result = 'Passed' THEN COALESCE(p_notes, resolution) ELSE NULL END,
      resolved_at = CASE WHEN p_result = 'Passed' THEN NOW() ELSE NULL END
  WHERE id = v_item.id;
  RETURN v_inspection_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_punch_list_item(
  p_item_id UUID,
  p_status TEXT,
  p_resolution TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item public.punch_list_items%ROWTYPE;
  v_allowed BOOLEAN := FALSE;
BEGIN
  SELECT * INTO v_item FROM public.punch_list_items WHERE id = p_item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Punch list item not found'; END IF;
  IF NOT public.has_company_role(v_item.company_id, ARRAY['admin', 'project_manager', 'site_engineer', 'supervisor']) THEN
    RAISE EXCEPTION 'Insufficient permission to update this item' USING ERRCODE = '42501';
  END IF;
  v_allowed :=
    (v_item.status = 'Open' AND p_status = 'Assigned')
    OR (v_item.status = 'Assigned' AND p_status = 'In Progress')
    OR (v_item.status = 'Open' AND p_status = 'In Progress')
    OR (v_item.status = 'In Progress' AND p_status = 'Ready for Inspection')
    OR (v_item.status = 'Reopened' AND p_status IN ('Assigned', 'In Progress'))
    OR (v_item.status = 'Resolved' AND p_status = 'Closed')
    OR (v_item.status = 'Closed' AND p_status = 'Reopened');
  IF NOT v_allowed THEN RAISE EXCEPTION 'Invalid punch list status transition'; END IF;
  PERFORM set_config('buildtrack.workflow_transition', 'on', TRUE);
  UPDATE public.punch_list_items
  SET status = p_status,
      resolution = COALESCE(p_resolution, resolution),
      resolved_at = CASE WHEN p_status = 'Resolved' THEN NOW() ELSE resolved_at END
  WHERE id = v_item.id;
  RETURN v_item.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.snapshot_change_order_revision()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_revision INTEGER;
BEGIN
  IF ROW(OLD.title, OLD.description, OLD.amount_delta, OLD.reason, OLD.original_scope,
         OLD.proposed_scope, OLD.schedule_days, OLD.proposed_completion_date,
         OLD.additional_materials, OLD.additional_labour)
     IS NOT DISTINCT FROM
     ROW(NEW.title, NEW.description, NEW.amount_delta, NEW.reason, NEW.original_scope,
         NEW.proposed_scope, NEW.schedule_days, NEW.proposed_completion_date,
         NEW.additional_materials, NEW.additional_labour) THEN
    RETURN NEW;
  END IF;
  SELECT COALESCE(MAX(revision_number), 0) + 1 INTO v_revision
  FROM public.change_order_revisions
  WHERE company_id = OLD.company_id AND change_order_id = OLD.id;
  INSERT INTO public.change_order_revisions (company_id, change_order_id, revision_number, snapshot, revised_by)
  VALUES (OLD.company_id, OLD.id, v_revision, TO_JSONB(OLD), auth.uid());
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_approved_change_order_edits()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF OLD.status IN ('Approved', 'Implemented')
     AND ROW(OLD.title, OLD.description, OLD.amount_delta, OLD.reason, OLD.original_scope,
             OLD.proposed_scope, OLD.schedule_days, OLD.proposed_completion_date,
             OLD.additional_materials, OLD.additional_labour)
         IS DISTINCT FROM
         ROW(NEW.title, NEW.description, NEW.amount_delta, NEW.reason, NEW.original_scope,
             NEW.proposed_scope, NEW.schedule_days, NEW.proposed_completion_date,
             NEW.additional_materials, NEW.additional_labour) THEN
    RAISE EXCEPTION 'Approved change orders cannot be edited; create a new change order';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_direct_workflow_status_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND current_setting('buildtrack.workflow_transition', TRUE) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Workflow status changes must use the authorized transition function'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_change_order_revision ON public.project_change_orders;
CREATE TRIGGER trg_change_order_revision
AFTER UPDATE ON public.project_change_orders
FOR EACH ROW EXECUTE FUNCTION public.snapshot_change_order_revision();
DROP TRIGGER IF EXISTS trg_prevent_approved_change_order_edits ON public.project_change_orders;
CREATE TRIGGER trg_prevent_approved_change_order_edits
BEFORE UPDATE ON public.project_change_orders
FOR EACH ROW EXECUTE FUNCTION public.prevent_approved_change_order_edits();
DROP TRIGGER IF EXISTS trg_workflow_status_rfis ON public.rfis;
CREATE TRIGGER trg_workflow_status_rfis BEFORE UPDATE ON public.rfis
FOR EACH ROW EXECUTE FUNCTION public.prevent_direct_workflow_status_changes();
DROP TRIGGER IF EXISTS trg_workflow_status_submittals ON public.submittals;
CREATE TRIGGER trg_workflow_status_submittals BEFORE UPDATE ON public.submittals
FOR EACH ROW EXECUTE FUNCTION public.prevent_direct_workflow_status_changes();
DROP TRIGGER IF EXISTS trg_workflow_status_punch_items ON public.punch_list_items;
CREATE TRIGGER trg_workflow_status_punch_items BEFORE UPDATE ON public.punch_list_items
FOR EACH ROW EXECUTE FUNCTION public.prevent_direct_workflow_status_changes();
DROP TRIGGER IF EXISTS trg_workflow_status_change_orders ON public.project_change_orders;
CREATE TRIGGER trg_workflow_status_change_orders BEFORE UPDATE ON public.project_change_orders
FOR EACH ROW EXECUTE FUNCTION public.prevent_direct_workflow_status_changes();

-- Preserve the existing handle_new_user signup trigger.  Client accounts receive
-- a profile only; they are granted project access explicitly by an administrator.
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
  v_full_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    SPLIT_PART(NEW.email, '@', 1)
  );
  v_phone := NULLIF(TRIM(NEW.raw_user_meta_data->>'phone'), '');

  INSERT INTO public.profiles (id, full_name, email, phone)
  VALUES (NEW.id, v_full_name, NEW.email, v_phone)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        email = EXCLUDED.email,
        phone = COALESCE(EXCLUDED.phone, public.profiles.phone);

  IF NEW.raw_user_meta_data->>'account_type' = 'client' THEN
    RETURN NEW;
  END IF;

  v_company_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'company_name'), ''),
    v_full_name || ' Constructions'
  );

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

CREATE OR REPLACE FUNCTION public.assign_worker_to_project(
  p_worker_id UUID,
  p_project_id UUID,
  p_role TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_actor_name TEXT;
  v_worker public.workers%ROWTYPE;
  v_project public.projects%ROWTYPE;
  v_role TEXT;
  v_previous_project_id UUID;
  v_assignment_changed BOOLEAN := FALSE;
  v_rows INTEGER;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_worker
  FROM public.workers
  WHERE id = p_worker_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Worker not found'; END IF;
  IF NOT public.has_company_role(v_worker.company_id, ARRAY['admin', 'project_manager', 'supervisor']) THEN
    RAISE EXCEPTION 'Insufficient permissions to assign workers' USING ERRCODE = '42501';
  END IF;

  v_previous_project_id := v_worker.assigned_project_id;
  v_role := COALESCE(NULLIF(p_role, ''), v_worker.job_role);
  IF p_project_id IS NOT NULL THEN
    SELECT * INTO v_project
    FROM public.projects
    WHERE id = p_project_id
      AND company_id = v_worker.company_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Project not found in the worker company'; END IF;
  END IF;

  IF p_project_id IS NULL THEN
    UPDATE public.worker_assignments
    SET is_current = FALSE, end_date = COALESCE(end_date, CURRENT_DATE)
    WHERE worker_id = v_worker.id AND company_id = v_worker.company_id AND is_current;
    v_assignment_changed := v_previous_project_id IS NOT NULL;
  ELSE
    UPDATE public.worker_assignments
    SET assigned_role = v_role
    WHERE worker_id = v_worker.id
      AND company_id = v_worker.company_id
      AND project_id = p_project_id
      AND is_current;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      UPDATE public.worker_assignments
      SET is_current = FALSE, end_date = COALESCE(end_date, CURRENT_DATE)
      WHERE worker_id = v_worker.id AND company_id = v_worker.company_id AND is_current;
      INSERT INTO public.worker_assignments (
        company_id, worker_id, project_id, assigned_role, start_date, is_current, assigned_by
      )
      VALUES (
        v_worker.company_id, v_worker.id, p_project_id, v_role, CURRENT_DATE, TRUE, v_uid
      );
      v_assignment_changed := TRUE;
    END IF;
  END IF;

  UPDATE public.workers
  SET assigned_project_id = p_project_id, job_role = v_role
  WHERE id = v_worker.id AND company_id = v_worker.company_id;

  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = v_uid;
  IF v_assignment_changed THEN
    INSERT INTO public.audit_logs (
      company_id, actor_id, actor_name, action, module, record_id, record_label,
      previous_values, new_values
    )
    VALUES (
      v_worker.company_id, v_uid, v_actor_name,
      CASE WHEN p_project_id IS NULL THEN 'Worker Unassigned' ELSE 'Worker Assigned' END,
      'Workers', v_worker.id::TEXT, v_worker.full_name,
      jsonb_build_object('assigned_project_id', v_previous_project_id),
      jsonb_build_object('assigned_project_id', p_project_id, 'role', v_role)
    );
    IF p_project_id IS NOT NULL THEN
      INSERT INTO public.notifications (company_id, project_id, type, title, message, link_path)
      VALUES (
        v_worker.company_id, p_project_id, 'Project Assignment',
        'Worker Assigned: ' || v_worker.full_name,
        format('%s (%s) has been assigned to %s.', v_worker.full_name, v_role, v_project.name),
        '/projects/' || p_project_id::TEXT
      );
    END IF;
  END IF;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_worker_with_assignment(
  p_company_id UUID,
  p_worker_id UUID,
  p_worker_code TEXT,
  p_full_name TEXT,
  p_phone TEXT,
  p_email TEXT,
  p_address TEXT,
  p_job_role TEXT,
  p_daily_wage NUMERIC,
  p_assigned_project_id UUID,
  p_joining_date DATE,
  p_employment_status TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_worker public.workers%ROWTYPE;
  v_previous JSONB;
  v_actor_name TEXT;
  v_action TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF NOT public.has_company_role(p_company_id, ARRAY['admin', 'project_manager', 'supervisor']) THEN
    RAISE EXCEPTION 'Insufficient permission to manage workers' USING ERRCODE = '42501';
  END IF;
  IF NULLIF(TRIM(p_full_name), '') IS NULL OR NULLIF(TRIM(p_phone), '') IS NULL OR p_daily_wage < 0 THEN
    RAISE EXCEPTION 'Worker name, phone, and a non-negative wage are required';
  END IF;

  IF p_worker_id IS NULL THEN
    INSERT INTO public.workers (
      company_id, worker_code, full_name, phone, email, address, job_role,
      daily_wage, joining_date, employment_status
    )
    VALUES (
      p_company_id, TRIM(p_worker_code), TRIM(p_full_name), TRIM(p_phone),
      NULLIF(TRIM(p_email), ''), NULLIF(TRIM(p_address), ''), p_job_role,
      p_daily_wage, p_joining_date, p_employment_status
    )
    RETURNING * INTO v_worker;
    v_action := 'Worker Added';
  ELSE
    SELECT * INTO v_worker
    FROM public.workers
    WHERE id = p_worker_id AND company_id = p_company_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Worker not found in this company'; END IF;
    v_previous := TO_JSONB(v_worker);
    UPDATE public.workers
    SET worker_code = TRIM(p_worker_code),
        full_name = TRIM(p_full_name),
        phone = TRIM(p_phone),
        email = NULLIF(TRIM(p_email), ''),
        address = NULLIF(TRIM(p_address), ''),
        job_role = p_job_role,
        daily_wage = p_daily_wage,
        joining_date = p_joining_date,
        employment_status = p_employment_status
    WHERE id = p_worker_id AND company_id = p_company_id
    RETURNING * INTO v_worker;
    v_action := 'Worker Updated';
  END IF;

  PERFORM public.assign_worker_to_project(v_worker.id, p_assigned_project_id, p_job_role);
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label,
    previous_values, new_values
  )
  VALUES (
    p_company_id, auth.uid(), v_actor_name, v_action, 'Workers',
    v_worker.id::TEXT, v_worker.full_name, v_previous,
    jsonb_build_object(
      'worker_code', v_worker.worker_code,
      'full_name', v_worker.full_name,
      'job_role', v_worker.job_role,
      'daily_wage', v_worker.daily_wage,
      'employment_status', v_worker.employment_status,
      'assigned_project_id', p_assigned_project_id
    )
  );
  RETURN v_worker.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.deactivate_worker(p_worker_id UUID, p_company_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_worker public.workers%ROWTYPE;
  v_actor_name TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
  IF NOT public.has_company_role(p_company_id, ARRAY['admin', 'project_manager', 'supervisor']) THEN
    RAISE EXCEPTION 'Insufficient permission to manage workers' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_worker
  FROM public.workers
  WHERE id = p_worker_id AND company_id = p_company_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Worker not found in this company'; END IF;

  UPDATE public.worker_assignments
  SET is_current = FALSE, end_date = COALESCE(end_date, CURRENT_DATE)
  WHERE worker_id = v_worker.id AND company_id = p_company_id AND is_current;
  UPDATE public.workers
  SET employment_status = 'Inactive', assigned_project_id = NULL
  WHERE id = v_worker.id AND company_id = p_company_id;
  SELECT full_name INTO v_actor_name FROM public.profiles WHERE id = auth.uid();
  INSERT INTO public.audit_logs (
    company_id, actor_id, actor_name, action, module, record_id, record_label,
    previous_values, new_values
  )
  VALUES (
    p_company_id, auth.uid(), v_actor_name, 'Worker Deactivated', 'Workers',
    v_worker.id::TEXT, v_worker.full_name,
    jsonb_build_object('employment_status', v_worker.employment_status, 'assigned_project_id', v_worker.assigned_project_id),
    jsonb_build_object('employment_status', 'Inactive', 'assigned_project_id', NULL)
  );
  RETURN TRUE;
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_client_comments ON public.client_comments;
CREATE TRIGGER trg_audit_client_comments AFTER INSERT ON public.client_comments
FOR EACH ROW EXECUTE FUNCTION public.audit_advanced_record('Client Portal');
DROP TRIGGER IF EXISTS trg_audit_client_access ON public.client_project_access;
CREATE TRIGGER trg_audit_client_access AFTER INSERT OR UPDATE OR DELETE ON public.client_project_access
FOR EACH ROW EXECUTE FUNCTION public.audit_advanced_record('Client Access');
DROP TRIGGER IF EXISTS trg_audit_client_approvals ON public.client_approvals;
CREATE TRIGGER trg_audit_client_approvals AFTER INSERT ON public.client_approvals
FOR EACH ROW EXECUTE FUNCTION public.audit_advanced_record('Client Approvals');

REVOKE ALL ON FUNCTION public.submit_submittal_revision(UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_submittal(UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_submittal_review(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_project_change_order(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.client_portal_projects() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.client_registration_enabled() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.grant_client_project_access_by_email(UUID, UUID, TEXT, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_offline_punch_list_item(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_rfi(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_project_change_order(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_project_change_order_review(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.implement_project_change_order(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assign_worker_to_project(UUID, UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_worker_with_assignment(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID, DATE, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.deactivate_worker(UUID, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_punch_list_inspection(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.transition_punch_list_item(UUID, TEXT, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.snapshot_change_order_revision() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_approved_change_order_edits() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.audit_advanced_record() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_advanced_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_punch_list_assignment() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_client_comment_target() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_direct_workflow_status_changes() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_submittal_revision(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.review_submittal(UUID, TEXT, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_submittal_review(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_project_change_order(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.client_portal_projects() TO authenticated;
GRANT EXECUTE ON FUNCTION public.client_registration_enabled() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.grant_client_project_access_by_email(UUID, UUID, TEXT, BOOLEAN, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_offline_punch_list_item(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_rfi(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_project_change_order(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_project_change_order_review(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.implement_project_change_order(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assign_worker_to_project(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_worker_with_assignment(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID, DATE, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.deactivate_worker(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_punch_list_inspection(UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_punch_list_item(UUID, TEXT, TEXT) TO authenticated;

COMMIT;
