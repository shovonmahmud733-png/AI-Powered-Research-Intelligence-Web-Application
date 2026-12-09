import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin, sanitizeUser } from '@/lib/auth/session';
import { getAIProvidersStatus } from '@/lib/ai/providerStatus';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  await db.ensureReady();
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const stats = db.getPlatformStats();
  const dbHealth = await db.getDatabaseHealthAsync();
  const recentUsers = db.getUsersPaginated({ page: 1, limit: 8 }).users.map(sanitizeUser);
  const recentActivities = db.getActivityLogs({ limit: 15 });
  const recentAuditLogs = db.getAuditLogs({ page: 1, limit: 10 }).logs;
  const providers = getAIProvidersStatus();

  return NextResponse.json({
    stats,
    health: {
      database: dbHealth,
      providers,
      runtime: {
        nodeVersion: process.version,
        environment: process.env.NODE_ENV || 'development',
        uptimeSeconds: Math.round(process.uptime()),
      },
    },
    recentUsers,
    recentActivities,
    recentAuditLogs,
  });
}
