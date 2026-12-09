import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const DEFAULT_ALLOWED_ORIGINS = [
  'https://ai-powered-research-intelligence-we.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

function getAllowedOrigins(): Set<string> {
  const configured = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
}

function isOriginAllowed(origin: string | null): boolean {
  if (!origin) return false;
  const normalized = origin.replace(/\/+$/, '');
  const allowed = getAllowedOrigins();
  if (allowed.has(normalized)) return true;
  // Allow Vercel preview deployments for this exact project if enabled
  if (
    /^https:\/\/ai-powered-research-intelligence-we[a-z0-9-]*\.vercel\.app$/i.test(normalized)
  ) {
    return true;
  }
  return false;
}

function applyCorsHeaders(res: NextResponse, origin: string) {
  res.headers.set('Access-Control-Allow-Origin', origin);
  res.headers.set('Access-Control-Allow-Credentials', 'true');
  res.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.headers.set(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, Accept'
  );
  res.headers.set('Vary', 'Origin');
}

export function proxy(request: NextRequest) {
  const origin = request.headers.get('origin');
  const allowed = isOriginAllowed(origin);

  if (request.method === 'OPTIONS') {
    const preflight = new NextResponse(null, { status: 204 });
    if (origin && allowed) {
      applyCorsHeaders(preflight, origin);
    }
    return preflight;
  }

  const response = NextResponse.next();
  if (origin && allowed) {
    applyCorsHeaders(response, origin);
  }
  return response;
}

export const config = {
  matcher: ['/api/:path*', '/health'],
};
