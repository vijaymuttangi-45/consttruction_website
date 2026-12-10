-- ============================================================================
-- BUILDTRACK - supabase/seed.sql
-- Standalone SQL reference / manual seeder for an existing company_id.
-- Note: In the live web app, authenticated users can also trigger the
-- idempotent RPC `SELECT public.seed_indian_demo_data('<company_uuid>');`
-- from the Dashboard empty state or Settings page without duplicating data.
-- ============================================================================

-- Example usage after creating a company via registration:
-- SELECT public.seed_indian_demo_data(id) FROM public.companies LIMIT 1;
