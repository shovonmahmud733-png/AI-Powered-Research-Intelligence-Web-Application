import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  await db.ensureReady();
  const settings = db.getPlatformSettings();
  return NextResponse.json({
    platformName: settings.platformName,
    allowRegistration: settings.allowRegistration,
    maintenanceMode: settings.maintenanceMode,
    announcementBanner: settings.announcementBanner,
    maxUploadSizeMb: settings.maxUploadSizeMb,
    backendHost: process.env.RENDER ? 'render' : process.env.VERCEL ? 'vercel' : 'local',
    deploymentCommit: process.env.RENDER_GIT_COMMIT || process.env.VERCEL_GIT_COMMIT_SHA || null,
    deploymentEnv: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
  });
}
