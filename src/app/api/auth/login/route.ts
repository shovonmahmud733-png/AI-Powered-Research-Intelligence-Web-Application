import { NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { comparePassword, signToken, sanitizeUser, getAuthCookieOptions } from '../../../../lib/auth/session';
import { checkRateLimit } from '../../../../lib/security/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    await db.ensureReady();
    const rate = checkRateLimit(req, {
      keyPrefix: 'auth_login',
      windowMs: 15 * 60 * 1000,
      maxRequests: 25,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many login attempts. Please wait ${rate.retryAfterSeconds} seconds and try again.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const user = db.getUserByEmail(cleanEmail);
    if (!user) {
      return NextResponse.json({ error: 'Invalid academic credentials' }, { status: 401 });
    }

    const isValid = comparePassword(String(password), user.passwordHash);
    if (!isValid) {
      db.logSystemError({
        category: 'auth_error',
        endpoint: '/api/auth/login',
        message: 'Failed login attempt (invalid password)',
        userId: user.id,
      });
      return NextResponse.json({ error: 'Invalid academic credentials' }, { status: 401 });
    }

    // Enforce account status server-side
    if (user.status === 'suspended') {
      return NextResponse.json(
        { error: 'Account suspended. Contact your platform administrator for assistance.' },
        { status: 403 }
      );
    }
    if (user.status === 'inactive') {
      return NextResponse.json(
        { error: 'Account is currently deactivated. Contact an administrator to reactivate.' },
        { status: 403 }
      );
    }

    // Check maintenance mode (only ADMINs can log in during maintenance mode)
    const settings = db.getPlatformSettings();
    if (settings.maintenanceMode && user.role !== 'ADMIN') {
      return NextResponse.json(
        { error: 'Platform is currently in scheduled maintenance mode. Only administrators may sign in.' },
        { status: 503 }
      );
    }

    const updatedUser = db.updateUser(user.id, { lastLoginAt: new Date().toISOString() }) || user;
    db.logActivity({
      userId: user.id,
      type: 'login',
      title: 'Signed in to Research Intelligence OS',
      details: `Authenticated as ${user.role}`,
    });

    await db.flushWrites();
    const token = signToken({ userId: updatedUser.id, email: updatedUser.email, role: updatedUser.role });

    const response = NextResponse.json({
      success: true,
      user: sanitizeUser(updatedUser),
      token,
    });

    response.cookies.set('auth_token', token, getAuthCookieOptions());

    return response;
  } catch (err: any) {
    db.logSystemError({
      category: 'api_error',
      endpoint: '/api/auth/login',
      message: err?.message || 'Login failed',
    });
    return NextResponse.json({ error: 'Login failed due to a server error' }, { status: 500 });
  }
}
