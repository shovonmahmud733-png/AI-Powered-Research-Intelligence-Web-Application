import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const action = url.searchParams.get('action') || undefined;
  const targetType = url.searchParams.get('targetType') || undefined;
  const page = parseInt(url.searchParams.get('page') || '1', 10);
  const limit = parseInt(url.searchParams.get('limit') || '25', 10);

  const result = db.getAuditLogs({ action, targetType, page, limit });

  return NextResponse.json({
    logs: result.logs,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: Math.max(1, Math.ceil(result.total / result.limit)),
    },
  });
}
