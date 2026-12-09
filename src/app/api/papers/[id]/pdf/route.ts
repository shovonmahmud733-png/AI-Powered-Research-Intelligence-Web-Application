import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getSessionUser } from '@/lib/auth/session';
import { readUploadedPdf } from '@/lib/storage/pdfStorage';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  await db.ensureReady();
  const { id } = await context.params;
  const paper = db.getPaperById(id);
  if (!paper) {
    return NextResponse.json({ error: 'Paper not found.' }, { status: 404 });
  }

  const user = getSessionUser(req);
  if (!db.isProjectAccessible(paper.projectId, user?.id)) {
    return NextResponse.json(
      { error: 'Forbidden: Access denied to this paper.' },
      { status: 403 }
    );
  }

  const pdfBuffer = await readUploadedPdf(paper.id, {
    storageProvider: paper.storageProvider,
    storageBucket: paper.storageBucket,
    storageKey: paper.storageKey,
  });
  if (!pdfBuffer) {
    return NextResponse.json(
      { error: 'PDF binary is not stored for this paper (demo or external metadata record).' },
      { status: 404 }
    );
  }

  const filename = (paper.pdfFileName || `${paper.id}.pdf`).replace(/[^\w.-]/g, '_');
  return new NextResponse(new Uint8Array(pdfBuffer), {
    status: 200,
    headers: {
      'Content-Type': paper.storageMimeType || 'application/pdf',
      'Content-Disposition': `inline; filename="${filename}"`,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
