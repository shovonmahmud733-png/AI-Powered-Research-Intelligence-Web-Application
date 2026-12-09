-- =============================================================================
-- Research Intelligence Platform — PostgreSQL Migration (v002)
-- Adds persistent object storage metadata columns to papers for Supabase Storage
-- =============================================================================

ALTER TABLE papers ADD COLUMN IF NOT EXISTS storage_provider TEXT;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS storage_bucket TEXT;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS storage_key TEXT;
ALTER TABLE papers ADD COLUMN IF NOT EXISTS storage_mime_type TEXT;

CREATE INDEX IF NOT EXISTS idx_papers_storage_key ON papers (storage_key);
