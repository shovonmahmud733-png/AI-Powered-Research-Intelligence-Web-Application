import fs from 'fs';
import path from 'path';
import os from 'os';
import { Database } from 'node-sqlite3-wasm';
import {
  isPostgresConfigured,
  enqueuePostgresWrite,
  checkPostgresHealth,
} from './postgresBridge';

const DATA_DIR = path.join(process.cwd(), 'data');
const PRIMARY_DB_PATH = path.join(DATA_DIR, 'research_platform.sqlite');
const FALLBACK_DB_PATH = path.join(os.tmpdir(), 'research_platform.sqlite');

export interface DatabaseHealth {
  connected: boolean;
  engine: string;
  storageMode: 'postgresql' | 'sqlite';
  storagePath: string;
  sqliteProductionFile: boolean;
  latencyMs: number;
  schemaVersion: string;
  postgresConfigured: boolean;
  pendingWrites?: number;
  writeCount?: number;
  lastWriteError?: string | null;
  error?: string;
}

const MIGRATIONS: { version: string; sql: string }[] = [
  {
    version: '001_initial_relational_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'USER' CHECK(role IN ('USER', 'ADMIN')),
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive', 'suspended')),
        institution TEXT NOT NULL DEFAULT '',
        field_of_study TEXT NOT NULL DEFAULT '',
        research_interests TEXT NOT NULL DEFAULT '[]',
        bio TEXT NOT NULL DEFAULT '',
        avatar_url TEXT,
        email_verified INTEGER NOT NULL DEFAULT 0,
        last_login_at TEXT,
        preferences TEXT NOT NULL DEFAULT '{}',
        reset_token TEXT,
        reset_token_expires TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
      CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        research_field TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'active',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects(user_id);
      CREATE INDEX IF NOT EXISTS idx_projects_is_demo ON projects(is_demo);

      CREATE TABLE IF NOT EXISTS papers (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        doi TEXT,
        title TEXT NOT NULL,
        source_provider TEXT NOT NULL DEFAULT 'upload',
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_papers_project_id ON papers(project_id);
      CREATE INDEX IF NOT EXISTS idx_papers_doi ON papers(doi);

      CREATE TABLE IF NOT EXISTS chunks (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        project_id TEXT,
        paper_id TEXT NOT NULL,
        page_number INTEGER NOT NULL DEFAULT 1,
        chunk_index INTEGER NOT NULL DEFAULT 0,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_chunks_paper_id ON chunks(paper_id);
      CREATE INDEX IF NOT EXISTS idx_chunks_project_id ON chunks(project_id);
      CREATE INDEX IF NOT EXISTS idx_chunks_user_id ON chunks(user_id);

      CREATE TABLE IF NOT EXISTS analysis (
        id TEXT PRIMARY KEY,
        paper_id TEXT NOT NULL UNIQUE,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_analysis_paper_id ON analysis(paper_id);

      CREATE TABLE IF NOT EXISTS matrix (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        paper_id TEXT,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_matrix_project_id ON matrix(project_id);
      CREATE INDEX IF NOT EXISTS idx_matrix_paper_id ON matrix(paper_id);

      CREATE TABLE IF NOT EXISTS evidence (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        paper_id TEXT,
        created_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_evidence_project_id ON evidence(project_id);
      CREATE INDEX IF NOT EXISTS idx_evidence_paper_id ON evidence(paper_id);

      CREATE TABLE IF NOT EXISTS contradictions (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_contradictions_project_id ON contradictions(project_id);

      CREATE TABLE IF NOT EXISTS gaps (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_gaps_project_id ON gaps(project_id);

      CREATE TABLE IF NOT EXISTS memory (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_memory_project_id ON memory(project_id);

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_notes_project_id ON notes(project_id);

      CREATE TABLE IF NOT EXISTS experiments (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_experiments_project_id ON experiments(project_id);

      CREATE TABLE IF NOT EXISTS systematic_review (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        paper_id TEXT NOT NULL,
        payload TEXT NOT NULL,
        UNIQUE(project_id, paper_id)
      );
      CREATE INDEX IF NOT EXISTS idx_sr_project_id ON systematic_review(project_id);

      CREATE TABLE IF NOT EXISTS chat_sessions (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        paper_id TEXT,
        updated_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_chat_sessions_project_id ON chat_sessions(project_id);

      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        project_id TEXT,
        created_at TEXT NOT NULL,
        payload TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_chat_messages_session_id ON chat_messages(session_id);

      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        project_id TEXT,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        details TEXT,
        metadata TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_activity_user_created ON activity_logs(user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL,
        actor_email TEXT NOT NULL,
        actor_name TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        target_label TEXT,
        metadata TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_logs(action);

      CREATE TABLE IF NOT EXISTS ai_request_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        project_id TEXT,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        task TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('success', 'error')),
        error_code TEXT,
        error_message TEXT,
        latency_ms INTEGER NOT NULL DEFAULT 0,
        prompt_tokens INTEGER,
        completion_tokens INTEGER,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ai_logs_created ON ai_request_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_ai_logs_status ON ai_request_logs(status);

      CREATE TABLE IF NOT EXISTS system_error_logs (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        endpoint TEXT NOT NULL,
        message TEXT NOT NULL,
        user_id TEXT,
        metadata TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_sys_errors_created ON system_error_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_sys_errors_category ON system_error_logs(category);

      CREATE TABLE IF NOT EXISTS paper_collections (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        project_id TEXT,
        name TEXT NOT NULL,
        description TEXT DEFAULT '',
        color TEXT DEFAULT 'blue',
        paper_ids TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_collections_user_id ON paper_collections(user_id);

      CREATE TABLE IF NOT EXISTS saved_papers (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        paper_id TEXT NOT NULL,
        project_id TEXT NOT NULL,
        notes TEXT DEFAULT '',
        tags TEXT NOT NULL DEFAULT '[]',
        saved_at TEXT NOT NULL,
        UNIQUE(user_id, paper_id)
      );
      CREATE INDEX IF NOT EXISTS idx_saved_papers_user_id ON saved_papers(user_id);

      CREATE TABLE IF NOT EXISTS content_reports (
        id TEXT PRIMARY KEY,
        reporter_id TEXT NOT NULL,
        reporter_email TEXT,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        target_title TEXT,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        moderator_note TEXT,
        resolved_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_reports_status ON content_reports(status);

      CREATE TABLE IF NOT EXISTS platform_settings (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'info',
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        read INTEGER NOT NULL DEFAULT 0,
        link_sub_view TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_notifications_user ON user_notifications(user_id, created_at DESC);
    `,
  },
  {
    version: '002_pdf_storage_metadata',
    sql: `
      ALTER TABLE papers ADD COLUMN storage_provider TEXT;
      ALTER TABLE papers ADD COLUMN storage_bucket TEXT;
      ALTER TABLE papers ADD COLUMN storage_key TEXT;
      ALTER TABLE papers ADD COLUMN storage_mime_type TEXT;
      CREATE INDEX IF NOT EXISTS idx_papers_storage_key ON papers(storage_key);
    `,
  },
];

interface SqliteSingleton {
  conn: Database;
  storagePath: string;
}

const globalForSqlite = globalThis as unknown as {
  __rpSqlite?: SqliteSingleton;
};

function resolveDbPath(): string {
  // When Supabase/PostgreSQL DATABASE_URL is configured, run in-memory cache ONLY (no SQLite disk file!)
  if (isPostgresConfigured()) {
    return ':memory:';
  }

  // Custom override via env variable (useful for tests or local dev)
  if (process.env.SQLITE_DB_PATH) {
    const dir = path.dirname(process.env.SQLITE_DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return process.env.SQLITE_DB_PATH;
  }

  // Try workspace data directory first
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    // Verify writability
    const probe = path.join(DATA_DIR, '.write_probe');
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return PRIMARY_DB_PATH;
  } catch {
    // Fallback to OS temp directory (serverless / read-only container root)
    try {
      const probe = path.join(os.tmpdir(), '.rp_write_probe');
      fs.writeFileSync(probe, 'ok');
      fs.unlinkSync(probe);
      return FALLBACK_DB_PATH;
    } catch {
      return ':memory:';
    }
  }
}

export function getSqliteConnection(): SqliteSingleton {
  if (globalForSqlite.__rpSqlite) {
    return globalForSqlite.__rpSqlite;
  }

  const storagePath = resolveDbPath();
  const conn = new Database(storagePath);

  // Configure SQLite reliability pragmas
  conn.exec('PRAGMA foreign_keys = ON;');
  conn.exec('PRAGMA busy_timeout = 5000;');
  if (storagePath !== ':memory:') {
    try {
      conn.exec('PRAGMA journal_mode = WAL;');
    } catch {
      // Fallback to default journal mode if WAL is unsupported on the filesystem
    }
  }

  // Run idempotent versioned schema migrations
  conn.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = conn.all('SELECT version FROM schema_migrations') as { version: string }[];
  const appliedSet = new Set(appliedRows.map((r) => r.version));

  for (const migration of MIGRATIONS) {
    if (!appliedSet.has(migration.version)) {
      conn.exec('BEGIN TRANSACTION;');
      try {
        conn.exec(migration.sql);
        conn.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [
          migration.version,
          new Date().toISOString(),
        ]);
        conn.exec('COMMIT;');
      } catch (err) {
        conn.exec('ROLLBACK;');
        throw err;
      }
    }
  }

  // Wrap conn.run so every DML mutation automatically replicates to Supabase PostgreSQL when DATABASE_URL is set
  const rawRun = conn.run.bind(conn);
  (conn as any).run = (sql: string, params?: any) => {
    const result = rawRun(sql, params);
    if (isPostgresConfigured()) {
      const paramArray = Array.isArray(params) ? params : params !== undefined ? [params] : [];
      enqueuePostgresWrite(sql, paramArray);
    }
    return result;
  };

  globalForSqlite.__rpSqlite = { conn, storagePath };
  return globalForSqlite.__rpSqlite;
}

export function resetSqliteSingletonForTests() {
  if (globalForSqlite.__rpSqlite) {
    try {
      globalForSqlite.__rpSqlite.conn.close();
    } catch {
      // ignore close errors
    }
    delete globalForSqlite.__rpSqlite;
  }
}

export function checkSqliteHealth(): DatabaseHealth {
  const start = Date.now();
  const pgConfigured = isPostgresConfigured();
  try {
    const { conn, storagePath } = getSqliteConnection();
    conn.get('SELECT 1 AS ok');
    const latest = conn.get(
      'SELECT version FROM schema_migrations ORDER BY applied_at DESC LIMIT 1'
    ) as { version?: string } | null;

    return {
      connected: true,
      engine: pgConfigured
        ? 'PostgreSQL (Supabase) + In-Memory Query Cache'
        : 'SQLite Relational Engine (node-sqlite3-wasm)',
      storageMode: pgConfigured ? 'postgresql' : 'sqlite',
      storagePath: pgConfigured ? 'Supabase PostgreSQL (DATABASE_URL)' : storagePath,
      sqliteProductionFile: !pgConfigured && storagePath !== ':memory:',
      latencyMs: Date.now() - start,
      schemaVersion: latest?.version || '002_pdf_storage_metadata',
      postgresConfigured: pgConfigured,
    };
  } catch (err: any) {
    return {
      connected: false,
      engine: pgConfigured
        ? 'PostgreSQL (Supabase)'
        : 'SQLite Relational Engine (node-sqlite3-wasm)',
      storageMode: pgConfigured ? 'postgresql' : 'sqlite',
      storagePath: 'unknown',
      sqliteProductionFile: false,
      latencyMs: Date.now() - start,
      schemaVersion: 'unknown',
      postgresConfigured: pgConfigured,
      error: err?.message || 'Database connectivity check failed',
    };
  }
}

export async function checkDatabaseHealthAsync(): Promise<DatabaseHealth> {
  if (isPostgresConfigured()) {
    const pgHealth = await checkPostgresHealth();
    return {
      connected: pgHealth.connected,
      engine: pgHealth.engine,
      storageMode: 'postgresql',
      storagePath: 'Supabase PostgreSQL (DATABASE_URL)',
      sqliteProductionFile: false,
      latencyMs: pgHealth.latencyMs,
      schemaVersion: pgHealth.schemaVersion,
      postgresConfigured: true,
      pendingWrites: pgHealth.pendingWrites,
      writeCount: pgHealth.writeCount,
      lastWriteError: pgHealth.lastWriteError,
      error: pgHealth.error,
    };
  }
  return checkSqliteHealth();
}
