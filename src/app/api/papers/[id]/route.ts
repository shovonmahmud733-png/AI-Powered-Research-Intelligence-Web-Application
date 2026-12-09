import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth/session';
import { deleteUploadedPdf } from '@/lib/storage/pdfStorage';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const paper = db.getPaperById(id);
  if (!paper) {
    return NextResponse.json({ error: 'Paper not found' }, { status: 404 });
  }

  const user = getSessionUser(req);
  if (!db.isProjectAccessible(paper.projectId, user?.id)) {
    return NextResponse.json(
      { error: 'Forbidden: Access denied to this paper' },
      { status: 403 }
    );
  }

  const analysis = db.getAnalysisByPaper(id);
  const chunks = db.getChunksByPaper(id);

  return NextResponse.json({
    paper,
    analysis,
    chunksCount: chunks.length,
    chunksSummary: chunks.map((c) => ({
      id: c.id,
      pageNumber: c.pageNumber,
      sectionName: c.sectionName,
      length: c.content.length,
    })),
  });
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const paper = db.getPaperById(id);
    if (!paper) {
      return NextResponse.json({ error: 'Paper not found' }, { status: 404 });
    }

    const user = getSessionUser(req);
    if (!db.isProjectAccessible(paper.projectId, user?.id)) {
      return NextResponse.json(
        { error: 'Forbidden: You do not have permission to modify this paper' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const updated = db.updatePaper(id, body);
    return NextResponse.json({ paper: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await db.ensureReady();
    const { id } = await params;
    const cleanId = decodeURIComponent(id).trim();
    const paper = db.getPaperById(cleanId);
    if (paper) {
      const user = getSessionUser(req);
      if (!db.isProjectAccessible(paper.projectId, user?.id)) {
        return NextResponse.json(
          { error: 'Forbidden: You do not have permission to delete this paper' },
          { status: 403 }
        );
      }
      await deleteUploadedPdf(paper.id, {
        storageProvider: paper.storageProvider,
        storageBucket: paper.storageBucket,
        storageKey: paper.storageKey,
      });
    }

    db.deletePaper(cleanId);
    await db.flushWrites();
    return NextResponse.json(
      { success: true, deletedId: cleanId },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
