import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { db } from '../db';
import { User, UserRole } from '../db/types';

const JWT_SECRET = process.env.JWT_SECRET || 'research-intelligence-platform-secure-jwt-key-2025';

export interface TokenPayload {
  userId: string;
  email: string;
  role?: UserRole;
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function comparePassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function signPasswordResetToken(payload: TokenPayload): string {
  return jwt.sign({ ...payload, purpose: 'password_reset' }, JWT_SECRET, { expiresIn: '1h' });
}

export function verifyPasswordResetToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as TokenPayload & { purpose?: string };
    if (decoded.purpose !== 'password_reset') return null;
    return { userId: decoded.userId, email: decoded.email, role: decoded.role };
  } catch {
    return null;
  }
}

export function getAuthCookieOptions(maxAgeSeconds: number = 7 * 24 * 60 * 60) {
  const crossSite = process.env.CROSS_SITE_COOKIES === 'true';
  return {
    httpOnly: true,
    path: '/',
    maxAge: maxAgeSeconds,
    sameSite: (crossSite ? 'none' : 'lax') as 'none' | 'lax',
    secure: crossSite || process.env.NODE_ENV === 'production',
  };
}

/**
 * Strip sensitive internal credentials before returning user objects to clients.
 */
export function sanitizeUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role || 'USER',
    status: user.status || 'active',
    institution: user.institution || '',
    fieldOfStudy: user.fieldOfStudy || '',
    researchInterests: user.researchInterests || [],
    bio: user.bio || '',
    avatarUrl: user.avatarUrl,
    emailVerified: Boolean(user.emailVerified),
    lastLoginAt: user.lastLoginAt,
    preferences: user.preferences || {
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
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  const cookieHeader = req.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)auth_token=([^;]+)/);
  if (match && match[1]) {
    return decodeURIComponent(match[1]);
  }
  return null;
}

export function getSessionUser(
  req: Request,
  options?: { allowDemoFallback?: boolean }
): User | null {
  const allowDemo = options?.allowDemoFallback ?? true;

  try {
    const token = extractToken(req);

    if (!token) {
      if (allowDemo) {
        const demoUser = db.getUserById('usr_demo_researcher_01');
        if (demoUser && demoUser.status === 'active') {
          return demoUser;
        }
        return null;
      }
      return null;
    }

    const payload = verifyToken(token);
    if (!payload || !payload.userId) {
      return null;
    }

    const user = db.getUserById(payload.userId);
    if (!user) {
      return null;
    }

    // Enforce account status at the server boundary: suspended or inactive users cannot access APIs
    if (user.status === 'suspended' || user.status === 'inactive') {
      return null;
    }

    return user;
  } catch {
    return null;
  }
}

export function getStrictSessionUser(req: Request): User | null {
  return getSessionUser(req, { allowDemoFallback: false });
}

export function requireAuth(req: Request): { user: User } | { error: NextResponse } {
  const user = getStrictSessionUser(req);
  if (!user) {
    return {
      error: NextResponse.json(
        { error: 'Unauthorized: Valid active session required.' },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export function requireAdmin(req: Request): { user: User } | { error: NextResponse } {
  const user = getStrictSessionUser(req);
  if (!user) {
    return {
      error: NextResponse.json(
        { error: 'Unauthorized: Administrative authentication required.' },
        { status: 401 }
      ),
    };
  }
  if (user.role !== 'ADMIN') {
    return {
      error: NextResponse.json(
        { error: 'Forbidden: Administrator role required for this action.' },
        { status: 403 }
      ),
    };
  }
  return { user };
}
