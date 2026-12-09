import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/session';
import { getAIProvidersStatus } from '@/lib/ai/providerStatus';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const settings = db.getPlatformSettings();
  const providers = getAIProvidersStatus();

  return NextResponse.json({
    settings,
    providers,
    securityNotes:
      'API keys and database credentials are managed exclusively via server-side environment variables and are never stored in the database or sent to browser clients.',
  });
}

export async function PUT(req: Request) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const updates: Record<string, any> = {};

    if (body.platformName !== undefined) {
      const cleanName = String(body.platformName).trim();
      if (cleanName.length < 2) {
        return NextResponse.json({ error: 'Platform name must be at least 2 characters' }, { status: 400 });
      }
      updates.platformName = cleanName.slice(0, 120);
    }

    if (typeof body.allowRegistration === 'boolean') {
      updates.allowRegistration = body.allowRegistration;
    }

    if (typeof body.maintenanceMode === 'boolean') {
      updates.maintenanceMode = body.maintenanceMode;
    }

    if (typeof body.requireEmailVerification === 'boolean') {
      updates.requireEmailVerification = body.requireEmailVerification;
    }

    if (body.maxUploadSizeMb !== undefined) {
      const mb = Number(body.maxUploadSizeMb);
      if (isNaN(mb) || mb < 1 || mb > 100) {
        return NextResponse.json({ error: 'maxUploadSizeMb must be between 1 and 100' }, { status: 400 });
      }
      updates.maxUploadSizeMb = Math.round(mb);
    }

    if (typeof body.defaultAiAssistance === 'boolean') {
      updates.defaultAiAssistance = body.defaultAiAssistance;
    }

    if (typeof body.notificationsEnabled === 'boolean') {
      updates.notificationsEnabled = body.notificationsEnabled;
    }

    if (body.announcementBanner !== undefined) {
      updates.announcementBanner = String(body.announcementBanner).trim().slice(0, 400);
    }

    const updated = db.updatePlatformSettings(updates, auth.user.email);

    db.logAudit({
      actorId: auth.user.id,
      actorEmail: auth.user.email,
      actorName: auth.user.name,
      action: 'settings_updated',
      targetType: 'settings',
      targetId: updated.id,
      targetLabel: 'Platform Settings',
      metadata: updates,
    });

    return NextResponse.json({ success: true, settings: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Settings update failed' }, { status: 500 });
  }
}
