import fs from 'fs';
import path from 'path';
import {
  User,
  UserRole,
  UserStatus,
  ResearchProject,
  Paper,
  DocumentChunk,
  StructuredPaperAnalysis,
  LiteratureMatrixRow,
  Evidence,
  Contradiction,
  ResearchGap,
  ResearchMemoryItem,
  ResearchNote,
  MLExperiment,
  SystematicReviewItem,
  ChatSession,
  ChatMessage,
  ActivityLog,
  ActivityEventType,
  AuditLog,
  AuditActionType,
  AIRequestLog,
  SystemErrorLog,
  PaperCollection,
  SavedPaperRecord,
  ContentReport,
  PlatformSettings,
  UserNotification,
} from './types';
import { normalizeExtractedText } from '../pdf/parser';
import {
  initialUsers,
  initialProjects,
  initialPapers,
  initialChunks,
  initialAnalysis,
  initialMatrix,
  initialEvidence,
  initialContradictions,
  initialGaps,
  initialMemory,
  initialNotes,
  initialExperiments,
  initialSystematicReview,
  initialChatSessions,
  initialChatMessages,
  DEMO_ADMIN_ID,
} from './seedData';
import {
  getSqliteConnection,
  checkSqliteHealth,
  checkDatabaseHealthAsync,
  DatabaseHealth,
} from './sqliteEngine';
import {
  isPostgresConfigured,
  hydrateSqliteCacheFromPostgres,
  flushPostgresWrites,
} from './postgresBridge';

const DEFAULT_SETTINGS_ID = 'singleton_platform_settings';

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToUser(row: any): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: (row.role === 'ADMIN' ? 'ADMIN' : 'USER') as UserRole,
    status: (['active', 'inactive', 'suspended'].includes(row.status) ? row.status : 'active') as UserStatus,
    institution: row.institution || '',
    fieldOfStudy: row.field_of_study || '',
    researchInterests: safeParseJson<string[]>(row.research_interests, []),
    bio: row.bio || '',
    avatarUrl: row.avatar_url || undefined,
    emailVerified: Boolean(row.email_verified),
    lastLoginAt: row.last_login_at || undefined,
    preferences: safeParseJson(row.preferences, {}),
    resetToken: row.reset_token || undefined,
    resetTokenExpires: row.reset_token_expires || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

class DatabaseService {
  private seeded = false;

  private get conn() {
    const { conn } = getSqliteConnection();
    if (!this.seeded) {
      this.seeded = true;
      this.ensureSeeded(conn);
    }
    return conn;
  }

  private ensureSeeded(conn: ReturnType<typeof getSqliteConnection>['conn']) {
    const userCountRow = conn.get('SELECT COUNT(*) AS cnt FROM users') as { cnt: number };
    const projectCountRow = conn.get('SELECT COUNT(*) AS cnt FROM projects') as { cnt: number };

    if ((userCountRow?.cnt || 0) === 0 || (projectCountRow?.cnt || 0) === 0) {
      // Optionally import legacy data from data/db.json if present on first SQLite bootstrap
      let legacyData: any = null;
      const legacyJsonPath = path.join(process.cwd(), 'data', 'db.json');
      if (fs.existsSync(legacyJsonPath)) {
        try {
          legacyData = JSON.parse(fs.readFileSync(legacyJsonPath, 'utf-8'));
        } catch {
          legacyData = null;
        }
      }

      const usersToSeed: User[] = [...initialUsers];
      if (legacyData?.users && Array.isArray(legacyData.users)) {
        const existingEmails = new Set(usersToSeed.map((u) => u.email.toLowerCase()));
        for (const lu of legacyData.users) {
          if (lu?.email && !existingEmails.has(String(lu.email).toLowerCase())) {
            existingEmails.add(String(lu.email).toLowerCase());
            usersToSeed.push({
              ...lu,
              role: lu.role === 'ADMIN' ? 'ADMIN' : 'USER',
              status: lu.status || 'active',
              institution: lu.institution || '',
              fieldOfStudy: lu.fieldOfStudy || '',
              createdAt: lu.createdAt || new Date().toISOString(),
              updatedAt: lu.updatedAt || new Date().toISOString(),
            });
          }
        }
      }

      const projectsToSeed: ResearchProject[] =
        legacyData?.projects && Array.isArray(legacyData.projects) && legacyData.projects.length > 0
          ? legacyData.projects
          : initialProjects;
      const papersToSeed: Paper[] =
        legacyData?.papers && Array.isArray(legacyData.papers) && legacyData.papers.length > 0
          ? legacyData.papers
          : initialPapers;
      const chunksToSeed: DocumentChunk[] =
        legacyData?.chunks && Array.isArray(legacyData.chunks) && legacyData.chunks.length > 0
          ? legacyData.chunks
          : initialChunks;
      const analysisToSeed: StructuredPaperAnalysis[] =
        legacyData?.analysis && Array.isArray(legacyData.analysis) && legacyData.analysis.length > 0
          ? legacyData.analysis
          : initialAnalysis;
      const matrixToSeed: LiteratureMatrixRow[] =
        legacyData?.matrix && Array.isArray(legacyData.matrix) && legacyData.matrix.length > 0
          ? legacyData.matrix
          : initialMatrix;
      const evidenceToSeed: Evidence[] =
        legacyData?.evidence && Array.isArray(legacyData.evidence) && legacyData.evidence.length > 0
          ? legacyData.evidence
          : initialEvidence;
      const contradictionsToSeed: Contradiction[] =
        legacyData?.contradictions && Array.isArray(legacyData.contradictions) && legacyData.contradictions.length > 0
          ? legacyData.contradictions
          : initialContradictions;
      const gapsToSeed: ResearchGap[] =
        legacyData?.gaps && Array.isArray(legacyData.gaps) && legacyData.gaps.length > 0
          ? legacyData.gaps
          : initialGaps;
      const memoryToSeed: ResearchMemoryItem[] =
        legacyData?.memory && Array.isArray(legacyData.memory) && legacyData.memory.length > 0
          ? legacyData.memory
          : initialMemory;
      const notesToSeed: ResearchNote[] =
        legacyData?.notes && Array.isArray(legacyData.notes) && legacyData.notes.length > 0
          ? legacyData.notes
          : initialNotes;
      const experimentsToSeed: MLExperiment[] =
        legacyData?.experiments && Array.isArray(legacyData.experiments) && legacyData.experiments.length > 0
          ? legacyData.experiments
          : initialExperiments;
      const srToSeed: SystematicReviewItem[] =
        legacyData?.systematicReview && Array.isArray(legacyData.systematicReview) && legacyData.systematicReview.length > 0
          ? legacyData.systematicReview
          : initialSystematicReview;
      const sessionsToSeed: ChatSession[] =
        legacyData?.chatSessions && Array.isArray(legacyData.chatSessions) && legacyData.chatSessions.length > 0
          ? legacyData.chatSessions
          : initialChatSessions;
      const messagesToSeed: ChatMessage[] =
        legacyData?.chatMessages && Array.isArray(legacyData.chatMessages) && legacyData.chatMessages.length > 0
          ? legacyData.chatMessages
          : initialChatMessages;

      conn.exec('BEGIN TRANSACTION;');
      try {
        for (const u of usersToSeed) {
          conn.run(
            `INSERT OR IGNORE INTO users (
              id, name, email, password_hash, role, status, institution, field_of_study,
              research_interests, bio, avatar_url, email_verified, last_login_at,
              preferences, reset_token, reset_token_expires, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              u.id,
              u.name,
              u.email.toLowerCase(),
              u.passwordHash,
              u.role || 'USER',
              u.status || 'active',
              u.institution || '',
              u.fieldOfStudy || '',
              JSON.stringify(u.researchInterests || []),
              u.bio || '',
              u.avatarUrl || null,
              u.emailVerified ? 1 : 0,
              u.lastLoginAt || null,
              JSON.stringify(u.preferences || {}),
              u.resetToken || null,
              u.resetTokenExpires || null,
              u.createdAt || new Date().toISOString(),
              u.updatedAt || new Date().toISOString(),
            ]
          );
        }

        for (const p of projectsToSeed) {
          conn.run(
            `INSERT OR IGNORE INTO projects (id, user_id, title, description, research_field, status, is_demo, created_at, updated_at, payload)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              p.id,
              p.userId,
              p.title,
              p.description || '',
              p.researchField || '',
              p.status || 'active',
              p.isDemo ? 1 : 0,
              p.createdAt || new Date().toISOString(),
              p.updatedAt || new Date().toISOString(),
              JSON.stringify(p),
            ]
          );
        }

        const validProjectIds = new Set(
          (conn.all('SELECT id FROM projects') as { id: string }[]).map((r) => r.id)
        );

        for (const paper of papersToSeed) {
          if (!validProjectIds.has(paper.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO papers (id, project_id, doi, title, source_provider, is_demo, created_at, payload)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              paper.id,
              paper.projectId,
              paper.doi || null,
              paper.title,
              paper.sourceProvider || 'upload',
              paper.isDemo ? 1 : 0,
              paper.createdAt || new Date().toISOString(),
              JSON.stringify(paper),
            ]
          );
        }

        const validPaperIds = new Set(
          (conn.all('SELECT id FROM papers') as { id: string }[]).map((r) => r.id)
        );

        for (const chunk of chunksToSeed) {
          const pid = chunk.paperId || chunk.paper_id;
          if (!pid || !validPaperIds.has(pid)) continue;
          const normalized = { ...chunk, content: normalizeExtractedText(chunk.content) };
          conn.run(
            `INSERT OR IGNORE INTO chunks (id, user_id, project_id, paper_id, page_number, chunk_index, payload)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              chunk.id || chunk.chunk_id || `chunk-${pid}-${chunk.chunkIndex}`,
              chunk.userId || chunk.user_id || null,
              chunk.projectId || chunk.project_id || null,
              pid,
              chunk.pageNumber ?? chunk.page_number ?? 1,
              chunk.chunkIndex ?? 0,
              JSON.stringify(normalized),
            ]
          );
        }

        for (const a of analysisToSeed) {
          if (!validPaperIds.has(a.paperId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO analysis (id, paper_id, payload) VALUES (?, ?, ?)`,
            [a.id, a.paperId, JSON.stringify(a)]
          );
        }

        for (const m of matrixToSeed) {
          if (!validProjectIds.has(m.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO matrix (id, project_id, paper_id, payload) VALUES (?, ?, ?, ?)`,
            [m.id, m.projectId, m.paperId || null, JSON.stringify(m)]
          );
        }

        for (const ev of evidenceToSeed) {
          if (!validProjectIds.has(ev.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO evidence (id, project_id, paper_id, created_at, payload) VALUES (?, ?, ?, ?, ?)`,
            [ev.id, ev.projectId, ev.paperId || null, ev.createdAt || new Date().toISOString(), JSON.stringify(ev)]
          );
        }

        for (const c of contradictionsToSeed) {
          if (!validProjectIds.has(c.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO contradictions (id, project_id, created_at, payload) VALUES (?, ?, ?, ?)`,
            [c.id, c.projectId, c.createdAt || new Date().toISOString(), JSON.stringify(c)]
          );
        }

        for (const g of gapsToSeed) {
          if (!validProjectIds.has(g.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO gaps (id, project_id, created_at, payload) VALUES (?, ?, ?, ?)`,
            [g.id, g.projectId, g.createdAt || new Date().toISOString(), JSON.stringify(g)]
          );
        }

        for (const mem of memoryToSeed) {
          if (!validProjectIds.has(mem.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO memory (id, project_id, payload) VALUES (?, ?, ?)`,
            [mem.id, mem.projectId, JSON.stringify(mem)]
          );
        }

        for (const n of notesToSeed) {
          if (!validProjectIds.has(n.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO notes (id, project_id, created_at, updated_at, payload) VALUES (?, ?, ?, ?, ?)`,
            [n.id, n.projectId, n.createdAt || new Date().toISOString(), n.updatedAt || new Date().toISOString(), JSON.stringify(n)]
          );
        }

        for (const exp of experimentsToSeed) {
          if (!validProjectIds.has(exp.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO experiments (id, project_id, created_at, payload) VALUES (?, ?, ?, ?)`,
            [exp.id, exp.projectId, exp.createdAt || new Date().toISOString(), JSON.stringify(exp)]
          );
        }

        for (const sr of srToSeed) {
          if (!validProjectIds.has(sr.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO systematic_review (id, project_id, paper_id, payload) VALUES (?, ?, ?, ?)`,
            [sr.id, sr.projectId, sr.paperId, JSON.stringify(sr)]
          );
        }

        for (const s of sessionsToSeed) {
          if (!validProjectIds.has(s.projectId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO chat_sessions (id, project_id, paper_id, updated_at, payload) VALUES (?, ?, ?, ?, ?)`,
            [s.id, s.projectId, s.paperId || null, s.updatedAt || new Date().toISOString(), JSON.stringify(s)]
          );
        }

        const validSessionIds = new Set(
          (conn.all('SELECT id FROM chat_sessions') as { id: string }[]).map((r) => r.id)
        );
        for (const msg of messagesToSeed) {
          if (!validSessionIds.has(msg.sessionId)) continue;
          conn.run(
            `INSERT OR IGNORE INTO chat_messages (id, session_id, project_id, created_at, payload) VALUES (?, ?, ?, ?, ?)`,
            [msg.id, msg.sessionId, msg.projectId || null, msg.createdAt || new Date().toISOString(), JSON.stringify(msg)]
          );
        }

        conn.exec('COMMIT;');
      } catch (err) {
        conn.exec('ROLLBACK;');
        console.error('Failed to seed SQLite database:', err);
      }
    }

    // Ensure admin user exists even if upgrading from a pre-RBAC database
    const adminRow = conn.get('SELECT id FROM users WHERE role = ?', ['ADMIN']);
    if (!adminRow) {
      const adminSeed = initialUsers.find((u) => u.id === DEMO_ADMIN_ID);
      if (adminSeed) {
        conn.run(
          `INSERT OR IGNORE INTO users (
            id, name, email, password_hash, role, status, institution, field_of_study,
            research_interests, bio, avatar_url, email_verified, last_login_at,
            preferences, reset_token, reset_token_expires, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            adminSeed.id,
            adminSeed.name,
            adminSeed.email.toLowerCase(),
            adminSeed.passwordHash,
            'ADMIN',
            'active',
            adminSeed.institution,
            adminSeed.fieldOfStudy,
            JSON.stringify(adminSeed.researchInterests || []),
            adminSeed.bio || '',
            adminSeed.avatarUrl || null,
            1,
            null,
            JSON.stringify({ theme: 'dark' }),
            null,
            null,
            adminSeed.createdAt,
            adminSeed.updatedAt,
          ]
        );
      }
    }

    // Ensure default platform settings row exists
    const settingsRow = conn.get('SELECT id FROM platform_settings WHERE id = ?', [DEFAULT_SETTINGS_ID]);
    if (!settingsRow) {
      const defaultSettings: PlatformSettings = {
        id: DEFAULT_SETTINGS_ID,
        platformName: 'Research Intelligence OS',
        allowRegistration: true,
        maintenanceMode: false,
        requireEmailVerification: false,
        maxUploadSizeMb: 25,
        defaultAiAssistance: true,
        notificationsEnabled: true,
        announcementBanner: '',
        updatedAt: new Date().toISOString(),
      };
      conn.run(
        `INSERT INTO platform_settings (id, payload, updated_at) VALUES (?, ?, ?)`,
        [DEFAULT_SETTINGS_ID, JSON.stringify(defaultSettings), defaultSettings.updatedAt]
      );
    }
  }

  /**
   * Ensures Supabase PostgreSQL migrations and initial hydration have completed
   * before serving requests in production. Instant no-op in local SQLite mode.
   */
  async ensureReady(): Promise<void> {
    if (!isPostgresConfigured()) {
      void this.conn;
      return;
    }
    const { conn } = getSqliteConnection();
    const hadData = await hydrateSqliteCacheFromPostgres(conn);
    if (!hadData && !this.seeded) {
      this.seeded = true;
      this.ensureSeeded(conn);
      await flushPostgresWrites();
    } else {
      this.seeded = true;
    }
  }

  /**
   * Awaits any queued write-through PostgreSQL mutations so HTTP responses
   * never return before Supabase PostgreSQL has durably committed.
   */
  async flushWrites(): Promise<void> {
    if (isPostgresConfigured()) {
      await flushPostgresWrites();
    }
  }

  getDatabaseHealth(): DatabaseHealth {
    return checkSqliteHealth();
  }

  async getDatabaseHealthAsync(): Promise<DatabaseHealth> {
    return checkDatabaseHealthAsync();
  }

  // =========================================================================
  // USERS & RBAC
  // =========================================================================
  getUserByEmail(email: string): User | undefined {
    const row = this.conn.get('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email.trim()]);
    return row ? rowToUser(row) : undefined;
  }

  getUserById(id: string): User | undefined {
    const row = this.conn.get('SELECT * FROM users WHERE id = ?', [id]);
    return row ? rowToUser(row) : undefined;
  }

  getAllUsers(): User[] {
    const rows = this.conn.all('SELECT * FROM users ORDER BY created_at DESC');
    return rows.map(rowToUser);
  }

  getUsersPaginated(options: {
    search?: string;
    role?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): { users: User[]; total: number; page: number; limit: number; totalPages: number } {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: any[] = [];

    if (options.search && options.search.trim()) {
      const q = `%${options.search.trim().toLowerCase()}%`;
      where.push('(LOWER(name) LIKE ? OR LOWER(email) LIKE ? OR LOWER(institution) LIKE ? OR LOWER(field_of_study) LIKE ?)');
      params.push(q, q, q, q);
    }
    if (options.role && ['USER', 'ADMIN'].includes(options.role)) {
      where.push('role = ?');
      params.push(options.role);
    }
    if (options.status && ['active', 'inactive', 'suspended'].includes(options.status)) {
      where.push('status = ?');
      params.push(options.status);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRow = this.conn.get(`SELECT COUNT(*) AS cnt FROM users ${whereClause}`, params) as { cnt: number };
    const total = countRow?.cnt || 0;

    const rows = this.conn.all(
      `SELECT * FROM users ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return {
      users: rows.map(rowToUser),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  countActiveAdmins(): number {
    const row = this.conn.get(
      `SELECT COUNT(*) AS cnt FROM users WHERE role = 'ADMIN' AND status = 'active'`
    ) as { cnt: number };
    return row?.cnt || 0;
  }

  createUser(user: Partial<User> & { id: string; name: string; email: string; passwordHash: string }): User {
    const now = new Date().toISOString();
    const fullUser: User = {
      id: user.id,
      name: user.name,
      email: user.email.toLowerCase(),
      passwordHash: user.passwordHash,
      role: user.role || 'USER',
      status: user.status || 'active',
      institution: user.institution || '',
      fieldOfStudy: user.fieldOfStudy || '',
      researchInterests: user.researchInterests || [],
      bio: user.bio || '',
      avatarUrl: user.avatarUrl,
      emailVerified: user.emailVerified ?? false,
      lastLoginAt: user.lastLoginAt,
      preferences: user.preferences || {},
      resetToken: user.resetToken,
      resetTokenExpires: user.resetTokenExpires,
      createdAt: user.createdAt || now,
      updatedAt: user.updatedAt || now,
    };

    this.conn.run(
      `INSERT INTO users (
        id, name, email, password_hash, role, status, institution, field_of_study,
        research_interests, bio, avatar_url, email_verified, last_login_at,
        preferences, reset_token, reset_token_expires, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        fullUser.id,
        fullUser.name,
        fullUser.email,
        fullUser.passwordHash,
        fullUser.role,
        fullUser.status,
        fullUser.institution,
        fullUser.fieldOfStudy,
        JSON.stringify(fullUser.researchInterests || []),
        fullUser.bio || '',
        fullUser.avatarUrl || null,
        fullUser.emailVerified ? 1 : 0,
        fullUser.lastLoginAt || null,
        JSON.stringify(fullUser.preferences || {}),
        fullUser.resetToken || null,
        fullUser.resetTokenExpires || null,
        fullUser.createdAt,
        fullUser.updatedAt,
      ]
    );
    return fullUser;
  }

  updateUser(id: string, updates: Partial<User>): User | undefined {
    const existing = this.getUserById(id);
    if (!existing) return undefined;

    const merged: User = {
      ...existing,
      ...updates,
      id: existing.id, // Never allow changing ID
      updatedAt: new Date().toISOString(),
    };

    this.conn.run(
      `UPDATE users SET
        name = ?,
        email = ?,
        password_hash = ?,
        role = ?,
        status = ?,
        institution = ?,
        field_of_study = ?,
        research_interests = ?,
        bio = ?,
        avatar_url = ?,
        email_verified = ?,
        last_login_at = ?,
        preferences = ?,
        reset_token = ?,
        reset_token_expires = ?,
        updated_at = ?
       WHERE id = ?`,
      [
        merged.name,
        merged.email.toLowerCase(),
        merged.passwordHash,
        merged.role,
        merged.status,
        merged.institution || '',
        merged.fieldOfStudy || '',
        JSON.stringify(merged.researchInterests || []),
        merged.bio || '',
        merged.avatarUrl || null,
        merged.emailVerified ? 1 : 0,
        merged.lastLoginAt || null,
        JSON.stringify(merged.preferences || {}),
        merged.resetToken || null,
        merged.resetTokenExpires || null,
        merged.updatedAt,
        id,
      ]
    );

    return this.getUserById(id);
  }

  deleteUser(id: string): boolean {
    const existing = this.getUserById(id);
    if (!existing) return false;

    this.conn.exec('BEGIN TRANSACTION;');
    try {
      const userProjects = this.getUserProjects(id);
      for (const p of userProjects) {
        if (!p.isDemo) {
          this.conn.run('DELETE FROM projects WHERE id = ?', [p.id]);
        }
      }
      this.conn.run('DELETE FROM saved_papers WHERE user_id = ?', [id]);
      this.conn.run('DELETE FROM paper_collections WHERE user_id = ?', [id]);
      this.conn.run('DELETE FROM user_notifications WHERE user_id = ?', [id]);
      this.conn.run('DELETE FROM activity_logs WHERE user_id = ?', [id]);
      this.conn.run('DELETE FROM users WHERE id = ?', [id]);
      this.conn.exec('COMMIT;');
      return true;
    } catch (err) {
      this.conn.exec('ROLLBACK;');
      throw err;
    }
  }

  getUserByResetToken(token: string): User | undefined {
    if (!token) return undefined;
    const row = this.conn.get('SELECT * FROM users WHERE reset_token = ?', [token]);
    if (!row) return undefined;
    const user = rowToUser(row);
    if (user.resetTokenExpires && new Date(user.resetTokenExpires) <= new Date()) {
      return undefined;
    }
    return user;
  }

  // =========================================================================
  // PROJECTS
  // =========================================================================
  getProjects(userId?: string): ResearchProject[] {
    const rows = userId
      ? this.conn.all(
          'SELECT payload FROM projects WHERE user_id = ? OR is_demo = 1 ORDER BY created_at DESC',
          [userId]
        )
      : this.conn.all('SELECT payload FROM projects WHERE is_demo = 1 ORDER BY created_at DESC');
    return rows.map((r: any) => JSON.parse(r.payload) as ResearchProject);
  }

  getUserProjects(userId: string): ResearchProject[] {
    const rows = this.conn.all(
      'SELECT payload FROM projects WHERE user_id = ? ORDER BY created_at DESC',
      [userId]
    );
    return rows.map((r: any) => JSON.parse(r.payload) as ResearchProject);
  }

  getAllProjectsPaginated(options: { search?: string; page?: number; limit?: number }): {
    projects: (ResearchProject & { ownerEmail?: string; ownerName?: string; paperCount: number })[];
    total: number;
    page: number;
    limit: number;
  } {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: any[] = [];
    if (options.search && options.search.trim()) {
      const q = `%${options.search.trim().toLowerCase()}%`;
      where.push('(LOWER(p.title) LIKE ? OR LOWER(p.research_field) LIKE ?)');
      params.push(q, q);
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRow = this.conn.get(`SELECT COUNT(*) AS cnt FROM projects p ${whereClause}`, params) as { cnt: number };

    const rows = this.conn.all(
      `SELECT p.payload, u.email AS owner_email, u.name AS owner_name,
              (SELECT COUNT(*) FROM papers pa WHERE pa.project_id = p.id) AS paper_count
       FROM projects p
       LEFT JOIN users u ON u.id = p.user_id
       ${whereClause}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return {
      projects: rows.map((r: any) => ({
        ...(JSON.parse(r.payload) as ResearchProject),
        ownerEmail: r.owner_email || undefined,
        ownerName: r.owner_name || undefined,
        paperCount: r.paper_count || 0,
      })),
      total: countRow?.cnt || 0,
      page,
      limit,
    };
  }

  isProjectAccessible(projectId: string, userId?: string): boolean {
    const project = this.getProjectById(projectId);
    if (!project) return true; // Non-existent project returns empty datasets without leaking
    if (project.isDemo) return true;
    return Boolean(userId && project.userId === userId);
  }

  isProjectOwned(projectId: string, userId?: string): boolean {
    if (!userId) return false;
    const project = this.getProjectById(projectId);
    if (!project) return false;
    return project.userId === userId;
  }

  getProjectById(id: string): ResearchProject | undefined {
    const row = this.conn.get('SELECT payload FROM projects WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as ResearchProject) : undefined;
  }

  createProject(project: ResearchProject): ResearchProject {
    const now = new Date().toISOString();
    const record: ResearchProject = {
      ...project,
      createdAt: project.createdAt || now,
      updatedAt: project.updatedAt || now,
    };
    this.conn.run(
      `INSERT OR REPLACE INTO projects (id, user_id, title, description, research_field, status, is_demo, created_at, updated_at, payload)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.userId,
        record.title,
        record.description || '',
        record.researchField || '',
        record.status || 'active',
        record.isDemo ? 1 : 0,
        record.createdAt,
        record.updatedAt,
        JSON.stringify(record),
      ]
    );
    return record;
  }

  updateProject(id: string, updates: Partial<ResearchProject>): ResearchProject | undefined {
    const existing = this.getProjectById(id);
    if (!existing) return undefined;
    const merged: ResearchProject = {
      ...existing,
      ...updates,
      id: existing.id,
      userId: existing.userId,
      updatedAt: new Date().toISOString(),
    };
    this.conn.run(
      `UPDATE projects SET title = ?, description = ?, research_field = ?, status = ?, is_demo = ?, updated_at = ?, payload = ?
       WHERE id = ?`,
      [
        merged.title,
        merged.description || '',
        merged.researchField || '',
        merged.status || 'active',
        merged.isDemo ? 1 : 0,
        merged.updatedAt,
        JSON.stringify(merged),
        id,
      ]
    );
    return merged;
  }

  deleteProject(id: string): boolean {
    const existing = this.getProjectById(id);
    if (!existing) return false;
    this.conn.exec('BEGIN TRANSACTION;');
    try {
      const projectPapers = this.getPapers(id);
      for (const paper of projectPapers) {
        this.conn.run('DELETE FROM chunks WHERE paper_id = ?', [paper.id]);
        this.conn.run('DELETE FROM analysis WHERE paper_id = ?', [paper.id]);
      }
      this.conn.run('DELETE FROM chunks WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM papers WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM matrix WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM evidence WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM contradictions WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM gaps WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM memory WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM notes WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM experiments WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM systematic_review WHERE project_id = ?', [id]);
      const sessions = this.getChatSessions(id);
      for (const s of sessions) {
        this.conn.run('DELETE FROM chat_messages WHERE session_id = ?', [s.id]);
      }
      this.conn.run('DELETE FROM chat_messages WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM chat_sessions WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM saved_papers WHERE project_id = ?', [id]);
      this.conn.run('DELETE FROM projects WHERE id = ?', [id]);
      this.conn.exec('COMMIT;');
      return true;
    } catch (err) {
      this.conn.exec('ROLLBACK;');
      throw err;
    }
  }

  // =========================================================================
  // PAPERS
  // =========================================================================
  getPapers(projectId: string): Paper[] {
    const rows = this.conn.all(
      'SELECT payload FROM papers WHERE project_id = ? ORDER BY created_at DESC',
      [projectId]
    );
    return rows.map((r: any) => JSON.parse(r.payload) as Paper);
  }

  getAllPapersPaginated(options: { search?: string; sourceProvider?: string; page?: number; limit?: number }): {
    papers: {
      id: string;
      projectId: string;
      projectTitle: string;
      ownerEmail?: string;
      title: string;
      authors: string[];
      publicationYear: number;
      sourceProvider: string;
      pdfFileName?: string;
      pdfFileSize?: number;
      processingStatus: string;
      isDemo?: boolean;
      createdAt: string;
    }[];
    total: number;
    page: number;
    limit: number;
  } {
    const page = Math.max(1, options.page || 1);
    const limit = Math.min(100, Math.max(1, options.limit || 20));
    const offset = (page - 1) * limit;

    const where: string[] = [];
    const params: any[] = [];
    if (options.search && options.search.trim()) {
      where.push('LOWER(pa.title) LIKE ?');
      params.push(`%${options.search.trim().toLowerCase()}%`);
    }
    if (options.sourceProvider && options.sourceProvider !== 'all') {
      where.push('pa.source_provider = ?');
      params.push(options.sourceProvider);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRow = this.conn.get(`SELECT COUNT(*) AS cnt FROM papers pa ${whereClause}`, params) as { cnt: number };

    const rows = this.conn.all(
      `SELECT pa.payload, pr.title AS project_title, u.email AS owner_email
       FROM papers pa
       LEFT JOIN projects pr ON pr.id = pa.project_id
       LEFT JOIN users u ON u.id = pr.user_id
       ${whereClause}
       ORDER BY pa.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    // Return metadata ONLY (respecting user document privacy)
    return {
      papers: rows.map((r: any) => {
        const p = JSON.parse(r.payload) as Paper;
        return {
          id: p.id,
          projectId: p.projectId,
          projectTitle: r.project_title || 'Unknown Project',
          ownerEmail: r.owner_email || undefined,
          title: p.title,
          authors: p.authors || [],
          publicationYear: p.publicationYear,
          sourceProvider: p.sourceProvider,
          pdfFileName: p.pdfFileName,
          pdfFileSize: p.pdfFileSize,
          processingStatus: p.processingStatus,
          isDemo: p.isDemo,
          createdAt: p.createdAt,
        };
      }),
      total: countRow?.cnt || 0,
      page,
      limit,
    };
  }

  getPaperById(id: string): Paper | undefined {
    const row = this.conn.get('SELECT payload FROM papers WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as Paper) : undefined;
  }

  getPaperByDoi(doi: string, projectId?: string): Paper | undefined {
    const clean = doi.trim().toLowerCase();
    const row = projectId
      ? (this.conn.get('SELECT payload FROM papers WHERE LOWER(doi) = ? AND project_id = ?', [clean, projectId]) as {
          payload: string;
        } | null)
      : (this.conn.get('SELECT payload FROM papers WHERE LOWER(doi) = ?', [clean]) as { payload: string } | null);
    return row ? (JSON.parse(row.payload) as Paper) : undefined;
  }

  createPaper(paper: Paper): Paper {
    const record: Paper = {
      ...paper,
      createdAt: paper.createdAt || new Date().toISOString(),
    };
    this.conn.run(
      `INSERT OR REPLACE INTO papers (id, project_id, doi, title, source_provider, is_demo, created_at, payload, storage_provider, storage_bucket, storage_key, storage_mime_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.projectId,
        record.doi || null,
        record.title,
        record.sourceProvider || 'upload',
        record.isDemo ? 1 : 0,
        record.createdAt,
        JSON.stringify(record),
        record.storageProvider || null,
        record.storageBucket || null,
        record.storageKey || null,
        record.storageMimeType || null,
      ]
    );
    return record;
  }

  updatePaper(id: string, updates: Partial<Paper>): Paper | undefined {
    const existing = this.getPaperById(id);
    if (!existing) return undefined;
    const merged: Paper = {
      ...existing,
      ...updates,
      id: existing.id,
      projectId: existing.projectId,
    };
    this.conn.run(
      `UPDATE papers SET doi = ?, title = ?, source_provider = ?, is_demo = ?, payload = ?, storage_provider = ?, storage_bucket = ?, storage_key = ?, storage_mime_type = ? WHERE id = ?`,
      [
        merged.doi || null,
        merged.title,
        merged.sourceProvider || 'upload',
        merged.isDemo ? 1 : 0,
        JSON.stringify(merged),
        merged.storageProvider || null,
        merged.storageBucket || null,
        merged.storageKey || null,
        merged.storageMimeType || null,
        id,
      ]
    );
    return merged;
  }

  deletePaper(id: string): boolean {
    const cleanId = decodeURIComponent(id).trim();
    this.conn.exec('BEGIN TRANSACTION;');
    try {
      this.conn.run('DELETE FROM chunks WHERE paper_id = ? OR paper_id = ?', [id, cleanId]);
      this.conn.run('DELETE FROM analysis WHERE paper_id = ? OR paper_id = ?', [id, cleanId]);
      this.conn.run('DELETE FROM matrix WHERE paper_id = ? OR paper_id = ?', [id, cleanId]);
      this.conn.run('DELETE FROM evidence WHERE paper_id = ? OR paper_id = ?', [id, cleanId]);
      this.conn.run('DELETE FROM chat_sessions WHERE paper_id = ? OR paper_id = ?', [id, cleanId]);
      this.conn.run('DELETE FROM saved_papers WHERE paper_id = ? OR paper_id = ?', [id, cleanId]);
      this.conn.run('DELETE FROM papers WHERE id = ? OR id = ?', [id, cleanId]);
      this.conn.exec('COMMIT;');
      return true;
    } catch (err) {
      this.conn.exec('ROLLBACK;');
      throw err;
    }
  }

  // =========================================================================
  // DOCUMENT CHUNKS
  // =========================================================================
  getChunksByPaper(paperId: string): DocumentChunk[] {
    const rows = this.conn.all(
      'SELECT payload FROM chunks WHERE paper_id = ? ORDER BY page_number ASC, chunk_index ASC',
      [paperId]
    );
    return rows.map((r: any) => {
      const c = JSON.parse(r.payload) as DocumentChunk;
      return { ...c, content: normalizeExtractedText(c.content) };
    });
  }

  getChunksByProject(projectId: string): DocumentChunk[] {
    const rows = this.conn.all(
      `SELECT c.payload FROM chunks c
       LEFT JOIN papers p ON p.id = c.paper_id
       WHERE c.project_id = ? OR p.project_id = ?
       ORDER BY c.page_number ASC, c.chunk_index ASC`,
      [projectId, projectId]
    );
    return rows.map((r: any) => {
      const c = JSON.parse(r.payload) as DocumentChunk;
      return { ...c, content: normalizeExtractedText(c.content) };
    });
  }

  getChunksByUser(userId: string): DocumentChunk[] {
    const userProjects = this.getProjects(userId);
    const projectIds = userProjects.map((p) => p.id);
    if (projectIds.length === 0) {
      const rows = this.conn.all('SELECT payload FROM chunks WHERE user_id = ?', [userId]);
      return rows.map((r: any) => {
        const c = JSON.parse(r.payload) as DocumentChunk;
        return { ...c, content: normalizeExtractedText(c.content) };
      });
    }
    const placeholders = projectIds.map(() => '?').join(',');
    const rows = this.conn.all(
      `SELECT payload FROM chunks WHERE user_id = ? OR project_id IN (${placeholders})`,
      [userId, ...projectIds]
    );
    return rows.map((r: any) => {
      const c = JSON.parse(r.payload) as DocumentChunk;
      return { ...c, content: normalizeExtractedText(c.content) };
    });
  }

  addChunks(chunks: DocumentChunk[]): void {
    if (!chunks || chunks.length === 0) return;
    this.conn.exec('BEGIN TRANSACTION;');
    try {
      for (const c of chunks) {
        const cid = c.id || c.chunk_id || `chunk-${c.paperId}-${c.chunkIndex}-${Date.now()}`;
        const pid = c.paperId || c.paper_id;
        if (!pid) continue;
        const normalized = { ...c, id: cid, content: normalizeExtractedText(c.content) };
        this.conn.run(
          `INSERT OR IGNORE INTO chunks (id, user_id, project_id, paper_id, page_number, chunk_index, payload)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            cid,
            c.userId || c.user_id || null,
            c.projectId || c.project_id || null,
            pid,
            c.pageNumber ?? c.page_number ?? 1,
            c.chunkIndex ?? 0,
            JSON.stringify(normalized),
          ]
        );
      }
      this.conn.exec('COMMIT;');
    } catch (err) {
      this.conn.exec('ROLLBACK;');
      throw err;
    }
  }

  // =========================================================================
  // STRUCTURED PAPER ANALYSIS
  // =========================================================================
  getAnalysisByPaper(paperId: string): StructuredPaperAnalysis | undefined {
    const row = this.conn.get('SELECT payload FROM analysis WHERE paper_id = ?', [paperId]) as {
      payload: string;
    } | null;
    return row ? (JSON.parse(row.payload) as StructuredPaperAnalysis) : undefined;
  }

  saveAnalysis(analysis: StructuredPaperAnalysis): StructuredPaperAnalysis {
    this.conn.run(
      `INSERT INTO analysis (id, paper_id, payload) VALUES (?, ?, ?)
       ON CONFLICT(paper_id) DO UPDATE SET id = excluded.id, payload = excluded.payload`,
      [analysis.id, analysis.paperId, JSON.stringify(analysis)]
    );
    return analysis;
  }

  // =========================================================================
  // LITERATURE MATRIX
  // =========================================================================
  getMatrixRows(projectId: string): LiteratureMatrixRow[] {
    const rows = this.conn.all('SELECT payload FROM matrix WHERE project_id = ?', [projectId]);
    return rows.map((r: any) => JSON.parse(r.payload) as LiteratureMatrixRow);
  }

  getMatrixByProject(projectId: string): LiteratureMatrixRow[] {
    return this.getMatrixRows(projectId);
  }

  getMatrixByPaper(paperId: string): LiteratureMatrixRow | undefined {
    const row = this.conn.get('SELECT payload FROM matrix WHERE paper_id = ?', [paperId]) as {
      payload: string;
    } | null;
    return row ? (JSON.parse(row.payload) as LiteratureMatrixRow) : undefined;
  }

  getMatrixRowById(id: string): LiteratureMatrixRow | undefined {
    const row = this.conn.get('SELECT payload FROM matrix WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as LiteratureMatrixRow) : undefined;
  }

  saveMatrixRow(row: LiteratureMatrixRow): LiteratureMatrixRow {
    this.conn.run(
      `INSERT INTO matrix (id, project_id, paper_id, payload) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET project_id = excluded.project_id, paper_id = excluded.paper_id, payload = excluded.payload`,
      [row.id, row.projectId, row.paperId || null, JSON.stringify(row)]
    );
    return row;
  }

  deleteMatrixRow(id: string): boolean {
    this.conn.run('DELETE FROM matrix WHERE id = ?', [id]);
    return true;
  }

  // =========================================================================
  // EVIDENCE
  // =========================================================================
  getEvidence(projectId: string, filter?: { paperId?: string }): Evidence[] {
    const rows = filter?.paperId
      ? this.conn.all(
          'SELECT payload FROM evidence WHERE project_id = ? AND paper_id = ? ORDER BY created_at DESC',
          [projectId, filter.paperId]
        )
      : this.conn.all('SELECT payload FROM evidence WHERE project_id = ? ORDER BY created_at DESC', [projectId]);
    return rows.map((r: any) => JSON.parse(r.payload) as Evidence);
  }

  getEvidenceById(id: string): Evidence | undefined {
    const row = this.conn.get('SELECT payload FROM evidence WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as Evidence) : undefined;
  }

  getEvidenceByPaper(paperId: string): Evidence[] {
    const rows = this.conn.all('SELECT payload FROM evidence WHERE paper_id = ? ORDER BY created_at DESC', [paperId]);
    return rows.map((r: any) => JSON.parse(r.payload) as Evidence);
  }

  createEvidence(evidence: Evidence, deduplicate: boolean = true): Evidence {
    if (deduplicate && evidence.snippet) {
      const normalizedSnippet = evidence.snippet.trim().toLowerCase();
      const projectItems = this.getEvidence(evidence.projectId, { paperId: evidence.paperId });
      const existing = projectItems.find(
        (e) => e.snippet?.trim().toLowerCase() === normalizedSnippet
      );
      if (existing) {
        const updates: Partial<Evidence> = {};
        if (evidence.researcherNotes && !existing.researcherNotes) updates.researcherNotes = evidence.researcherNotes;
        if (evidence.isResearcherVerified && !existing.isResearcherVerified) updates.isResearcherVerified = true;
        if (evidence.topic && !existing.topic) updates.topic = evidence.topic;
        if (Object.keys(updates).length > 0) {
          return this.updateEvidence(existing.id, updates) || existing;
        }
        return existing;
      }
    }

    const record: Evidence = {
      ...evidence,
      createdAt: evidence.createdAt || new Date().toISOString(),
    };
    this.conn.run(
      `INSERT INTO evidence (id, project_id, paper_id, created_at, payload) VALUES (?, ?, ?, ?, ?)`,
      [record.id, record.projectId, record.paperId || null, record.createdAt, JSON.stringify(record)]
    );
    return record;
  }

  updateEvidence(id: string, updates: Partial<Evidence>): Evidence | undefined {
    const existing = this.getEvidenceById(id);
    if (!existing) return undefined;
    const merged: Evidence = {
      ...existing,
      ...updates,
      id: existing.id,
      projectId: existing.projectId,
      updatedAt: new Date().toISOString(),
    };
    this.conn.run('UPDATE evidence SET paper_id = ?, payload = ? WHERE id = ?', [
      merged.paperId || null,
      JSON.stringify(merged),
      id,
    ]);
    return merged;
  }

  deleteEvidence(id: string): boolean {
    this.conn.run('DELETE FROM evidence WHERE id = ?', [id]);
    return true;
  }

  validateEvidenceFidelity(paperId: string, snippet: string): {
    matched: boolean;
    chunkId?: string;
    section?: string;
    pageNumber?: number;
    quality: 'verified' | 'approximate' | 'uncertain';
  } {
    const cleanSnippet = snippet?.trim().toLowerCase();
    if (!cleanSnippet || cleanSnippet.length < 15) {
      return { matched: false, quality: 'uncertain' };
    }
    const chunks = this.getChunksByPaper(paperId);
    for (const chunk of chunks) {
      const chunkText = chunk.content?.toLowerCase() || '';
      if (chunkText.includes(cleanSnippet)) {
        return {
          matched: true,
          chunkId: chunk.id || chunk.chunk_id,
          section: chunk.sectionName || chunk.section,
          pageNumber: chunk.pageNumber ?? chunk.page_number,
          quality: 'verified',
        };
      }
    }
    const subSnippet = cleanSnippet.slice(0, Math.min(50, cleanSnippet.length));
    for (const chunk of chunks) {
      const chunkText = chunk.content?.toLowerCase() || '';
      if (chunkText.includes(subSnippet)) {
        return {
          matched: true,
          chunkId: chunk.id || chunk.chunk_id,
          section: chunk.sectionName || chunk.section,
          pageNumber: chunk.pageNumber ?? chunk.page_number,
          quality: 'approximate',
        };
      }
    }
    return { matched: false, quality: 'uncertain' };
  }

  // =========================================================================
  // CONTRADICTIONS
  // =========================================================================
  getContradictions(projectId: string): Contradiction[] {
    const rows = this.conn.all('SELECT payload FROM contradictions WHERE project_id = ? ORDER BY created_at DESC', [
      projectId,
    ]);
    return rows.map((r: any) => JSON.parse(r.payload) as Contradiction);
  }

  getContradictionById(id: string): Contradiction | undefined {
    const row = this.conn.get('SELECT payload FROM contradictions WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as Contradiction) : undefined;
  }

  createContradiction(c: Contradiction): Contradiction {
    const record = { ...c, createdAt: c.createdAt || new Date().toISOString() };
    this.conn.run('INSERT INTO contradictions (id, project_id, created_at, payload) VALUES (?, ?, ?, ?)', [
      record.id,
      record.projectId,
      record.createdAt,
      JSON.stringify(record),
    ]);
    return record;
  }

  deleteContradiction(id: string): boolean {
    this.conn.run('DELETE FROM contradictions WHERE id = ?', [id]);
    return true;
  }

  updateContradiction(id: string, updates: Partial<Contradiction>): Contradiction | undefined {
    const existing = this.getContradictionById(id);
    if (!existing) return undefined;
    const merged: Contradiction = { ...existing, ...updates, id: existing.id, projectId: existing.projectId };
    this.conn.run('UPDATE contradictions SET payload = ? WHERE id = ?', [JSON.stringify(merged), id]);
    return merged;
  }

  // =========================================================================
  // RESEARCH GAPS
  // =========================================================================
  getGaps(projectId: string): ResearchGap[] {
    const rows = this.conn.all('SELECT payload FROM gaps WHERE project_id = ? ORDER BY created_at DESC', [projectId]);
    return rows.map((r: any) => JSON.parse(r.payload) as ResearchGap);
  }

  getGapById(id: string): ResearchGap | undefined {
    const row = this.conn.get('SELECT payload FROM gaps WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as ResearchGap) : undefined;
  }

  createGap(gap: ResearchGap): ResearchGap {
    const record = { ...gap, createdAt: gap.createdAt || new Date().toISOString() };
    this.conn.run('INSERT INTO gaps (id, project_id, created_at, payload) VALUES (?, ?, ?, ?)', [
      record.id,
      record.projectId,
      record.createdAt,
      JSON.stringify(record),
    ]);
    return record;
  }

  updateGap(id: string, updates: Partial<ResearchGap>): ResearchGap | undefined {
    const existing = this.getGapById(id);
    if (!existing) return undefined;
    const merged: ResearchGap = {
      ...existing,
      ...updates,
      id: existing.id,
      projectId: existing.projectId,
      updatedAt: new Date().toISOString(),
    };
    this.conn.run('UPDATE gaps SET payload = ? WHERE id = ?', [JSON.stringify(merged), id]);
    return merged;
  }

  deleteGap(id: string): boolean {
    this.conn.run('DELETE FROM gaps WHERE id = ?', [id]);
    return true;
  }

  // =========================================================================
  // RESEARCH MEMORY
  // =========================================================================
  getMemory(projectId: string): ResearchMemoryItem[] {
    const rows = this.conn.all('SELECT payload FROM memory WHERE project_id = ?', [projectId]);
    return rows.map((r: any) => JSON.parse(r.payload) as ResearchMemoryItem);
  }

  getMemoryById(id: string): ResearchMemoryItem | undefined {
    const row = this.conn.get('SELECT payload FROM memory WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as ResearchMemoryItem) : undefined;
  }

  createMemory(item: ResearchMemoryItem): ResearchMemoryItem {
    this.conn.run('INSERT INTO memory (id, project_id, payload) VALUES (?, ?, ?)', [
      item.id,
      item.projectId,
      JSON.stringify(item),
    ]);
    return item;
  }

  deleteMemory(id: string): boolean {
    this.conn.run('DELETE FROM memory WHERE id = ?', [id]);
    return true;
  }

  // =========================================================================
  // NOTES
  // =========================================================================
  getNotes(projectId: string): ResearchNote[] {
    const rows = this.conn.all('SELECT payload FROM notes WHERE project_id = ? ORDER BY updated_at DESC', [projectId]);
    return rows.map((r: any) => JSON.parse(r.payload) as ResearchNote);
  }

  getNoteById(id: string): ResearchNote | undefined {
    const row = this.conn.get('SELECT payload FROM notes WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as ResearchNote) : undefined;
  }

  createNote(note: ResearchNote): ResearchNote {
    const now = new Date().toISOString();
    const record = { ...note, createdAt: note.createdAt || now, updatedAt: note.updatedAt || now };
    this.conn.run('INSERT INTO notes (id, project_id, created_at, updated_at, payload) VALUES (?, ?, ?, ?, ?)', [
      record.id,
      record.projectId,
      record.createdAt,
      record.updatedAt,
      JSON.stringify(record),
    ]);
    return record;
  }

  updateNote(id: string, updates: Partial<ResearchNote>): ResearchNote | undefined {
    const existing = this.getNoteById(id);
    if (!existing) return undefined;
    const merged: ResearchNote = {
      ...existing,
      ...updates,
      id: existing.id,
      projectId: existing.projectId,
      updatedAt: new Date().toISOString(),
    };
    this.conn.run('UPDATE notes SET updated_at = ?, payload = ? WHERE id = ?', [
      merged.updatedAt,
      JSON.stringify(merged),
      id,
    ]);
    return merged;
  }

  deleteNote(id: string): boolean {
    this.conn.run('DELETE FROM notes WHERE id = ?', [id]);
    return true;
  }

  // =========================================================================
  // EXPERIMENTS
  // =========================================================================
  getExperiments(projectId: string): MLExperiment[] {
    const rows = this.conn.all('SELECT payload FROM experiments WHERE project_id = ? ORDER BY created_at DESC', [
      projectId,
    ]);
    return rows.map((r: any) => JSON.parse(r.payload) as MLExperiment);
  }

  getExperimentById(id: string): MLExperiment | undefined {
    const row = this.conn.get('SELECT payload FROM experiments WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as MLExperiment) : undefined;
  }

  createExperiment(exp: MLExperiment): MLExperiment {
    const record = { ...exp, createdAt: exp.createdAt || new Date().toISOString() };
    this.conn.run('INSERT INTO experiments (id, project_id, created_at, payload) VALUES (?, ?, ?, ?)', [
      record.id,
      record.projectId,
      record.createdAt,
      JSON.stringify(record),
    ]);
    return record;
  }

  updateExperiment(id: string, updates: Partial<MLExperiment>): MLExperiment | undefined {
    const existing = this.getExperimentById(id);
    if (!existing) return undefined;
    const merged: MLExperiment = { ...existing, ...updates, id: existing.id, projectId: existing.projectId };
    this.conn.run('UPDATE experiments SET payload = ? WHERE id = ?', [JSON.stringify(merged), id]);
    return merged;
  }

  deleteExperiment(id: string): boolean {
    this.conn.run('DELETE FROM experiments WHERE id = ?', [id]);
    return true;
  }

  // =========================================================================
  // SYSTEMATIC REVIEW
  // =========================================================================
  getSystematicReview(projectId: string): SystematicReviewItem[] {
    const rows = this.conn.all('SELECT payload FROM systematic_review WHERE project_id = ?', [projectId]);
    return rows.map((r: any) => JSON.parse(r.payload) as SystematicReviewItem);
  }

  saveSystematicReviewItem(item: SystematicReviewItem): SystematicReviewItem {
    this.conn.run(
      `INSERT INTO systematic_review (id, project_id, paper_id, payload) VALUES (?, ?, ?, ?)
       ON CONFLICT(project_id, paper_id) DO UPDATE SET id = excluded.id, payload = excluded.payload`,
      [item.id, item.projectId, item.paperId, JSON.stringify(item)]
    );
    return item;
  }

  // =========================================================================
  // CHAT SESSIONS & MESSAGES
  // =========================================================================
  getChatSessions(projectId: string): ChatSession[] {
    const rows = this.conn.all('SELECT payload FROM chat_sessions WHERE project_id = ? ORDER BY updated_at DESC', [
      projectId,
    ]);
    return rows.map((r: any) => JSON.parse(r.payload) as ChatSession);
  }

  getAllChatSessionsForUser(userId: string): (ChatSession & { messageCount: number; projectTitle?: string })[] {
    const projects = this.getProjects(userId);
    if (projects.length === 0) return [];
    const projectMap = new Map(projects.map((p) => [p.id, p.title]));
    const placeholders = projects.map(() => '?').join(',');
    const rows = this.conn.all(
      `SELECT s.payload, (SELECT COUNT(*) FROM chat_messages m WHERE m.session_id = s.id) AS msg_count
       FROM chat_sessions s
       WHERE s.project_id IN (${placeholders})
       ORDER BY s.updated_at DESC
       LIMIT 50`,
      projects.map((p) => p.id)
    );
    return rows.map((r: any) => {
      const session = JSON.parse(r.payload) as ChatSession;
      return {
        ...session,
        messageCount: r.msg_count || 0,
        projectTitle: projectMap.get(session.projectId),
      };
    });
  }

  getChatSessionById(id: string): ChatSession | undefined {
    const row = this.conn.get('SELECT payload FROM chat_sessions WHERE id = ?', [id]) as { payload: string } | null;
    return row ? (JSON.parse(row.payload) as ChatSession) : undefined;
  }

  createChatSession(session: Partial<ChatSession> & { projectId: string; title: string }): ChatSession {
    const now = new Date().toISOString();
    const newSession: ChatSession = {
      id: session.id || `session-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      projectId: session.projectId,
      title: session.title,
      scope: session.scope || 'project',
      paperId: session.paperId,
      paperTitle: session.paperTitle,
      searchAcrossLibrary: session.searchAcrossLibrary ?? false,
      createdAt: session.createdAt || now,
      updatedAt: session.updatedAt || now,
    };
    this.conn.run(
      'INSERT INTO chat_sessions (id, project_id, paper_id, updated_at, payload) VALUES (?, ?, ?, ?, ?)',
      [newSession.id, newSession.projectId, newSession.paperId || null, newSession.updatedAt, JSON.stringify(newSession)]
    );
    return newSession;
  }

  updateChatSession(id: string, updates: Partial<ChatSession>): ChatSession | undefined {
    const existing = this.getChatSessionById(id);
    if (!existing) return undefined;
    const merged: ChatSession = {
      ...existing,
      ...updates,
      id: existing.id,
      projectId: existing.projectId,
      updatedAt: new Date().toISOString(),
    };
    this.conn.run('UPDATE chat_sessions SET paper_id = ?, updated_at = ?, payload = ? WHERE id = ?', [
      merged.paperId || null,
      merged.updatedAt,
      JSON.stringify(merged),
      id,
    ]);
    return merged;
  }

  deleteChatSession(id: string): boolean {
    this.conn.run('DELETE FROM chat_messages WHERE session_id = ?', [id]);
    this.conn.run('DELETE FROM chat_sessions WHERE id = ?', [id]);
    return true;
  }

  getChatMessages(sessionId: string): ChatMessage[] {
    const rows = this.conn.all('SELECT payload FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC', [
      sessionId,
    ]);
    return rows.map((r: any) => JSON.parse(r.payload) as ChatMessage);
  }

  addChatMessage(msg: Partial<ChatMessage> & { sessionId: string; role: 'user' | 'assistant'; content: string }): ChatMessage {
    const now = new Date().toISOString();
    const newMsg: ChatMessage = {
      id: msg.id || `msg-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      sessionId: msg.sessionId,
      projectId: msg.projectId,
      role: msg.role,
      content: msg.content,
      modelUsed: msg.modelUsed,
      sources: msg.sources || [],
      interpretationNotes: msg.interpretationNotes,
      unverifiedWarnings: msg.unverifiedWarnings,
      groundingStatus: msg.groundingStatus,
      reasonCode: msg.reasonCode,
      createdAt: msg.createdAt || now,
    };

    // Ensure session exists before inserting (some tests pass ad-hoc sessionIds without creating a session first)
    const session = this.getChatSessionById(newMsg.sessionId);
    if (!session) {
      const targetProjId = newMsg.projectId || (this.conn.get('SELECT id FROM projects LIMIT 1') as any)?.id;
      if (targetProjId) {
        this.createChatSession({
          id: newMsg.sessionId,
          projectId: targetProjId,
          title: 'New Research Conversation',
        });
      }
    } else {
      this.updateChatSession(newMsg.sessionId, {});
    }

    this.conn.run(
      'INSERT INTO chat_messages (id, session_id, project_id, created_at, payload) VALUES (?, ?, ?, ?, ?)',
      [newMsg.id, newMsg.sessionId, newMsg.projectId || null, newMsg.createdAt, JSON.stringify(newMsg)]
    );
    return newMsg;
  }

  clearChatMessages(sessionId: string): boolean {
    this.conn.run('DELETE FROM chat_messages WHERE session_id = ?', [sessionId]);
    return true;
  }

  // =========================================================================
  // USER COLLECTIONS & SAVED PAPERS
  // =========================================================================
  getCollections(userId: string): PaperCollection[] {
    const rows = this.conn.all(
      'SELECT * FROM paper_collections WHERE user_id = ? ORDER BY updated_at DESC',
      [userId]
    );
    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      projectId: r.project_id || undefined,
      name: r.name,
      description: r.description || '',
      color: r.color || 'blue',
      paperIds: safeParseJson<string[]>(r.paper_ids, []),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  getCollectionById(id: string): PaperCollection | undefined {
    const r = this.conn.get('SELECT * FROM paper_collections WHERE id = ?', [id]) as any;
    if (!r) return undefined;
    return {
      id: r.id,
      userId: r.user_id,
      projectId: r.project_id || undefined,
      name: r.name,
      description: r.description || '',
      color: r.color || 'blue',
      paperIds: safeParseJson<string[]>(r.paper_ids, []),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  createCollection(col: Omit<PaperCollection, 'id' | 'createdAt' | 'updatedAt'>): PaperCollection {
    const now = new Date().toISOString();
    const record: PaperCollection = {
      ...col,
      id: `col_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      paperIds: Array.isArray(col.paperIds) ? Array.from(new Set(col.paperIds)) : [],
      createdAt: now,
      updatedAt: now,
    };
    this.conn.run(
      `INSERT INTO paper_collections (id, user_id, project_id, name, description, color, paper_ids, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.userId,
        record.projectId || null,
        record.name,
        record.description || '',
        record.color || 'blue',
        JSON.stringify(record.paperIds),
        record.createdAt,
        record.updatedAt,
      ]
    );
    return record;
  }

  updateCollection(id: string, updates: Partial<PaperCollection>): PaperCollection | undefined {
    const existing = this.getCollectionById(id);
    if (!existing) return undefined;
    const merged: PaperCollection = {
      ...existing,
      ...updates,
      id: existing.id,
      userId: existing.userId,
      paperIds: Array.isArray(updates.paperIds) ? Array.from(new Set(updates.paperIds)) : existing.paperIds,
      updatedAt: new Date().toISOString(),
    };
    this.conn.run(
      `UPDATE paper_collections SET name = ?, description = ?, color = ?, paper_ids = ?, updated_at = ? WHERE id = ?`,
      [merged.name, merged.description || '', merged.color || 'blue', JSON.stringify(merged.paperIds), merged.updatedAt, id]
    );
    return merged;
  }

  deleteCollection(id: string): boolean {
    this.conn.run('DELETE FROM paper_collections WHERE id = ?', [id]);
    return true;
  }

  getSavedPapers(userId: string): (SavedPaperRecord & { paper?: Paper })[] {
    const rows = this.conn.all(
      'SELECT * FROM saved_papers WHERE user_id = ? ORDER BY saved_at DESC',
      [userId]
    );
    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      paperId: r.paper_id,
      projectId: r.project_id,
      notes: r.notes || '',
      tags: safeParseJson<string[]>(r.tags, []),
      savedAt: r.saved_at,
      paper: this.getPaperById(r.paper_id),
    }));
  }

  savePaperForUser(userId: string, paperId: string, projectId: string, notes?: string, tags?: string[]): SavedPaperRecord {
    const now = new Date().toISOString();
    const id = `saved_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    this.conn.run(
      `INSERT INTO saved_papers (id, user_id, paper_id, project_id, notes, tags, saved_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, paper_id) DO UPDATE SET notes = excluded.notes, tags = excluded.tags, saved_at = excluded.saved_at`,
      [id, userId, paperId, projectId, notes || '', JSON.stringify(tags || []), now]
    );
    const row = this.conn.get('SELECT * FROM saved_papers WHERE user_id = ? AND paper_id = ?', [userId, paperId]) as any;
    return {
      id: row.id,
      userId: row.user_id,
      paperId: row.paper_id,
      projectId: row.project_id,
      notes: row.notes || '',
      tags: safeParseJson<string[]>(row.tags, []),
      savedAt: row.saved_at,
    };
  }

  removeSavedPaper(userId: string, paperId: string): boolean {
    this.conn.run('DELETE FROM saved_papers WHERE user_id = ? AND paper_id = ?', [userId, paperId]);
    return true;
  }

  // =========================================================================
  // ACTIVITY LOGS
  // =========================================================================
  logActivity(input: {
    userId: string;
    projectId?: string;
    type: ActivityEventType;
    title: string;
    details?: string;
    metadata?: Record<string, unknown>;
  }): ActivityLog {
    const record: ActivityLog = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: input.userId,
      projectId: input.projectId,
      type: input.type,
      title: input.title,
      details: input.details,
      metadata: input.metadata || {},
      createdAt: new Date().toISOString(),
    };
    try {
      this.conn.run(
        `INSERT INTO activity_logs (id, user_id, project_id, type, title, details, metadata, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          record.id,
          record.userId,
          record.projectId || null,
          record.type,
          record.title,
          record.details || null,
          JSON.stringify(record.metadata || {}),
          record.createdAt,
        ]
      );
    } catch {
      // Never block primary request if activity logging encounters a transient error
    }
    return record;
  }

  getActivityLogs(options?: {
    userId?: string;
    projectId?: string;
    type?: string;
    limit?: number;
    offset?: number;
  }): ActivityLog[] {
    const limit = Math.min(200, Math.max(1, options?.limit || 30));
    const offset = Math.max(0, options?.offset || 0);
    const where: string[] = [];
    const params: any[] = [];

    if (options?.userId) {
      where.push('user_id = ?');
      params.push(options.userId);
    }
    if (options?.projectId) {
      where.push('project_id = ?');
      params.push(options.projectId);
    }
    if (options?.type) {
      where.push('type = ?');
      params.push(options.type);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const rows = this.conn.all(
      `SELECT * FROM activity_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );
    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      projectId: r.project_id || undefined,
      type: r.type as ActivityEventType,
      title: r.title,
      details: r.details || undefined,
      metadata: safeParseJson(r.metadata, {}),
      createdAt: r.created_at,
    }));
  }

  // =========================================================================
  // ADMIN AUDIT LOGS
  // =========================================================================
  logAudit(input: {
    actorId: string;
    actorEmail: string;
    actorName: string;
    action: AuditActionType;
    targetType: AuditLog['targetType'];
    targetId: string;
    targetLabel?: string;
    metadata?: Record<string, unknown>;
  }): AuditLog {
    const record: AuditLog = {
      id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      ...input,
      metadata: input.metadata || {},
      createdAt: new Date().toISOString(),
    };
    this.conn.run(
      `INSERT INTO audit_logs (id, actor_id, actor_email, actor_name, action, target_type, target_id, target_label, metadata, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.actorId,
        record.actorEmail,
        record.actorName,
        record.action,
        record.targetType,
        record.targetId,
        record.targetLabel || null,
        JSON.stringify(record.metadata || {}),
        record.createdAt,
      ]
    );
    return record;
  }

  getAuditLogs(options?: {
    action?: string;
    targetType?: string;
    page?: number;
    limit?: number;
  }): { logs: AuditLog[]; total: number; page: number; limit: number } {
    const page = Math.max(1, options?.page || 1);
    const limit = Math.min(100, Math.max(1, options?.limit || 25));
    const offset = (page - 1) * limit;
    const where: string[] = [];
    const params: any[] = [];

    if (options?.action && options.action !== 'all') {
      where.push('action = ?');
      params.push(options.action);
    }
    if (options?.targetType && options.targetType !== 'all') {
      where.push('target_type = ?');
      params.push(options.targetType);
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const countRow = this.conn.get(`SELECT COUNT(*) AS cnt FROM audit_logs ${whereClause}`, params) as { cnt: number };
    const rows = this.conn.all(
      `SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return {
      logs: rows.map((r: any) => ({
        id: r.id,
        actorId: r.actor_id,
        actorEmail: r.actor_email,
        actorName: r.actor_name,
        action: r.action as AuditActionType,
        targetType: r.target_type,
        targetId: r.target_id,
        targetLabel: r.target_label || undefined,
        metadata: safeParseJson(r.metadata, {}),
        createdAt: r.created_at,
      })),
      total: countRow?.cnt || 0,
      page,
      limit,
    };
  }

  // =========================================================================
  // AI TELEMETRY & SYSTEM ERROR MONITORING
  // =========================================================================
  logAIRequest(input: Omit<AIRequestLog, 'id' | 'createdAt'>): AIRequestLog {
    const record: AIRequestLog = {
      ...input,
      id: `air_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    try {
      this.conn.run(
        `INSERT INTO ai_request_logs (
          id, user_id, project_id, provider, model, task, status, error_code, error_message, latency_ms, prompt_tokens, completion_tokens, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          record.id,
          record.userId || null,
          record.projectId || null,
          record.provider,
          record.model,
          record.task,
          record.status,
          record.errorCode || null,
          record.errorMessage || null,
          Math.max(0, Math.round(record.latencyMs || 0)),
          record.promptTokens ?? null,
          record.completionTokens ?? null,
          record.createdAt,
        ]
      );
    } catch {
      // Non-blocking telemetry
    }
    return record;
  }

  getAIRequestLogs(limit: number = 50): AIRequestLog[] {
    const rows = this.conn.all('SELECT * FROM ai_request_logs ORDER BY created_at DESC LIMIT ?', [
      Math.min(200, Math.max(1, limit)),
    ]);
    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id || undefined,
      projectId: r.project_id || undefined,
      provider: r.provider,
      model: r.model,
      task: r.task,
      status: r.status,
      errorCode: r.error_code || undefined,
      errorMessage: r.error_message || undefined,
      latencyMs: r.latency_ms,
      promptTokens: r.prompt_tokens ?? undefined,
      completionTokens: r.completion_tokens ?? undefined,
      createdAt: r.created_at,
    }));
  }

  getAIStats() {
    const totals = this.conn.get(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) AS succeeded,
        SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS failed,
        AVG(latency_ms) AS avg_latency,
        SUM(COALESCE(prompt_tokens, 0)) AS total_prompt_tokens,
        SUM(COALESCE(completion_tokens, 0)) AS total_completion_tokens
       FROM ai_request_logs`
    ) as any;

    const byProvider = this.conn.all(
      `SELECT provider, model,
              COUNT(*) AS count,
              SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS failed,
              ROUND(AVG(latency_ms)) AS avg_latency_ms
       FROM ai_request_logs
       GROUP BY provider, model
       ORDER BY count DESC`
    ) as any[];

    return {
      totalRequests: totals?.total || 0,
      succeededRequests: totals?.succeeded || 0,
      failedRequests: totals?.failed || 0,
      averageLatencyMs: Math.round(totals?.avg_latency || 0),
      totalPromptTokens: totals?.total_prompt_tokens || 0,
      totalCompletionTokens: totals?.total_completion_tokens || 0,
      byProvider: byProvider.map((r) => ({
        provider: r.provider,
        model: r.model,
        count: r.count,
        failed: r.failed || 0,
        avgLatencyMs: r.avg_latency_ms || 0,
      })),
    };
  }

  logSystemError(input: Omit<SystemErrorLog, 'id' | 'createdAt'>): SystemErrorLog {
    const record: SystemErrorLog = {
      ...input,
      id: `err_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    try {
      this.conn.run(
        `INSERT INTO system_error_logs (id, category, endpoint, message, user_id, metadata, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          record.id,
          record.category,
          record.endpoint,
          record.message,
          record.userId || null,
          JSON.stringify(record.metadata || {}),
          record.createdAt,
        ]
      );
    } catch {
      // Non-blocking error telemetry
    }
    return record;
  }

  getSystemErrorLogs(options?: { category?: string; limit?: number }): SystemErrorLog[] {
    const limit = Math.min(200, Math.max(1, options?.limit || 50));
    const rows =
      options?.category && options.category !== 'all'
        ? this.conn.all('SELECT * FROM system_error_logs WHERE category = ? ORDER BY created_at DESC LIMIT ?', [
            options.category,
            limit,
          ])
        : this.conn.all('SELECT * FROM system_error_logs ORDER BY created_at DESC LIMIT ?', [limit]);

    return rows.map((r: any) => ({
      id: r.id,
      category: r.category,
      endpoint: r.endpoint,
      message: r.message,
      userId: r.user_id || undefined,
      metadata: safeParseJson(r.metadata, {}),
      createdAt: r.created_at,
    }));
  }

  // =========================================================================
  // CONTENT REPORTS & MODERATION
  // =========================================================================
  getContentReports(status?: string): ContentReport[] {
    const rows =
      status && status !== 'all'
        ? this.conn.all('SELECT * FROM content_reports WHERE status = ? ORDER BY created_at DESC', [status])
        : this.conn.all('SELECT * FROM content_reports ORDER BY created_at DESC');

    return rows.map((r: any) => ({
      id: r.id,
      reporterId: r.reporter_id,
      reporterEmail: r.reporter_email || undefined,
      targetType: r.target_type,
      targetId: r.target_id,
      targetTitle: r.target_title || undefined,
      reason: r.reason,
      status: r.status,
      moderatorNote: r.moderator_note || undefined,
      resolvedBy: r.resolved_by || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));
  }

  getContentReportById(id: string): ContentReport | undefined {
    const r = this.conn.get('SELECT * FROM content_reports WHERE id = ?', [id]) as any;
    if (!r) return undefined;
    return {
      id: r.id,
      reporterId: r.reporter_id,
      reporterEmail: r.reporter_email || undefined,
      targetType: r.target_type,
      targetId: r.target_id,
      targetTitle: r.target_title || undefined,
      reason: r.reason,
      status: r.status,
      moderatorNote: r.moderator_note || undefined,
      resolvedBy: r.resolved_by || undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  createContentReport(input: Omit<ContentReport, 'id' | 'status' | 'createdAt' | 'updatedAt'>): ContentReport {
    const now = new Date().toISOString();
    const record: ContentReport = {
      ...input,
      id: `rep_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    };
    this.conn.run(
      `INSERT INTO content_reports (id, reporter_id, reporter_email, target_type, target_id, target_title, reason, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.reporterId,
        record.reporterEmail || null,
        record.targetType,
        record.targetId,
        record.targetTitle || null,
        record.reason,
        record.status,
        record.createdAt,
        record.updatedAt,
      ]
    );
    return record;
  }

  updateContentReport(id: string, updates: Partial<ContentReport>): ContentReport | undefined {
    const existing = this.getContentReportById(id);
    if (!existing) return undefined;
    const merged: ContentReport = {
      ...existing,
      ...updates,
      id: existing.id,
      updatedAt: new Date().toISOString(),
    };
    this.conn.run(
      `UPDATE content_reports SET status = ?, moderator_note = ?, resolved_by = ?, updated_at = ? WHERE id = ?`,
      [merged.status, merged.moderatorNote || null, merged.resolvedBy || null, merged.updatedAt, id]
    );
    return merged;
  }

  // =========================================================================
  // PLATFORM SETTINGS
  // =========================================================================
  getPlatformSettings(): PlatformSettings {
    const row = this.conn.get('SELECT payload FROM platform_settings WHERE id = ?', [DEFAULT_SETTINGS_ID]) as {
      payload: string;
    } | null;
    if (row) {
      return JSON.parse(row.payload) as PlatformSettings;
    }
    return {
      id: DEFAULT_SETTINGS_ID,
      platformName: 'Research Intelligence OS',
      allowRegistration: true,
      maintenanceMode: false,
      requireEmailVerification: false,
      maxUploadSizeMb: 25,
      defaultAiAssistance: true,
      notificationsEnabled: true,
      announcementBanner: '',
      updatedAt: new Date().toISOString(),
    };
  }

  updatePlatformSettings(updates: Partial<PlatformSettings>, updatedBy?: string): PlatformSettings {
    const current = this.getPlatformSettings();
    const merged: PlatformSettings = {
      ...current,
      ...updates,
      id: DEFAULT_SETTINGS_ID,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy || current.updatedBy,
    };
    this.conn.run(
      `INSERT INTO platform_settings (id, payload, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      [DEFAULT_SETTINGS_ID, JSON.stringify(merged), merged.updatedAt]
    );
    return merged;
  }

  // =========================================================================
  // USER NOTIFICATIONS
  // =========================================================================
  getUserNotifications(userId: string, limit: number = 30): UserNotification[] {
    const rows = this.conn.all(
      'SELECT * FROM user_notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?',
      [userId, Math.min(100, limit)]
    );
    return rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      type: r.type,
      title: r.title,
      message: r.message,
      read: Boolean(r.read),
      linkSubView: r.link_sub_view || undefined,
      createdAt: r.created_at,
    }));
  }

  createUserNotification(input: Omit<UserNotification, 'id' | 'read' | 'createdAt'>): UserNotification {
    const record: UserNotification = {
      ...input,
      id: `ntf_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      read: false,
      createdAt: new Date().toISOString(),
    };
    try {
      this.conn.run(
        `INSERT INTO user_notifications (id, user_id, type, title, message, read, link_sub_view, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
        [record.id, record.userId, record.type, record.title, record.message, record.linkSubView || null, record.createdAt]
      );
    } catch {
      // Non-blocking
    }
    return record;
  }

  markNotificationRead(userId: string, notificationId: string): boolean {
    this.conn.run('UPDATE user_notifications SET read = 1 WHERE id = ? AND user_id = ?', [notificationId, userId]);
    return true;
  }

  markAllNotificationsRead(userId: string): boolean {
    this.conn.run('UPDATE user_notifications SET read = 1 WHERE user_id = ?', [userId]);
    return true;
  }

  // =========================================================================
  // PLATFORM-LEVEL ADMIN AGGREGATIONS (100% REAL DB QUERIES)
  // =========================================================================
  getPlatformStats() {
    const users = this.conn.get(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
        SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) AS inactive,
        SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) AS suspended,
        SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END) AS admins
       FROM users`
    ) as any;

    const papers = this.conn.get(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN source_provider = 'upload' THEN 1 ELSE 0 END) AS uploaded
       FROM papers`
    ) as any;

    const projects = this.conn.get('SELECT COUNT(*) AS total FROM projects') as any;
    const chunks = this.conn.get('SELECT COUNT(*) AS total FROM chunks') as any;
    const evidence = this.conn.get('SELECT COUNT(*) AS total FROM evidence') as any;
    const sessions = this.conn.get('SELECT COUNT(*) AS total FROM chat_sessions') as any;
    const messages = this.conn.get('SELECT COUNT(*) AS total FROM chat_messages') as any;
    const openReports = this.conn.get(`SELECT COUNT(*) AS total FROM content_reports WHERE status = 'open'`) as any;
    const pdfErrors = this.conn.get(
      `SELECT COUNT(*) AS total FROM system_error_logs WHERE category = 'pdf_processing'`
    ) as any;
    const apiErrors = this.conn.get(
      `SELECT COUNT(*) AS total FROM system_error_logs WHERE category = 'api_error'`
    ) as any;
    const aiStats = this.getAIStats();

    return {
      users: {
        total: users?.total || 0,
        active: users?.active || 0,
        inactive: users?.inactive || 0,
        suspended: users?.suspended || 0,
        admins: users?.admins || 0,
      },
      papers: {
        total: papers?.total || 0,
        uploaded: papers?.uploaded || 0,
      },
      projects: projects?.total || 0,
      chunks: chunks?.total || 0,
      evidence: evidence?.total || 0,
      chatSessions: sessions?.total || 0,
      chatMessages: messages?.total || 0,
      openReports: openReports?.total || 0,
      ai: aiStats,
      errors: {
        pdfProcessingFailures: pdfErrors?.total || 0,
        apiErrors: apiErrors?.total || 0,
      },
    };
  }
}

export const db = new DatabaseService();
