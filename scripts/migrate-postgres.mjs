import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.error('[DB-MIGRATE] ERROR: DATABASE_URL is not set.');
  console.error('Set DATABASE_URL to your Supabase PostgreSQL connection URI and re-run.');
  process.exit(1);
}

const isLocal = /localhost|127\.0\.0\.1/i.test(databaseUrl) || process.env.PGSSLMODE === 'disable';

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: isLocal ? undefined : { rejectUnauthorized: false },
});

async function main() {
  const migrationsDir = path.join(process.cwd(), 'db', 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);

  const appliedRes = await pool.query('SELECT version FROM schema_migrations');
  const applied = new Set(appliedRes.rows.map((r) => r.version));

  for (const file of files) {
    const version = file.replace(/\.sql$/, '');
    if (applied.has(version)) {
      console.log(`[DB-MIGRATE] Already applied: ${version}`);
      continue;
    }

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    console.log(`[DB-MIGRATE] Applying: ${version}...`);
    await pool.query(sql);
    await pool.query(
      'INSERT INTO schema_migrations (version, applied_at) VALUES ($1, $2) ON CONFLICT (version) DO NOTHING',
      [version, new Date().toISOString()]
    );
    console.log(`[DB-MIGRATE] Applied: ${version}`);
  }

  const tablesRes = await pool.query(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`
  );
  console.log(`[DB-MIGRATE] Verified ${tablesRes.rows.length} PostgreSQL tables in public schema.`);
}

main()
  .catch((err) => {
    console.error('[DB-MIGRATE] Failed:', err.message);
    process.exit(1);
  })
  .finally(() => pool.end());
