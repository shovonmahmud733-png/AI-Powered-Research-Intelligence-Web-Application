import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin, sanitizeUser } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const search = url.searchParams.get('search') || undefined;
  const role = url.searchParams.get('role') || undefined;
  const status = url.searchParams.get('status') || undefined;
  const page = parseInt(url.searchParams.get('page') || '1', 10);
  const limit = parseInt(url.searchParams.get('limit') || '20', 10);

  const result = db.getUsersPaginated({ search, role, status, page, limit });

  const enrichedUsers = result.users.map((u) => {
    const ownedProjects = db.getUserProjects(u.id);
    let uploadedPapersCount = 0;
    for (const proj of ownedProjects) {
      uploadedPapersCount += db.getPapers(proj.id).filter((p) => p.sourceProvider === 'upload').length;
    }
    return {
      ...sanitizeUser(u),
      stats: {
        projectCount: ownedProjects.length,
        uploadedPapersCount,
      },
    };
  });

  return NextResponse.json({
    users: enrichedUsers,
    pagination: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    },
  });
}
