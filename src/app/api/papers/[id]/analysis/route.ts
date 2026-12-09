import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { extractionAgent } from '@/lib/ai/agents';
import { getSessionUser } from '@/lib/auth/session';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const paper = db.getPaperById(id);
  if (paper) {
    const user = getSessionUser(req);
    if (!db.isProjectAccessible(paper.projectId, user?.id)) {
      return NextResponse.json({ error: 'Forbidden: Access denied to paper analysis' }, { status: 403 });
    }
  }
  const analysis = db.getAnalysisByPaper(id);
  if (!analysis) {
    return NextResponse.json({ error: 'No structured analysis exists yet for this paper' }, { status: 404 });
  }
  return NextResponse.json({ analysis });
}

export async function POST(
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
      return NextResponse.json({ error: 'Forbidden: Access denied to analyze this paper' }, { status: 403 });
    }

    let chunks = db.getChunksByPaper(id);
    if (chunks.length === 0) {
      chunks = [
        {
          id: `virtual-${id}-1`,
          paperId: id,
          pageNumber: 1,
          sectionName: 'Abstract',
          chunkIndex: 0,
          content: paper.abstract,
        },
      ];
    }

    const analysis = await extractionAgent.extractStructuredAnalysis(id, paper.title, chunks);
    db.saveAnalysis(analysis);

    if (user?.id) {
      db.logActivity({
        userId: user.id,
        projectId: paper.projectId,
        type: 'analysis_run',
        title: `Ran 13-dimension analysis on "${paper.title.substring(0, 60)}"`,
      });
    }

    return NextResponse.json({ analysis });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
