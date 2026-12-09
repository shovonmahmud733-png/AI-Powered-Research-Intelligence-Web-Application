import fs from 'fs';
import path from 'path';
import { Pool, PoolConfig } from 'pg';

export const MANAGED_TABLES = [
  'users',
  'projects',
  'papers',
  'chunks',
  'analysis',
  'matrix',
  'evidence',
  'contradictions',
  'gaps',
  'memory',
  'notes',
  'experiments',
  'systematic_review',
  'chat_sessions',
  'chat_messages',
  'activity_logs',
  'audit_logs',
  'ai_request_logs',
  'system_error_logs',
  'paper_collections',
  'saved_papers',
  'content_reports',
  'platform_settings',
  'user_notifications',
] as const;

export interface PgQueryable {
  query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }>;
}

export interface PostgresHealthStatus {
  connected: boolean;
  configured: boolean;
  engine: string;
  latencyMs: number;
  schemaVersion: string;
  pendingWrites: number;
  writeCount: number;
  lastWriteError: string | null;
  error?: string;
}

interface PostgresBridgeState {
  pool: PgQueryable | null;
  customPool: PgQueryable | null;
  hydrated: boolean;
  hydratingPromise: Promise<void> | null;
  suppressReplication: boolean;
  writeQueue: Promise<void>;
  pendingWrites: number;
  writeCount: number;
  lastWriteError: string | null;
}

const globalForPg = globalThis as unknown as {
  __rpPgBridge?: PostgresBridgeState;
};

function getState(): PostgresBridgeState {
  if (!globalForPg.__rpPgBridge) {
    globalForPg.__rpPgBridge = {
      pool: null,
      customPool: null,
      hydrated: false,
      hydratingPromise: null,
      suppressReplication: false,
      writeQueue: Promise.resolve(),
      pendingWrites: 0,
      writeCount: 0,
      lastWriteError: null,
    };
  }
  return globalForPg.__rpPgBridge;
}

export function isPostgresConfigured(): boolean {
  const state = getState();
  if (state.customPool) return true;
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0);
}

export function buildPostgresPoolConfig(connectionString: string): PoolConfig {
  const isLocal =
    /localhost|127\.0\.0\.1/i.test(connectionString) ||
    process.env.PGSSLMODE === 'disable';

  return {
    connectionString,
    max: 5, // Friendly for Supabase Free Pooler connection limits
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
  };
}

export function getPostgresPool(): PgQueryable | null {
  const state = getState();
  if (state.customPool) return state.customPool;
  const url = process.env.DATABASE_URL?.trim();
  if (!url) return null;

  if (!state.pool) {
    state.pool = new Pool(buildPostgresPoolConfig(url));
  }
  return state.pool;
}

export function setCustomPgPoolForTests(pool: PgQueryable | null) {
  const state = getState();
  state.customPool = pool;
  state.hydrated = false;
  state.hydratingPromise = null;
  state.writeQueue = Promise.resolve();
  state.pendingWrites = 0;
  state.writeCount = 0;
  state.lastWriteError = null;
}

/**
 * Replaces SQLite positional `?` placeholders with PostgreSQL `$1, $2, ...`
 * while safely ignoring `?` inside single-quoted string literals.
 */
function replacePositionalPlaceholders(sql: string): string {
  let index = 0;
  let inSingleQuote = false;
  let out = '';

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      // Handle escaped single quotes ''
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
        continue;
      }
      inSingleQuote = !inSingleQuote;
      out += ch;
    } else if (ch === '?' && !inSingleQuote) {
      index += 1;
      out += `$${index}`;
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Translates SQLite-flavored DML queries produced by DatabaseService into
 * valid, parameterized PostgreSQL queries.
 */
export function translateSqliteToPostgresSql(
  rawSql: string,
  params: unknown[] = []
): { text: string; values: unknown[] } {
  let sql = rawSql.trim();

  // Strip trailing semicolon for consistent rewriting
  if (sql.endsWith(';')) {
    sql = sql.slice(0, -1).trim();
  }

  // Handle INSERT OR REPLACE INTO table (col1, col2, ...) VALUES (...)
  const replaceMatch = sql.match(
    /^INSERT\s+OR\s+REPLACE\s+INTO\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]+)\)\s*VALUES\s*\(([\s\S]+)\)$/i
  );
  if (replaceMatch) {
    const table = replaceMatch[1];
    const cols = replaceMatch[2]
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const valuesExpr = replaceMatch[3];
    const conflictTarget = cols.includes('id') ? 'id' : cols[0];
    const updateCols = cols.filter((c) => c !== conflictTarget);

    const conflictClause =
      updateCols.length > 0
        ? `ON CONFLICT (${conflictTarget}) DO UPDATE SET ${updateCols
            .map((c) => `${c} = EXCLUDED.${c}`)
            .join(', ')}`
        : `ON CONFLICT (${conflictTarget}) DO NOTHING`;

    sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${valuesExpr}) ${conflictClause}`;
  } else if (/^INSERT\s+OR\s+IGNORE\s+INTO\s+/i.test(sql)) {
    sql = sql.replace(/^INSERT\s+OR\s+IGNORE\s+INTO\s+/i, 'INSERT INTO ') + ' ON CONFLICT DO NOTHING';
  }

  // Normalize SQLite COLLATE NOCASE comparisons if present
  sql = sql.replace(/\s+COLLATE\s+NOCASE/gi, '');

  const text = replacePositionalPlaceholders(sql);
  return { text, values: params };
}

/**
 * Returns sorted SQL migration files from db/migrations/*.sql
 */
export function loadPostgresMigrationFiles(): { version: string; sql: string }[] {
  const migrationsDir = path.join(process.cwd(), 'db', 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    return [];
  }
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  return files.map((file) => ({
    version: file.replace(/\.sql$/, ''),
    sql: fs.readFileSync(path.join(migrationsDir, file), 'utf-8'),
  }));
}

export async function runPostgresMigrations(pool?: PgQueryable | null): Promise<string[]> {
  const targetPool = pool ?? getPostgresPool();
  if (!targetPool) return [];

  await targetPool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);

  const appliedRes = await targetPool.query('SELECT version FROM schema_migrations');
  const applied = new Set((appliedRes.rows || []).map((r: any) => String(r.version)));

  const migrations = loadPostgresMigrationFiles();
  const newlyApplied: string[] = [];

  for (const mig of migrations) {
    if (applied.has(mig.version)) continue;
    await targetPool.query(mig.sql);
    await targetPool.query(
      'INSERT INTO schema_migrations (version, applied_at) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING',
      [mig.version, new Date().toISOString()]
    );
    newlyApplied.push(mig.version);
  }

  return newlyApplied;
}

export function isMutationSql(sql: string): boolean {
  const trimmed = sql.trim().toUpperCase();
  return (
    trimmed.startsWith('INSERT') ||
    trimmed.startsWith('UPDATE') ||
    trimmed.startsWith('DELETE')
  );
}

export function enqueuePostgresWrite(sql: string, params: unknown[] = []): void {
  const state = getState();
  if (state.suppressReplication || !isPostgresConfigured() || !isMutationSql(sql)) {
    return;
  }

  const pool = getPostgresPool();
  if (!pool) return;

  const translated = translateSqliteToPostgresSql(sql, params);
  state.pendingWrites += 1;

  state.writeQueue = state.writeQueue
    .then(async () => {
      try {
        await pool.query(translated.text, translated.values);
        state.writeCount += 1;
        state.lastWriteError = null;
      } catch (err: any) {
        state.lastWriteError = err?.message || 'PostgreSQL write replication error';
        console.error('[POSTGRES-BRIDGE] Write error:', state.lastWriteError);
      } finally {
        state.pendingWrites = Math.max(0, state.pendingWrites - 1);
      }
    });
}

export async function flushPostgresWrites(): Promise<void> {
  const state = getState();
  await state.writeQueue;
}

export function setReplicationSuppressed(suppressed: boolean) {
  getState().suppressReplication = suppressed;
}

export function isPostgresHydrated(): boolean {
  return getState().hydrated;
}

/**
 * Hydrates all 24 managed tables from Supabase PostgreSQL into the in-memory query cache.
 * Returns true if existing PostgreSQL data was loaded, false if PostgreSQL is empty (needs initial seed).
 */
export async function hydrateSqliteCacheFromPostgres(sqliteConn: {
  run: (sql: string, params?: unknown[]) => unknown;
  exec: (sql: string) => unknown;
}): Promise<boolean> {
  const state = getState();
  if (!isPostgresConfigured()) {
    return false;
  }
  if (state.hydrated) {
    return true;
  }
  if (state.hydratingPromise) {
    await state.hydratingPromise;
    return state.hydrated;
  }

  let hasExistingData = false;
  state.hydratingPromise = (async () => {
    const pool = getPostgresPool();
    if (!pool) return;

    await runPostgresMigrations(pool);

    const userCountRes = await pool.query('SELECT COUNT(*)::int AS cnt FROM users');
    const userCount = Number(userCountRes.rows?.[0]?.cnt || 0);
    hasExistingData = userCount > 0;

    if (hasExistingData) {
      state.suppressReplication = true;
      try {
        sqliteConn.exec('BEGIN TRANSACTION;');
        for (const table of MANAGED_TABLES) {
          const res = await pool.query(`SELECT * FROM ${table}`);
          const rows = res.rows || [];
          sqliteConn.run(`DELETE FROM ${table}`);
          for (const row of rows) {
            const cols = Object.keys(row);
            if (cols.length === 0) continue;
            const placeholders = cols.map(() => '?').join(', ');
            const values = cols.map((c) => {
              const val = row[c];
              if (val === undefined) return null;
              if (typeof val === 'boolean') return val ? 1 : 0;
              return val;
            });
            sqliteConn.run(
              `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
              values
            );
          }
        }
        sqliteConn.exec('COMMIT;');
      } catch (err) {
        try {
          sqliteConn.exec('ROLLBACK;');
        } catch {
          // ignore rollback error
        }
        throw err;
      } finally {
        state.suppressReplication = false;
      }
    }

    state.hydrated = true;
  })();

  try {
    await state.hydratingPromise;
  } finally {
    state.hydratingPromise = null;
  }

  return hasExistingData;
}

export async function checkPostgresHealth(): Promise<PostgresHealthStatus> {
  const state = getState();
  const configured = isPostgresConfigured();
  if (!configured) {
    return {
      connected: false,
      configured: false,
      engine: 'PostgreSQL (Not Configured)',
      latencyMs: 0,
      schemaVersion: 'unconfigured',
      pendingWrites: 0,
      writeCount: 0,
      lastWriteError: null,
    };
  }

  const start = Date.now();
  try {
    const pool = getPostgresPool();
    if (!pool) throw new Error('PostgreSQL pool could not be initialized');

    await pool.query('SELECT 1 AS ok');
    let schemaVersion = '001_postgresql_schema';
    try {
      const latest = await pool.query(
        'SELECT version FROM schema_migrations ORDER BY applied_at DESC LIMIT 1'
      );
      if (latest.rows?.[0]?.version) {
        schemaVersion = String(latest.rows[0].version);
      }
    } catch {
      // schema_migrations may not be created before first migration
    }

    return {
      connected: true,
      configured: true,
      engine: 'PostgreSQL (Supabase)',
      latencyMs: Date.now() - start,
      schemaVersion,
      pendingWrites: state.pendingWrites,
      writeCount: state.writeCount,
      lastWriteError: state.lastWriteError,
    };
  } catch (err: any) {
    return {
      connected: false,
      configured: true,
      engine: 'PostgreSQL (Supabase)',
      latencyMs: Date.now() - start,
      schemaVersion: 'error',
      pendingWrites: state.pendingWrites,
      writeCount: state.writeCount,
      lastWriteError: state.lastWriteError,
      error: err?.message || 'PostgreSQL connectivity check failed',
    };
  }
}
