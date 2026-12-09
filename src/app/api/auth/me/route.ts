import { NextResponse } from 'next/server';
import {
  getStrictSessionUser,
  comparePassword,
  hashPassword,
  sanitizeUser,
  getAuthCookieOptions,
} from '../../../../lib/auth/session';
import { db } from '../../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  await db.ensureReady();
  const user = getStrictSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized: No active academic session' }, { status: 401 });
  }

  // Calculate real researcher statistics from SQLite database records
  const userProjects = db.getUserProjects(user.id);
  const accessibleProjects = db.getProjects(user.id);
  const savedPapers = db.getSavedPapers(user.id);
  const collections = db.getCollections(user.id);
  const recentConversations = db.getAllChatSessionsForUser(user.id).slice(0, 10);
  const recentActivities = db.getActivityLogs({ userId: user.id, limit: 15 });
  const unreadNotifications = db.getUserNotifications(user.id, 20).filter((n) => !n.read).length;

  let paperCount = 0;
  let uploadedPaperCount = 0;
  let evidenceCount = 0;
  let noteCount = 0;
  let experimentCount = 0;
  let gapCount = 0;

  for (const proj of accessibleProjects) {
    const projPapers = db.getPapers(proj.id);
    paperCount += projPapers.length;
    uploadedPaperCount += projPapers.filter((p) => p.sourceProvider === 'upload').length;
    evidenceCount += db.getEvidence(proj.id).length;
    noteCount += db.getNotes(proj.id).length;
    experimentCount += db.getExperiments(proj.id).length;
    gapCount += db.getGaps(proj.id).length;
  }

  return NextResponse.json({
    user: {
      ...sanitizeUser(user),
      stats: {
        ownedProjectsCount: userProjects.length,
        accessibleProjectsCount: accessibleProjects.length,
        paperCount,
        uploadedPaperCount,
        savedPapersCount: savedPapers.length,
        collectionsCount: collections.length,
        conversationsCount: recentConversations.length,
        evidenceCount,
        noteCount,
        experimentCount,
        gapCount,
        unreadNotifications,
      },
      recentConversations,
      recentActivities,
    },
  });
}

export async function PUT(req: Request) {
  const user = getStrictSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized: Session required' }, { status: 401 });
  }

  try {
    const body = await req.json();

    // Security: strictly prevent privilege escalation or account status tampering
    if (body.role !== undefined || body.status !== undefined) {
      return NextResponse.json(
        { error: 'Forbidden: Users cannot modify their own role or account status.' },
        { status: 403 }
      );
    }

    const {
      name,
      institution,
      fieldOfStudy,
      researchInterests,
      bio,
      avatarUrl,
      preferences,
      currentPassword,
      newPassword,
    } = body;

    const updates: Record<string, any> = {};

    if (name !== undefined) {
      if (!name || String(name).trim().length < 2) {
        return NextResponse.json({ error: 'Name must be at least 2 characters' }, { status: 400 });
      }
      updates.name = String(name).trim();
    }

    if (institution !== undefined) {
      updates.institution = String(institution).trim();
    }

    if (fieldOfStudy !== undefined) {
      updates.fieldOfStudy = String(fieldOfStudy).trim();
    }

    if (bio !== undefined) {
      updates.bio = String(bio).trim().slice(0, 1000);
    }

    if (researchInterests !== undefined) {
      if (Array.isArray(researchInterests)) {
        updates.researchInterests = researchInterests
          .map((item: unknown) => String(item).trim())
          .filter(Boolean)
          .slice(0, 20);
      }
    }

    if (avatarUrl !== undefined) {
      const cleanUrl = String(avatarUrl).trim();
      if (cleanUrl && !/^https?:\/\//i.test(cleanUrl) && !cleanUrl.startsWith('/')) {
        return NextResponse.json({ error: 'Avatar URL must be a valid HTTP(S) URL or relative path' }, { status: 400 });
      }
      updates.avatarUrl = cleanUrl;
    }

    if (preferences !== undefined && typeof preferences === 'object' && preferences !== null) {
      updates.preferences = {
        ...(user.preferences || {}),
        ...preferences,
        notifications: {
          ...(user.preferences?.notifications || {}),
          ...(preferences.notifications || {}),
        },
      };
    }

    let passwordChanged = false;
    if (newPassword) {
      if (!currentPassword) {
        return NextResponse.json(
          { error: 'Current password is required to set a new password' },
          { status: 400 }
        );
      }

      if (!comparePassword(String(currentPassword), user.passwordHash)) {
        return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
      }

      if (typeof newPassword !== 'string' || newPassword.length < 8) {
        return NextResponse.json(
          { error: 'New password must be at least 8 characters long' },
          { status: 400 }
        );
      }

      updates.passwordHash = hashPassword(newPassword);
      passwordChanged = true;
    }

    const updatedUser = db.updateUser(user.id, updates);
    if (!updatedUser) {
      return NextResponse.json({ error: 'Failed to update user profile' }, { status: 500 });
    }

    db.logActivity({
      userId: user.id,
      type: passwordChanged ? 'password_changed' : 'profile_updated',
      title: passwordChanged ? 'Updated account password' : 'Updated researcher profile settings',
    });

    if (passwordChanged) {
      db.createUserNotification({
        userId: user.id,
        type: 'security',
        title: 'Password Changed',
        message: 'Your Research Intelligence OS password was updated successfully.',
      });
    }

    return NextResponse.json({
      success: true,
      user: sanitizeUser(updatedUser),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Update failed' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const user = getStrictSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized: Session required' }, { status: 401 });
  }

  if (user.id === 'usr_demo_researcher_01') {
    return NextResponse.json(
      { error: 'The demo researcher account cannot be deleted' },
      { status: 400 }
    );
  }

  if (user.role === 'ADMIN' && db.countActiveAdmins() <= 1) {
    return NextResponse.json(
      { error: 'Cannot delete the sole active platform administrator account' },
      { status: 400 }
    );
  }

  const deleted = db.deleteUser(user.id);
  if (!deleted) {
    return NextResponse.json({ error: 'Failed to delete user account' }, { status: 500 });
  }

  const response = NextResponse.json({ success: true, message: 'Account successfully deactivated' });
  response.cookies.set('auth_token', '', getAuthCookieOptions(0));
  return response;
}

export async function POST(req: Request) {
  // Logout
  const user = getStrictSessionUser(req);
  if (user) {
    db.logActivity({
      userId: user.id,
      type: 'logout',
      title: 'Signed out of session',
    });
  }
  const response = NextResponse.json({ success: true, message: 'Logged out successfully' });
  response.cookies.set('auth_token', '', getAuthCookieOptions(0));
  return response;
}
