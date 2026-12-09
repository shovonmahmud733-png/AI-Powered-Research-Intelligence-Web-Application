import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const type = url.searchParams.get('type') || undefined;
  const limit = parseInt(url.searchParams.get('limit') || '30', 10);
  const offset = parseInt(url.searchParams.get('offset') || '0', 10);

  const activities = db.getActivityLogs({
    userId: auth.user.id,
    type,
    limit,
    offset,
  });

  return NextResponse.json({
    activities,
    count: activities.length,
  });
}
