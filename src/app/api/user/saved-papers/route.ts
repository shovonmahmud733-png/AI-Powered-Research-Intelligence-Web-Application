import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  const savedPapers = db.getSavedPapers(auth.user.id);
  return NextResponse.json({ savedPapers });
}

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const { paperId, notes, tags } = body;

    if (!paperId) {
      return NextResponse.json({ error: 'paperId is required' }, { status: 400 });
    }

    const paper = db.getPaperById(paperId);
    if (!paper) {
      return NextResponse.json({ error: 'Paper not found' }, { status: 404 });
    }

    if (!db.isProjectAccessible(paper.projectId, auth.user.id)) {
      return NextResponse.json(
        { error: 'Forbidden: Cannot save a paper from another user’s private project' },
        { status: 403 }
      );
    }

    const saved = db.savePaperForUser(
      auth.user.id,
      paper.id,
      paper.projectId,
      notes ? String(notes).trim() : '',
      Array.isArray(tags) ? tags.map(String) : []
    );

    db.logActivity({
      userId: auth.user.id,
      projectId: paper.projectId,
      type: 'paper_saved',
      title: `Saved paper "${paper.title.substring(0, 70)}"`,
    });

    return NextResponse.json({ savedPaper: { ...saved, paper } }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to save paper' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const paperId = url.searchParams.get('paperId');
  if (!paperId) {
    return NextResponse.json({ error: 'paperId is required' }, { status: 400 });
  }

  db.removeSavedPaper(auth.user.id, paperId);
  return NextResponse.json({ success: true });
}
