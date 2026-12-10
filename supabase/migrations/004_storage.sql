-- ============================================================================
-- BUILDTRACK - Migration 004: Supabase Storage Buckets & Policies
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('profile-images', 'profile-images', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('project-images', 'project-images', FALSE, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('material-images', 'material-images', FALSE, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('expense-receipts', 'expense-receipts', FALSE, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('project-documents', 'project-documents', FALSE, 20971520, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv']),
  ('site-photos', 'site-photos', FALSE, 10485760, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS Policies: files are stored under <company_id>/<record_or_uuid>/<filename>
DROP POLICY IF EXISTS bt_storage_select ON storage.objects;
CREATE POLICY bt_storage_select ON storage.objects
FOR SELECT TO authenticated
USING (
  bucket_id IN ('profile-images', 'project-images', 'material-images', 'expense-receipts', 'project-documents', 'site-photos')
  AND (
    (storage.foldername(name))[1] = auth.uid()::TEXT
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
        AND cm.is_active = TRUE
        AND cm.company_id::TEXT = (storage.foldername(name))[1]
    )
  )
);

DROP POLICY IF EXISTS bt_storage_insert ON storage.objects;
CREATE POLICY bt_storage_insert ON storage.objects
FOR INSERT TO authenticated
WITH CHECK (
  bucket_id IN ('profile-images', 'project-images', 'material-images', 'expense-receipts', 'project-documents', 'site-photos')
  AND (
    (storage.foldername(name))[1] = auth.uid()::TEXT
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
        AND cm.is_active = TRUE
        AND cm.company_id::TEXT = (storage.foldername(name))[1]
    )
  )
);

DROP POLICY IF EXISTS bt_storage_delete ON storage.objects;
CREATE POLICY bt_storage_delete ON storage.objects
FOR DELETE TO authenticated
USING (
  bucket_id IN ('profile-images', 'project-images', 'material-images', 'expense-receipts', 'project-documents', 'site-photos')
  AND (
    (storage.foldername(name))[1] = auth.uid()::TEXT
    OR EXISTS (
      SELECT 1 FROM public.company_members cm
      WHERE cm.user_id = auth.uid()
        AND cm.is_active = TRUE
        AND cm.role IN ('admin', 'project_manager', 'site_engineer')
        AND cm.company_id::TEXT = (storage.foldername(name))[1]
    )
  )
);
