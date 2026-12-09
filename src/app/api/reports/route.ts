import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const { targetType, targetId, targetTitle, reason } = body;

    if (!targetType || !targetId || !reason || String(reason).trim().length < 5) {
      return NextResponse.json(
        { error: 'targetType, targetId, and a descriptive reason (min 5 chars) are required' },
        { status: 400 }
      );
    }

    const report = db.createContentReport({
      reporterId: auth.user.id,
      reporterEmail: auth.user.email,
      targetType,
      targetId: String(targetId),
      targetTitle: targetTitle ? String(targetTitle) : undefined,
      reason: String(reason).trim().slice(0, 1000),
    });

    return NextResponse.json({ report }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to submit report' }, { status: 500 });
  }
}
