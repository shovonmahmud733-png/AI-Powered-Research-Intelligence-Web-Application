import { NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { hashPassword, signToken, sanitizeUser, getAuthCookieOptions } from '../../../../lib/auth/session';
import { checkRateLimit } from '../../../../lib/security/rateLimit';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    await db.ensureReady();
    const rate = checkRateLimit(req, {
      keyPrefix: 'auth_register',
      windowMs: 15 * 60 * 1000,
      maxRequests: 15,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Too many registration requests. Please retry after ${rate.retryAfterSeconds} seconds.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      );
    }

    // Check platform registration policy configured by Admin
    const settings = db.getPlatformSettings();
    if (!settings.allowRegistration) {
      return NextResponse.json(
        { error: 'New user registrations are currently disabled by the platform administrator.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { name, email, password, institution, fieldOfStudy, researchInterests } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'Full name is required' }, { status: 400 });
    }

    if (!email || !String(email).trim()) {
      return NextResponse.json({ error: 'Email address is required' }, { status: 400 });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(String(email).trim())) {
      return NextResponse.json({ error: 'Please enter a valid academic or professional email address' }, { status: 400 });
    }

    if (!password || typeof password !== 'string' || password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters long for research security' },
        { status: 400 }
      );
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = db.getUserByEmail(cleanEmail);
    if (existing) {
      return NextResponse.json({ error: 'An account with this email address already exists' }, { status: 409 });
    }

    // Security: role is ALWAYS strictly 'USER' and status is 'active' on self-registration (never trust client input)
    const now = new Date().toISOString();
    const newUser = db.createUser({
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: String(name).trim(),
      email: cleanEmail,
      passwordHash: hashPassword(password),
      role: 'USER',
      status: 'active',
      institution: String(institution || 'Independent Research Institute').trim(),
      fieldOfStudy: String(fieldOfStudy || 'Scientific & Academic Research').trim(),
      researchInterests: Array.isArray(researchInterests)
        ? researchInterests.map((i: unknown) => String(i).trim()).filter(Boolean).slice(0, 12)
        : [],
      bio: '',
      emailVerified: false,
      lastLoginAt: now,
      preferences: {
        theme: 'dark',
        defaultScope: 'project',
        autoSaveNotes: true,
        citationFormat: 'apa',
        aiAssistanceDefault: true,
        streamAiResponses: true,
        notifications: {
          emailDigests: true,
          paperProcessingAlerts: true,
          aiQuotaAlerts: true,
          securityAlerts: true,
          productAnnouncements: false,
        },
      },
      createdAt: now,
      updatedAt: now,
    });

    db.logActivity({
      userId: newUser.id,
      type: 'register',
      title: 'Created researcher account',
      details: `${newUser.institution} — ${newUser.fieldOfStudy}`,
    });

    db.createUserNotification({
      userId: newUser.id,
      type: 'info',
      title: 'Welcome to Research Intelligence OS',
      message: 'Create your first research project or upload an academic PDF to start building your evidence-grounded workspace.',
      linkSubView: 'user_panel',
    });

    await db.flushWrites();
    const token = signToken({ userId: newUser.id, email: newUser.email, role: newUser.role });

    const response = NextResponse.json(
      {
        success: true,
        user: sanitizeUser(newUser),
        token,
      },
      { status: 201 }
    );

    response.cookies.set('auth_token', token, getAuthCookieOptions());

    return response;
  } catch (err: any) {
    db.logSystemError({
      category: 'api_error',
      endpoint: '/api/auth/register',
      message: err?.message || 'Registration failed',
    });
    return NextResponse.json({ error: 'Registration failed due to a server error' }, { status: 500 });
  }
}
