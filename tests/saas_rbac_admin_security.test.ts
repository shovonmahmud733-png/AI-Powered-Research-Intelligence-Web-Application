import { describe, it, expect } from 'vitest';
import { db } from '../src/lib/db';
import { resetRateLimits } from '../src/lib/security/rateLimit';
import { GET as healthGET } from '../src/app/health/route';
import { POST as registerPOST } from '../src/app/api/auth/register/route';
import { POST as loginPOST } from '../src/app/api/auth/login/route';
import { GET as meGET, PUT as mePUT } from '../src/app/api/auth/me/route';
import { GET as adminOverviewGET } from '../src/app/api/admin/overview/route';
import { GET as adminUsersGET } from '../src/app/api/admin/users/route';
import {
  GET as adminUserDetailGET,
  PATCH as adminUserPATCH,
  DELETE as adminUserDELETE,
} from '../src/app/api/admin/users/[id]/route';
import { GET as adminContentGET, PATCH as adminContentPATCH } from '../src/app/api/admin/content/route';
import { GET as adminMonitoringGET } from '../src/app/api/admin/monitoring/route';
import { GET as adminSettingsGET, PUT as adminSettingsPUT } from '../src/app/api/admin/settings/route';
import { GET as adminAuditGET } from '../src/app/api/admin/audit-logs/route';
import { GET as collectionsGET, POST as collectionsPOST, DELETE as collectionsDELETE } from '../src/app/api/user/collections/route';
import { GET as savedPapersGET, POST as savedPapersPOST, DELETE as savedPapersDELETE } from '../src/app/api/user/saved-papers/route';
import { GET as activityGET } from '../src/app/api/user/activity/route';
import { GET as notificationsGET, PATCH as notificationsPATCH } from '../src/app/api/user/notifications/route';
import { POST as reportsPOST } from '../src/app/api/reports/route';
import { POST as projectsPOST } from '../src/app/api/projects/route';
import { POST as papersPOST } from '../src/app/api/papers/route';
import { POST as experimentsPOST, PUT as experimentsPUT, DELETE as experimentsDELETE } from '../src/app/api/experiments/route';
import { POST as uploadPOST } from '../src/app/api/documents/upload/route';

describe('Production SaaS RBAC, Admin Panel, Security, IDOR & Persistence Suite', () => {
  const ts = Date.now();
  const user1Email = `saas_u1_${ts}@mit.edu`;
  const user2Email = `saas_u2_${ts}@berkeley.edu`;
  const password = 'ProductionPassword2026!';

  let adminToken = '';
  let adminId = '';
  let user1Token = '';
  let user1Id = '';
  let user2Token = '';
  let user2Id = '';
  let user1ProjectId = '';
  let user1PaperId = '';
  let user1ExperimentId = '';
  let user1CollectionId = '';
  let createdReportId = '';

  describe('1. Relational SQLite Persistence & Health Check', () => {
    it('confirms SQLite relational engine is connected with applied schema migrations', () => {
      const health = db.getDatabaseHealth();
      expect(health.connected).toBe(true);
      expect(health.engine).toContain('SQLite');
      expect(health.schemaVersion).toBe('001_initial_relational_schema');
    });
  });

  describe('2. RBAC Registration, Self-Escalation Protection & Admin Login', () => {
    it('forces role=USER on registration even if client sends role=ADMIN', async () => {
      const req = new Request('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Dr. Alice Researcher',
          email: user1Email,
          password,
          role: 'ADMIN', // Escalation attempt
          institution: 'MIT CSAIL',
          fieldOfStudy: 'Machine Learning',
          researchInterests: ['RAG', 'Formal Verification'],
        }),
      });
      const res = await registerPOST(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.user.role).toBe('USER');
      expect(data.user.status).toBe('active');
      expect(data.user.passwordHash).toBeUndefined();
      user1Token = data.token;
      user1Id = data.user.id;
    });

    it('registers User 2 for isolation and IDOR tests', async () => {
      const req = new Request('http://localhost:3000/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Dr. Bob Reviewer',
          email: user2Email,
          password,
          institution: 'UC Berkeley',
          fieldOfStudy: 'Bioinformatics',
        }),
      });
      const res = await registerPOST(req);
      expect(res.status).toBe(201);
      const data = await res.json();
      user2Token = data.token;
      user2Id = data.user.id;
    });

    it('blocks users from elevating their own role or modifying account status via PUT /api/auth/me', async () => {
      const req = new Request('http://localhost:3000/api/auth/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user1Token}`,
        },
        body: JSON.stringify({ role: 'ADMIN' }),
      });
      const res = await mePUT(req);
      expect(res.status).toBe(403);
    });

    it('updates permitted profile fields including researchInterests, bio, and notification preferences', async () => {
      const req = new Request('http://localhost:3000/api/auth/me', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user1Token}`,
        },
        body: JSON.stringify({
          bio: 'Investigating verifiable scientific reasoning systems.',
          researchInterests: ['Grounded RAG', 'Clinical NLP', 'PRISMA'],
          preferences: {
            notifications: { emailDigests: false, securityAlerts: true },
          },
        }),
      });
      const res = await mePUT(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.user.bio).toContain('verifiable scientific reasoning');
      expect(data.user.researchInterests).toContain('Grounded RAG');
    });

    it('authenticates seeded Platform Administrator account with ADMIN role', async () => {
      const req = new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: process.env.ADMIN_SEED_EMAIL || 'admin@researchos.edu',
          password: process.env.ADMIN_SEED_PASSWORD || 'AdminSecure2026!',
        }),
      });
      const res = await loginPOST(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.user.role).toBe('ADMIN');
      adminToken = data.token;
      adminId = data.user.id;
    });
  });

  describe('3. Server-Side Admin Access Separation (401 & 403 Enforcement)', () => {
    it('blocks unauthenticated access to Admin APIs with HTTP 401', async () => {
      const resOverview = await adminOverviewGET(new Request('http://localhost:3000/api/admin/overview'));
      const resUsers = await adminUsersGET(new Request('http://localhost:3000/api/admin/users'));
      const resMonitoring = await adminMonitoringGET(new Request('http://localhost:3000/api/admin/monitoring'));
      expect(resOverview.status).toBe(401);
      expect(resUsers.status).toBe(401);
      expect(resMonitoring.status).toBe(401);
    });

    it('blocks regular USER accounts from all Admin APIs with HTTP 403', async () => {
      const headers = { Authorization: `Bearer ${user1Token}` };
      expect((await adminOverviewGET(new Request('http://localhost:3000/api/admin/overview', { headers }))).status).toBe(403);
      expect((await adminUsersGET(new Request('http://localhost:3000/api/admin/users', { headers }))).status).toBe(403);
      expect((await adminContentGET(new Request('http://localhost:3000/api/admin/content', { headers }))).status).toBe(403);
      expect((await adminMonitoringGET(new Request('http://localhost:3000/api/admin/monitoring', { headers }))).status).toBe(403);
      expect((await adminSettingsGET(new Request('http://localhost:3000/api/admin/settings', { headers }))).status).toBe(403);
      expect((await adminAuditGET(new Request('http://localhost:3000/api/admin/audit-logs', { headers }))).status).toBe(403);
    });
  });

  describe('4. User Panel Collections, Saved Papers, Activity, Notifications & IDOR Hardening', () => {
    it('creates private project, paper, and experiment for User 1', async () => {
      const projRes = await projectsPOST(
        new Request('http://localhost:3000/api/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` },
          body: JSON.stringify({ title: 'User 1 Private Study', researchField: 'AI Safety' }),
        })
      );
      expect(projRes.status).toBe(201);
      user1ProjectId = (await projRes.json()).project.id;

      const paperRes = await papersPOST(
        new Request('http://localhost:3000/api/papers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` },
          body: JSON.stringify({
            projectId: user1ProjectId,
            title: 'Private Alignment Benchmark 2026',
            authors: ['Alice Researcher'],
          }),
        })
      );
      expect(paperRes.status).toBe(201);
      user1PaperId = (await paperRes.json()).paper.id;

      const expRes = await experimentsPOST(
        new Request('http://localhost:3000/api/experiments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` },
          body: JSON.stringify({
            projectId: user1ProjectId,
            name: 'Baseline Run 1',
            model: 'Llama-3',
          }),
        })
      );
      expect(expRes.status).toBe(201);
      user1ExperimentId = (await expRes.json()).experiment.id;
    });

    it('blocks User 2 from modifying or deleting User 1’s private experiment (IDOR fix)', async () => {
      const putRes = await experimentsPUT(
        new Request('http://localhost:3000/api/experiments', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user2Token}` },
          body: JSON.stringify({ id: user1ExperimentId, name: 'Tampered Run' }),
        })
      );
      expect(putRes.status).toBe(403);

      const delRes = await experimentsDELETE(
        new Request(`http://localhost:3000/api/experiments?id=${user1ExperimentId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${user2Token}` },
        })
      );
      expect(delRes.status).toBe(403);
    });

    it('supports User 1 Collections, Saved Papers, Activity Logs, and Notifications with cross-user isolation', async () => {
      // Create Collection
      const colRes = await collectionsPOST(
        new Request('http://localhost:3000/api/user/collections', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` },
          body: JSON.stringify({ name: 'Core Benchmarks', paperIds: [user1PaperId] }),
        })
      );
      expect(colRes.status).toBe(201);
      user1CollectionId = (await colRes.json()).collection.id;

      // User 2 cannot delete User 1's collection
      const forbidColDel = await collectionsDELETE(
        new Request(`http://localhost:3000/api/user/collections?id=${user1CollectionId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${user2Token}` },
        })
      );
      expect(forbidColDel.status).toBe(403);

      // Save Paper for User 1
      const saveRes = await savedPapersPOST(
        new Request('http://localhost:3000/api/user/saved-papers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` },
          body: JSON.stringify({ paperId: user1PaperId, notes: 'Key baseline reference' }),
        })
      );
      expect(saveRes.status).toBe(201);

      // User 2 cannot save User 1's private paper
      const forbidSave = await savedPapersPOST(
        new Request('http://localhost:3000/api/user/saved-papers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user2Token}` },
          body: JSON.stringify({ paperId: user1PaperId }),
        })
      );
      expect(forbidSave.status).toBe(403);

      // Verify Activity & Notifications exist for User 1
      const actRes = await activityGET(
        new Request('http://localhost:3000/api/user/activity', {
          headers: { Authorization: `Bearer ${user1Token}` },
        })
      );
      expect(actRes.status).toBe(200);
      expect((await actRes.json()).activities.length).toBeGreaterThan(0);

      const notifRes = await notificationsGET(
        new Request('http://localhost:3000/api/user/notifications', {
          headers: { Authorization: `Bearer ${user1Token}` },
        })
      );
      expect(notifRes.status).toBe(200);
      expect((await notifRes.json()).notifications.length).toBeGreaterThan(0);

      // Mark notifications read
      const markReadRes = await notificationsPATCH(
        new Request('http://localhost:3000/api/user/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` },
          body: JSON.stringify({ markAllRead: true }),
        })
      );
      expect(markReadRes.status).toBe(200);
      expect((await markReadRes.json()).unreadCount).toBe(0);

      // Verify lists & clean up saved paper
      expect((await collectionsGET(new Request('http://localhost:3000/api/user/collections', { headers: { Authorization: `Bearer ${user1Token}` } }))).status).toBe(200);
      expect((await savedPapersGET(new Request('http://localhost:3000/api/user/saved-papers', { headers: { Authorization: `Bearer ${user1Token}` } }))).status).toBe(200);
      expect((await savedPapersDELETE(new Request(`http://localhost:3000/api/user/saved-papers?paperId=${user1PaperId}`, { method: 'DELETE', headers: { Authorization: `Bearer ${user1Token}` } }))).status).toBe(200);
    });
  });

  describe('5. Admin Management Workflows, Content Moderation, Telemetry & Audit Logs', () => {
    it('returns real database statistics on GET /api/admin/overview', async () => {
      const res = await adminOverviewGET(
        new Request('http://localhost:3000/api/admin/overview', {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.stats.users.total).toBeGreaterThanOrEqual(3);
      expect(data.health.database.connected).toBe(true);
    });

    it('suspends User 2, blocks their active token & login, then restores them', async () => {
      // Suspend User 2
      const suspendRes = await adminUserPATCH(
        new Request(`http://localhost:3000/api/admin/users/${user2Id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ status: 'suspended' }),
        }),
        { params: Promise.resolve({ id: user2Id }) }
      );
      expect(suspendRes.status).toBe(200);
      expect((await suspendRes.json()).user.status).toBe('suspended');

      // Suspended user cannot access /api/auth/me with existing token
      const blockedMe = await meGET(
        new Request('http://localhost:3000/api/auth/me', {
          headers: { Authorization: `Bearer ${user2Token}` },
        })
      );
      expect(blockedMe.status).toBe(401);

      // Suspended user cannot log in
      const blockedLogin = await loginPOST(
        new Request('http://localhost:3000/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: user2Email, password }),
        })
      );
      expect(blockedLogin.status).toBe(403);

      // Restore User 2
      const restoreRes = await adminUserPATCH(
        new Request(`http://localhost:3000/api/admin/users/${user2Id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ status: 'active' }),
        }),
        { params: Promise.resolve({ id: user2Id }) }
      );
      expect(restoreRes.status).toBe(200);
    });

    it('changes user role via authorized Admin workflow and inspects user detail', async () => {
      const promoteRes = await adminUserPATCH(
        new Request(`http://localhost:3000/api/admin/users/${user2Id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ role: 'ADMIN' }),
        }),
        { params: Promise.resolve({ id: user2Id }) }
      );
      expect(promoteRes.status).toBe(200);
      expect((await promoteRes.json()).user.role).toBe('ADMIN');

      const detailRes = await adminUserDetailGET(
        new Request(`http://localhost:3000/api/admin/users/${user1Id}`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        { params: Promise.resolve({ id: user1Id }) }
      );
      expect(detailRes.status).toBe(200);
      const detail = await detailRes.json();
      expect(detail.user.id).toBe(user1Id);
      expect(detail.projects.length).toBeGreaterThanOrEqual(1);
    });

    it('logs PDF upload failure telemetry and surfaces it in Admin Monitoring', async () => {
      const formData = new FormData();
      const badFile = new File(['not a pdf'], 'malicious.exe', { type: 'application/octet-stream' });
      formData.append('file', badFile);
      formData.append('projectId', user1ProjectId);

      const uploadRes = await uploadPOST(
        new Request('http://localhost:3000/api/documents/upload', {
          method: 'POST',
          headers: { Authorization: `Bearer ${user1Token}` },
          body: formData,
        })
      );
      expect(uploadRes.status).toBe(400);

      const monRes = await adminMonitoringGET(
        new Request('http://localhost:3000/api/admin/monitoring', {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );
      expect(monRes.status).toBe(200);
      const mon = await monRes.json();
      expect(mon.errors.pdfProcessing.length).toBeGreaterThan(0);
    });

    it('submits and moderates a content report and enforces registration toggle', async () => {
      const repRes = await reportsPOST(
        new Request('http://localhost:3000/api/reports', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user1Token}` },
          body: JSON.stringify({
            targetType: 'paper',
            targetId: 'paper-demo-01',
            targetTitle: 'Demo Paper',
            reason: 'Metadata citation count requires verification',
          }),
        })
      );
      expect(repRes.status).toBe(201);
      createdReportId = (await repRes.json()).report.id;

      const modRes = await adminContentPATCH(
        new Request('http://localhost:3000/api/admin/content', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            actionType: 'moderate_report',
            reportId: createdReportId,
            status: 'resolved',
            moderatorNote: 'Verified metadata against Crossref.',
          }),
        })
      );
      expect(modRes.status).toBe(200);

      // Disable registrations via Admin settings -> new registration blocked with 403
      const disableRes = await adminSettingsPUT(
        new Request('http://localhost:3000/api/admin/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ allowRegistration: false }),
        })
      );
      expect(disableRes.status).toBe(200);

      const blockedReg = await registerPOST(
        new Request('http://localhost:3000/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Blocked Signup',
            email: `blocked_${ts}@test.edu`,
            password,
          }),
        })
      );
      expect(blockedReg.status).toBe(403);

      // Re-enable registrations
      const enableRes = await adminSettingsPUT(
        new Request('http://localhost:3000/api/admin/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ allowRegistration: true }),
        })
      );
      expect(enableRes.status).toBe(200);
    });

    it('deletes test users via Admin API and verifies immutable audit trail', async () => {
      // Prevent admin self-deletion
      const selfDel = await adminUserDELETE(
        new Request(`http://localhost:3000/api/admin/users/${adminId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        { params: Promise.resolve({ id: adminId }) }
      );
      expect(selfDel.status).toBe(400);

      // Delete User 1 and User 2 cleanly
      const del1 = await adminUserDELETE(
        new Request(`http://localhost:3000/api/admin/users/${user1Id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        { params: Promise.resolve({ id: user1Id }) }
      );
      expect(del1.status).toBe(200);

      const del2 = await adminUserDELETE(
        new Request(`http://localhost:3000/api/admin/users/${user2Id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        { params: Promise.resolve({ id: user2Id }) }
      );
      expect(del2.status).toBe(200);

      // Verify Audit Logs captured role changes, suspension, settings, moderation, and deletion
      const auditRes = await adminAuditGET(
        new Request('http://localhost:3000/api/admin/audit-logs?limit=50', {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      );
      expect(auditRes.status).toBe(200);
      const auditData = await auditRes.json();
      const actions = auditData.logs.map((l: any) => l.action);
      expect(actions).toContain('user_suspended');
      expect(actions).toContain('user_restored');
      expect(actions).toContain('user_role_changed');
      expect(actions).toContain('settings_updated');
      expect(actions).toContain('user_deleted');
    });

    it('enforces rate limiting on sensitive login endpoint when triggered', async () => {
      resetRateLimits();
      let got429 = false;
      for (let i = 0; i < 30; i++) {
        const res = await loginPOST(
          new Request('http://localhost:3000/api/auth/login', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-test-rate-limit': 'true',
              'x-forwarded-for': '198.51.100.77',
            },
            body: JSON.stringify({ email: 'nobody@test.edu', password: 'wrong' }),
          })
        );
        if (res.status === 429) {
          got429 = true;
          break;
        }
      }
      expect(got429).toBe(true);
      resetRateLimits();
    });

    it('exposes /health endpoint with relational database and upload storage status for Render', async () => {
      const res = await healthGET();
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.status).toBe('ok');
      expect(body.database.connected).toBe(true);
      expect(body.uploads).toBeDefined();
      expect(typeof body.uploads.writable).toBe('boolean');
    });
  });
});
