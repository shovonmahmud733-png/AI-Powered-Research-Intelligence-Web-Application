-- =============================================================================
-- Research Intelligence Platform — Production PostgreSQL Schema Migration (v1)
-- Compatible with PostgreSQL 15+ (optional pgvector extension for dense search)
-- =============================================================================

-- Optional: uncomment when pgvector is installed on your PostgreSQL host
-- CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(128) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN')),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  institution VARCHAR(255) NOT NULL DEFAULT '',
  field_of_study VARCHAR(255) NOT NULL DEFAULT '',
  research_interests JSONB NOT NULL DEFAULT '[]'::jsonb,
  bio TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ,
  preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
  reset_token TEXT,
  reset_token_expires TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);

CREATE TABLE IF NOT EXISTS research_projects (
  id VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(500) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  research_field VARCHAR(255) NOT NULL DEFAULT '',
  research_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON research_projects (user_id);

CREATE TABLE IF NOT EXISTS papers (
  id VARCHAR(128) PRIMARY KEY,
  project_id VARCHAR(128) NOT NULL REFERENCES research_projects(id) ON DELETE CASCADE,
  doi VARCHAR(255),
  title TEXT NOT NULL,
  authors JSONB NOT NULL DEFAULT '[]'::jsonb,
  abstract TEXT NOT NULL DEFAULT '',
  publication_year INT NOT NULL DEFAULT 2025,
  journal_or_conference TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '',
  open_access_url TEXT,
  citation_count INT NOT NULL DEFAULT 0,
  source_provider VARCHAR(50) NOT NULL DEFAULT 'upload',
  source_id VARCHAR(255) NOT NULL DEFAULT '',
  references_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  retrieval_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata_status VARCHAR(32) NOT NULL DEFAULT 'partial',
  retraction_status VARCHAR(32) NOT NULL DEFAULT 'clean',
  retraction_details TEXT,
  pdf_file_name TEXT,
  pdf_file_size BIGINT,
  processing_status VARCHAR(32) NOT NULL DEFAULT 'ready',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_papers_project_id ON papers (project_id);
CREATE INDEX IF NOT EXISTS idx_papers_doi ON papers (LOWER(doi));

CREATE TABLE IF NOT EXISTS document_chunks (
  id VARCHAR(160) PRIMARY KEY,
  user_id VARCHAR(128),
  project_id VARCHAR(128) REFERENCES research_projects(id) ON DELETE CASCADE,
  paper_id VARCHAR(128) NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  document_id VARCHAR(160),
  page_number INT NOT NULL DEFAULT 1,
  section_name VARCHAR(255) NOT NULL DEFAULT 'General',
  chunk_index INT NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  source_filename TEXT,
  doi VARCHAR(255),
  embedding JSONB
);

CREATE INDEX IF NOT EXISTS idx_chunks_paper_id ON document_chunks (paper_id);
CREATE INDEX IF NOT EXISTS idx_chunks_project_id ON document_chunks (project_id);

CREATE TABLE IF NOT EXISTS paper_collections (
  id VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id VARCHAR(128) REFERENCES research_projects(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  color VARCHAR(32) DEFAULT 'blue',
  paper_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collections_user_id ON paper_collections (user_id);

CREATE TABLE IF NOT EXISTS saved_papers (
  id VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  paper_id VARCHAR(128) NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  project_id VARCHAR(128) NOT NULL REFERENCES research_projects(id) ON DELETE CASCADE,
  notes TEXT DEFAULT '',
  tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, paper_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_papers_user_id ON saved_papers (user_id);

CREATE TABLE IF NOT EXISTS activity_logs (
  id VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id VARCHAR(128),
  type VARCHAR(64) NOT NULL,
  title VARCHAR(500) NOT NULL,
  details TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_user_created ON activity_logs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(128) PRIMARY KEY,
  actor_id VARCHAR(128) NOT NULL,
  actor_email VARCHAR(255) NOT NULL,
  actor_name VARCHAR(255) NOT NULL,
  action VARCHAR(64) NOT NULL,
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(128) NOT NULL,
  target_label TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs (action);

CREATE TABLE IF NOT EXISTS ai_request_logs (
  id VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(128),
  project_id VARCHAR(128),
  provider VARCHAR(128) NOT NULL,
  model VARCHAR(128) NOT NULL,
  task VARCHAR(64) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('success', 'error')),
  error_code VARCHAR(64),
  error_message TEXT,
  latency_ms INT NOT NULL DEFAULT 0,
  prompt_tokens INT,
  completion_tokens INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_logs_created ON ai_request_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_logs_status ON ai_request_logs (status);

CREATE TABLE IF NOT EXISTS system_error_logs (
  id VARCHAR(128) PRIMARY KEY,
  category VARCHAR(64) NOT NULL,
  endpoint VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  user_id VARCHAR(128),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sys_errors_created ON system_error_logs (created_at DESC);

CREATE TABLE IF NOT EXISTS content_reports (
  id VARCHAR(128) PRIMARY KEY,
  reporter_id VARCHAR(128) NOT NULL,
  reporter_email VARCHAR(255),
  target_type VARCHAR(32) NOT NULL,
  target_id VARCHAR(128) NOT NULL,
  target_title TEXT,
  reason TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'open',
  moderator_note TEXT,
  resolved_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_settings (
  id VARCHAR(64) PRIMARY KEY,
  platform_name VARCHAR(255) NOT NULL DEFAULT 'Research Intelligence OS',
  allow_registration BOOLEAN NOT NULL DEFAULT TRUE,
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  require_email_verification BOOLEAN NOT NULL DEFAULT FALSE,
  max_upload_size_mb INT NOT NULL DEFAULT 25,
  default_ai_assistance BOOLEAN NOT NULL DEFAULT TRUE,
  notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  announcement_banner TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by VARCHAR(128)
);

CREATE TABLE IF NOT EXISTS user_notifications (
  id VARCHAR(128) PRIMARY KEY,
  user_id VARCHAR(128) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(32) NOT NULL DEFAULT 'info',
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  link_sub_view VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON user_notifications (user_id, created_at DESC);
