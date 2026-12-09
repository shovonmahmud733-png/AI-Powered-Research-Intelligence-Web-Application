import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const settings = db.getPlatformSettings();
  return NextResponse.json({
    platformName: settings.platformName,
    allowRegistration: settings.allowRegistration,
    maintenanceMode: settings.maintenanceMode,
    announcementBanner: settings.announcementBanner,
    maxUploadSizeMb: settings.maxUploadSizeMb,
  });
}
