import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getUploadStorageStatus } from '@/lib/storage/pdfStorage';

export const dynamic = 'force-dynamic';

export async function GET() {
  await db.ensureReady();
  const dbHealth = await db.getDatabaseHealthAsync();
  const uploads = getUploadStorageStatus();
  const host = process.env.RENDER ? 'render' : process.env.VERCEL ? 'vercel' : 'local';

  const payload = {
    status: dbHealth.connected ? 'ok' : 'degraded',
    service: 'research-intelligence-backend',
    host,
    commit: process.env.RENDER_GIT_COMMIT || process.env.VERCEL_GIT_COMMIT_SHA || null,
    environment: process.env.NODE_ENV || 'development',
    uptimeSeconds: Math.round(process.uptime()),
    database: dbHealth,
    uploads,
    timestamp: new Date().toISOString(),
  };

  return NextResponse.json(payload, { status: dbHealth.connected ? 200 : 503 });
}
