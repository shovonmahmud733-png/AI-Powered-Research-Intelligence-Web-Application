import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  translateSqliteToPostgresSql,
  loadPostgresMigrationFiles,
  runPostgresMigrations,
  setCustomPgPoolForTests,
  enqueuePostgresWrite,
  flushPostgresWrites,
  checkPostgresHealth,
  buildPostgresPoolConfig,
  MANAGED_TABLES,
} from '../src/lib/db/postgresBridge';
import {
  saveUploadedPdf,
  readUploadedPdf,
  deleteUploadedPdf,
  getUploadStorageStatus,
} from '../src/lib/storage/pdfStorage';
import { db } from '../src/lib/db';
import { signToken } from '../src/lib/auth/session';
import { GET as healthGET } from '../src/app/health/route';
import { GET as paperPdfGET } from '../src/app/api/papers/[id]/pdf/route';

describe('Render Free Tier, Supabase PostgreSQL & Supabase Storage Integration Suite', () => {
  afterEach(() => {
    setCustomPgPoolForTests(null);
    vi.restoreAllMocks();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_STORAGE_BUCKET;
  });

  describe('1. Render Free Tier Blueprint Verification (render.yaml)', () => {
    it('configures plan=free with zero persistent disk and required health/CORS settings', () => {
      const yamlPath = path.join(process.cwd(), 'render.yaml');
      expect(fs.existsSync(yamlPath)).toBe(true);
      const raw = fs.readFileSync(yamlPath, 'utf-8');

      expect(raw).toContain('plan: free');
      expect(raw).not.toContain('plan: starter');
      expect(raw).not.toMatch(/^\s*disk:/m);
      expect(raw).not.toContain('/var/data');
      expect(raw).toContain('startCommand: npm run start:render');
      expect(raw).toContain('healthCheckPath: /health');
      expect(raw).toContain('https://ai-powered-research-intelligence-we.vercel.app');
      expect(raw).toContain('key: DATABASE_URL');
      expect(raw).toContain('key: SUPABASE_URL');
      expect(raw).toContain('key: SUPABASE_SERVICE_ROLE_KEY');
    });
  });

  describe('2. PostgreSQL Schema Migrations & SQL Translator', () => {
    it('loads 001_postgresql_schema and 002_pdf_storage_metadata covering all 24 tables', () => {
      const files = loadPostgresMigrationFiles();
      const versions = files.map((f) => f.version);
      expect(versions).toContain('001_postgresql_schema');
      expect(versions).toContain('002_pdf_storage_metadata');

      const v1 = files.find((f) => f.version === '001_postgresql_schema')!;
      for (const table of MANAGED_TABLES) {
        expect(v1.sql).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
      }

      const v2 = files.find((f) => f.version === '002_pdf_storage_metadata')!;
      expect(v2.sql).toContain('storage_provider');
      expect(v2.sql).toContain('storage_bucket');
      expect(v2.sql).toContain('storage_key');
    });

    it('translates SQLite INSERT OR REPLACE, INSERT OR IGNORE, and ? placeholders to valid PostgreSQL SQL', () => {
      const q1 = translateSqliteToPostgresSql(
        `INSERT OR REPLACE INTO papers (id, project_id, title, payload) VALUES (?, ?, 'What? Yes?', ?)`,
        ['p1', 'proj1', '{}']
      );
      expect(q1.text).toBe(
        `INSERT INTO papers (id, project_id, title, payload) VALUES ($1, $2, 'What? Yes?', $3) ON CONFLICT (id) DO UPDATE SET project_id = EXCLUDED.project_id, title = EXCLUDED.title, payload = EXCLUDED.payload`
      );
      expect(q1.values).toEqual(['p1', 'proj1', '{}']);

      const q2 = translateSqliteToPostgresSql(
        `INSERT OR IGNORE INTO users (id, email) VALUES (?, ?)`,
        ['u1', 'a@b.edu']
      );
      expect(q2.text).toBe('INSERT INTO users (id, email) VALUES ($1, $2) ON CONFLICT DO NOTHING');
    });

    it('enables SSL automatically for Supabase PostgreSQL URLs and disables for localhost', () => {
      const supa = buildPostgresPoolConfig(
        'postgresql://postgres.ref:pw@aws-0-us-east-1.pooler.supabase.com:6543/postgres'
      );
      expect(supa.ssl).toEqual({ rejectUnauthorized: false });

      const local = buildPostgresPoolConfig('postgresql://postgres:pw@localhost:5432/research');
      expect(local.ssl).toBeUndefined();
    });

    it('applies PostgreSQL migrations idempotently, replicates writes, and reports PostgreSQL health', async () => {
      const executed: { text: string; params?: unknown[] }[] = [];
      const appliedVersions = new Set<string>();

      const mockPool = {
        async query(text: string, params?: unknown[]) {
          executed.push({ text, params });
          if (text.includes('SELECT version FROM schema_migrations ORDER BY')) {
            const arr = Array.from(appliedVersions);
            return { rows: arr.length ? [{ version: arr[arr.length - 1] }] : [] };
          }
          if (text.includes('SELECT version FROM schema_migrations')) {
            return { rows: Array.from(appliedVersions).map((v) => ({ version: v })) };
          }
          if (text.includes('INSERT INTO schema_migrations') && params?.[0]) {
            appliedVersions.add(String(params[0]));
          }
          if (text.includes('SELECT 1 AS ok')) {
            return { rows: [{ ok: 1 }] };
          }
          return { rows: [] };
        },
      };

      setCustomPgPoolForTests(mockPool);

      const firstRun = await runPostgresMigrations(mockPool);
      expect(firstRun).toContain('001_postgresql_schema');
      expect(firstRun).toContain('002_pdf_storage_metadata');

      // Second run must be idempotent (0 newly applied)
      const secondRun = await runPostgresMigrations(mockPool);
      expect(secondRun).toEqual([]);

      // Test write-through queue
      enqueuePostgresWrite(
        'INSERT OR REPLACE INTO projects (id, user_id, title) VALUES (?, ?, ?)',
        ['proj_pg_1', 'usr_1', 'Supabase Project']
      );
      await flushPostgresWrites();

      const replicated = executed.find((e) => e.text.includes('ON CONFLICT (id) DO UPDATE'));
      expect(replicated).toBeDefined();
      expect(replicated?.params).toEqual(['proj_pg_1', 'usr_1', 'Supabase Project']);

      const health = await checkPostgresHealth();
      expect(health.connected).toBe(true);
      expect(health.configured).toBe(true);
      expect(health.engine).toBe('PostgreSQL (Supabase)');
      expect(health.writeCount).toBe(1);
      expect(health.lastWriteError).toBeNull();
    });
  });

  describe('3. Persistent Supabase Storage PDF Upload, Retrieval & Isolation', () => {
    it('uploads, retrieves, and deletes PDFs via Supabase Storage REST API with tenant-scoped object keys', async () => {
      process.env.SUPABASE_URL = 'https://demo-ref.supabase.co';
      process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb-service-role-test-key';
      process.env.SUPABASE_STORAGE_BUCKET = 'research-pdfs';

      const status = getUploadStorageStatus();
      expect(status.provider).toBe('supabase');
      expect(status.persistent).toBe(true);
      expect(status.bucket).toBe('research-pdfs');

      const storedBlobs = new Map<string, Uint8Array>();

      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: any, init?: any) => {
        const url = String(input);
        const method = init?.method || 'GET';
        expect(init?.headers?.Authorization).toBe('Bearer sb-service-role-test-key');

        if (method === 'POST' && url.includes('/storage/v1/object/research-pdfs/')) {
          const key = url.split('/storage/v1/object/research-pdfs/')[1];
          storedBlobs.set(key, new Uint8Array(init.body));
          return new Response(JSON.stringify({ Key: key }), { status: 200 });
        }
        if (method === 'GET' && url.includes('/storage/v1/object/authenticated/research-pdfs/')) {
          const key = url.split('/storage/v1/object/authenticated/research-pdfs/')[1];
          const data = storedBlobs.get(key);
          if (!data) return new Response('Not Found', { status: 404 });
          return new Response(Buffer.from(data), {
            status: 200,
            headers: { 'Content-Type': 'application/pdf' },
          });
        }
        if (method === 'DELETE' && url.includes('/storage/v1/object/research-pdfs/')) {
          const key = url.split('/storage/v1/object/research-pdfs/')[1];
          storedBlobs.delete(key);
          return new Response('{}', { status: 200 });
        }
        return new Response('Unhandled', { status: 400 });
      });

      const pdfBytes = Buffer.from('%PDF-1.4\nSupabase Persistent Test PDF\n%%EOF');
      const saveRes = await saveUploadedPdf('paper_sb_01', pdfBytes, {
        userId: 'usr_owner_1',
        projectId: 'proj_private_1',
        fileName: 'manuscript.pdf',
      });

      expect(saveRes.saved).toBe(true);
      expect(saveRes.provider).toBe('supabase');
      expect(saveRes.bucket).toBe('research-pdfs');
      expect(saveRes.key).toBe('usr_owner_1/proj_private_1/paper_sb_01.pdf');

      const loaded = await readUploadedPdf('paper_sb_01', {
        storageProvider: saveRes.provider,
        storageBucket: saveRes.bucket,
        storageKey: saveRes.key,
      });
      expect(loaded?.toString('utf-8')).toContain('Supabase Persistent Test PDF');

      const deleted = await deleteUploadedPdf('paper_sb_01', {
        storageProvider: saveRes.provider,
        storageBucket: saveRes.bucket,
        storageKey: saveRes.key,
      });
      expect(deleted).toBe(true);
      expect(storedBlobs.size).toBe(0);
    });

    it('enforces project ownership isolation on GET /api/papers/[id]/pdf and serves owner PDF', async () => {
      const ownerId = `usr_pdf_owner_${Date.now()}`;
      const intruderId = `usr_pdf_intruder_${Date.now()}`;
      const projId = `proj_pdf_iso_${Date.now()}`;
      const paperId = `paper_pdf_iso_${Date.now()}`;

      db.createUser({
        id: ownerId,
        name: 'PDF Owner',
        email: `${ownerId}@lab.edu`,
        passwordHash: 'hash',
        role: 'USER',
        status: 'active',
        institution: 'Lab',
        fieldOfStudy: 'CS',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      db.createUser({
        id: intruderId,
        name: 'PDF Intruder',
        email: `${intruderId}@lab.edu`,
        passwordHash: 'hash',
        role: 'USER',
        status: 'active',
        institution: 'Other Lab',
        fieldOfStudy: 'CS',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      db.createProject({
        id: projId,
        userId: ownerId,
        title: 'Private PDF Project',
        description: '',
        researchField: 'NLP',
        researchQuestions: [],
        objectives: [],
        tags: [],
        status: 'active',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      const samplePdf = Buffer.from('%PDF-1.4\nPrivate Isolated PDF\n%%EOF');
      const saved = await saveUploadedPdf(paperId, samplePdf, { userId: ownerId, projectId: projId });
      expect(saved.saved).toBe(true);

      db.createPaper({
        id: paperId,
        projectId: projId,
        title: 'Private Manuscript',
        authors: ['Owner'],
        abstract: 'Test',
        publicationYear: 2026,
        journalOrConference: 'Upload',
        url: '',
        citationCount: 0,
        sourceProvider: 'upload',
        sourceId: 'private.pdf',
        references: [],
        retrievalDate: new Date().toISOString(),
        metadataStatus: 'partial',
        retractionStatus: 'clean',
        pdfFileName: 'private.pdf',
        pdfFileSize: samplePdf.length,
        storageProvider: saved.provider,
        storageBucket: saved.bucket,
        storageKey: saved.key,
        storageMimeType: 'application/pdf',
        processingStatus: 'ready',
        createdAt: new Date().toISOString(),
      });

      const intruderToken = signToken({ userId: intruderId, email: `${intruderId}@lab.edu` });
      const deniedRes = await paperPdfGET(
        new Request(`http://localhost:3000/api/papers/${paperId}/pdf`, {
          headers: { Authorization: `Bearer ${intruderToken}` },
        }),
        { params: Promise.resolve({ id: paperId }) }
      );
      expect(deniedRes.status).toBe(403);

      const ownerToken = signToken({ userId: ownerId, email: `${ownerId}@lab.edu` });
      const okRes = await paperPdfGET(
        new Request(`http://localhost:3000/api/papers/${paperId}/pdf`, {
          headers: { Authorization: `Bearer ${ownerToken}` },
        }),
        { params: Promise.resolve({ id: paperId }) }
      );
      expect(okRes.status).toBe(200);
      expect(okRes.headers.get('content-type')).toBe('application/pdf');
      const bodyText = Buffer.from(await okRes.arrayBuffer()).toString('utf-8');
      expect(bodyText).toContain('Private Isolated PDF');

      // Cleanup test records & local file
      await deleteUploadedPdf(paperId, { storageProvider: saved.provider, storageKey: saved.key });
      db.deleteUser(ownerId);
      db.deleteUser(intruderId);
    });

    it('reports accurate health status from GET /health', async () => {
      const res = await healthGET();
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('ok');
      expect(body.database.connected).toBe(true);
      expect(['sqlite', 'postgresql']).toContain(body.database.storageMode);
      expect(['local', 'supabase']).toContain(body.uploads.provider);
    });
  });
});
