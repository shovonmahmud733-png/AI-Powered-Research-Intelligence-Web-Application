import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

/**
 * Admin Research Content Management (Metadata & Moderation Only).
 * Privacy Policy: Never returns private document chunk text or private user chat transcripts.
 */
export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const search = url.searchParams.get('search') || undefined;
  const sourceProvider = url.searchParams.get('sourceProvider') || undefined;
  const page = parseInt(url.searchParams.get('page') || '1', 10);
  const limit = parseInt(url.searchParams.get('limit') || '20', 10);

  const papersResult = db.getAllPapersPaginated({ search, sourceProvider, page, limit });
  const projectsResult = db.getAllProjectsPaginated({ search, page, limit });
  const reports = db.getContentReports();

  return NextResponse.json({
    privacyNotice:
      'Platform content governance displays metadata only. Private PDF full-text chunks and private AI conversations remain isolated from administrative browsing.',
    papers: papersResult.papers,
    papersTotal: papersResult.total,
    projects: projectsResult.projects.map((p) => ({
      id: p.id,
      title: p.title,
      researchField: p.researchField,
      status: p.status || 'active',
      isDemo: Boolean(p.isDemo),
      ownerEmail: p.ownerEmail,
      ownerName: p.ownerName,
      paperCount: p.paperCount,
      createdAt: p.createdAt,
    })),
    projectsTotal: projectsResult.total,
    reports,
  });
}

export async function PATCH(req: Request) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const { actionType, reportId, status, moderatorNote, projectId, isDemo } = body;

    if (actionType === 'moderate_report' && reportId) {
      if (!['open', 'under_review', 'resolved', 'dismissed'].includes(status)) {
        return NextResponse.json({ error: 'Invalid report status' }, { status: 400 });
      }
      const updated = db.updateContentReport(reportId, {
        status,
        moderatorNote: moderatorNote ? String(moderatorNote).trim() : undefined,
        resolvedBy: auth.user.email,
      });
      if (!updated) {
        return NextResponse.json({ error: 'Report not found' }, { status: 404 });
      }

      db.logAudit({
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        actorName: auth.user.name,
        action: 'report_resolved',
        targetType: 'report',
        targetId: reportId,
        targetLabel: updated.targetTitle || updated.targetId,
        metadata: { status, moderatorNote },
      });

      return NextResponse.json({ success: true, report: updated });
    }

    if (actionType === 'toggle_public_resource' && projectId) {
      const proj = db.getProjectById(projectId);
      if (!proj) {
        return NextResponse.json({ error: 'Project not found' }, { status: 404 });
      }
      const updated = db.updateProject(projectId, { isDemo: Boolean(isDemo) });

      db.logAudit({
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        actorName: auth.user.name,
        action: 'content_moderated',
        targetType: 'project',
        targetId: projectId,
        targetLabel: proj.title,
        metadata: { isSharedPublicResource: Boolean(isDemo) },
      });

      return NextResponse.json({ success: true, project: updated });
    }

    return NextResponse.json({ error: 'Unsupported moderation action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Moderation failed' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const targetType = url.searchParams.get('targetType');
  const targetId = url.searchParams.get('targetId');

  if (!targetType || !targetId) {
    return NextResponse.json({ error: 'targetType and targetId are required' }, { status: 400 });
  }

  if (targetType === 'paper') {
    const paper = db.getPaperById(targetId);
    if (!paper) return NextResponse.json({ error: 'Paper not found' }, { status: 404 });
    db.deletePaper(targetId);
    db.logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorName: auth.user.name,
      action: 'content_moderated',
      targetType: 'paper',
      targetId,
      targetLabel: paper.title,
      metadata: { operation: 'deleted_by_admin' },
    });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: 'Unsupported deletion targetType' }, { status: 400 });
}
