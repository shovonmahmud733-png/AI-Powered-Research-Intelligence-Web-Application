import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  const notifications = db.getUserNotifications(auth.user.id, 30);
  const unreadCount = notifications.filter((n) => !n.read).length;

  return NextResponse.json({ notifications, unreadCount });
}

export async function PATCH(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    if (body.markAllRead) {
      db.markAllNotificationsRead(auth.user.id);
    } else if (body.id) {
      db.markNotificationRead(auth.user.id, String(body.id));
    } else {
      return NextResponse.json({ error: 'Provide id or markAllRead: true' }, { status: 400 });
    }

    const notifications = db.getUserNotifications(auth.user.id, 30);
    return NextResponse.json({
      success: true,
      notifications,
      unreadCount: notifications.filter((n) => !n.read).length,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update notifications' }, { status: 500 });
  }
}
