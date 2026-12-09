import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin } from '@/lib/auth/session';
import { getAIProvidersStatus } from '@/lib/ai/providerStatus';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  await db.ensureReady();
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const dbHealth = await db.getDatabaseHealthAsync();
  const aiStats = db.getAIStats();
  const recentAIRequests = db.getAIRequestLogs(40);
  const pdfErrors = db.getSystemErrorLogs({ category: 'pdf_processing', limit: 25 });
  const apiErrors = db.getSystemErrorLogs({ category: 'api_error', limit: 25 });
  const aiErrors = db.getSystemErrorLogs({ category: 'ai_error', limit: 25 });
  const authErrors = db.getSystemErrorLogs({ category: 'auth_error', limit: 25 });
  const providers = getAIProvidersStatus();

  return NextResponse.json({
    database: dbHealth,
    providers,
    aiStats,
    recentAIRequests,
    errors: {
      pdfProcessing: pdfErrors,
      api: apiErrors,
      ai: aiErrors,
      auth: authErrors,
    },
    services: {
      database: dbHealth.connected ? 'operational' : 'degraded',
      localRagEngine: 'operational',
      externalLlm: providers.some((p) => p.envVar !== 'Built-in Deterministic Engine' && p.configured)
        ? 'configured'
        : 'unconfigured',
      backgroundTaskRunner: 'not_configured',
    },
    measuredAt: new Date().toISOString(),
  });
}
