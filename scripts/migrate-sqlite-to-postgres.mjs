import fs from 'fs';
import path from 'path';
import { Database } from 'node-sqlite3-wasm';
import { Pool } from 'pg';

/**
 * Safely copies existing local SQLite data (read-only; NEVER deletes or alters local SQLite)
 * into Supabase PostgreSQL after running migrations.
 */
const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error('[SQLITE-TO-PG] ERROR: DATABASE_URL is not set.');
  process.exit(1);
}

const sqlitePath = process.env.SQLITE_DB_PATH || path.join(process.cwd(), 'data', 'research_platform.sqlite');
if (!fs.existsSync(sqlitePath)) {
  console.error(`[SQLITE-TO-PG] Local SQLite file not found at: ${sqlitePath}`);
  process.exit(1);
}

const TABLES = [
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
];

const isLocal = /localhost|127\.0\.0\.1/i.test(databaseUrl) || process.env.PGSSLMODE === 'disable';
const pool = new Pool({
  connectionString: databaseUrl,
  ssl: isLocal ? undefined : { rejectUnauthorized: false },
});

const sqlite = new Database(sqlitePath, { readOnly: true });

async function main() {
  console.log(`[SQLITE-TO-PG] Reading local SQLite (read-only): ${sqlitePath}`);
  let totalMigrated = 0;

  for (const table of TABLES) {
    let rows = [];
    try {
      rows = sqlite.all(`SELECT * FROM ${table}`);
    } catch {
      console.log(`[SQLITE-TO-PG] Skipping absent local table: ${table}`);
      continue;
    }

    let count = 0;
    for (const row of rows) {
      const cols = Object.keys(row);
      if (cols.length === 0) continue;
      const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
      const conflictCol = cols.includes('id') ? 'id' : cols[0];
      const updates = cols
        .filter((c) => c !== conflictCol)
        .map((c) => `${c} = EXCLUDED.${c}`)
        .join(', ');
      const sql = updates
        ? `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT (${conflictCol}) DO UPDATE SET ${updates}`
        : `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders}) ON CONFLICT (${conflictCol}) DO NOTHING`;

      const values = cols.map((c) => (row[c] === undefined ? null : row[c]));
      await pool.query(sql, values);
      count += 1;
    }

    totalMigrated += count;
    console.log(`[SQLITE-TO-PG] ${table}: ${count} rows migrated`);
  }

  console.log(`[SQLITE-TO-PG] Done! Total rows synced to PostgreSQL: ${totalMigrated}. Local SQLite file preserved untouched.`);
}

main()
  .catch((err) => {
    console.error('[SQLITE-TO-PG] Migration failed:', err.message);
    process.exit(1);
  })
  .finally(async () => {
    sqlite.close();
    await pool.end();
  });
