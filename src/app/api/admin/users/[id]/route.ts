import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAdmin, sanitizeUser } from '@/lib/auth/session';
import { AuditActionType, UserRole, UserStatus } from '@/lib/db/types';

export const dynamic = 'force-dynamic';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const targetUser = db.getUserById(id);
  if (!targetUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  const projects = db.getUserProjects(id).map((p) => ({
    id: p.id,
    title: p.title,
    researchField: p.researchField,
    status: p.status || 'active',
    isDemo: Boolean(p.isDemo),
    paperCount: db.getPapers(p.id).length,
    createdAt: p.createdAt,
  }));

  const activities = db.getActivityLogs({ userId: id, limit: 30 });

  return NextResponse.json({
    user: sanitizeUser(targetUser),
    projects,
    activities,
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  try {
    const { id } = await params;
    const targetUser = db.getUserById(id);
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const body = await req.json();
    const { name, institution, fieldOfStudy, role, status } = body;

    const updates: Record<string, any> = {};
    const auditActions: { action: AuditActionType; metadata: Record<string, unknown> }[] = [];

    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (cleanName.length < 2) {
        return NextResponse.json({ error: 'Name must be at least 2 characters' }, { status: 400 });
      }
      updates.name = cleanName;
    }

    if (institution !== undefined) {
      updates.institution = String(institution).trim();
    }

    if (fieldOfStudy !== undefined) {
      updates.fieldOfStudy = String(fieldOfStudy).trim();
    }

    // Role change workflow with safety guards
    if (role !== undefined && role !== targetUser.role) {
      if (role !== 'USER' && role !== 'ADMIN') {
        return NextResponse.json({ error: 'Invalid role. Must be USER or ADMIN.' }, { status: 400 });
      }
      if (targetUser.id === auth.user.id && role !== 'ADMIN') {
        return NextResponse.json(
          { error: 'Administrators cannot demote their own active role.' },
          { status: 400 }
        );
      }
      if (targetUser.role === 'ADMIN' && role === 'USER' && db.countActiveAdmins() <= 1) {
        return NextResponse.json(
          { error: 'Cannot demote the last active platform administrator.' },
          { status: 400 }
        );
      }
      updates.role = role as UserRole;
      auditActions.push({
        action: 'user_role_changed',
        metadata: { previousRole: targetUser.role, newRole: role },
      });
    }

    // Status change workflow (activate / deactivate / suspend / restore)
    if (status !== undefined && status !== targetUser.status) {
      if (!['active', 'inactive', 'suspended'].includes(status)) {
        return NextResponse.json(
          { error: 'Invalid status. Must be active, inactive, or suspended.' },
          { status: 400 }
        );
      }
      if (targetUser.id === auth.user.id && status !== 'active') {
        return NextResponse.json(
          { error: 'Administrators cannot suspend or deactivate their own account.' },
          { status: 400 }
        );
      }
      if (targetUser.role === 'ADMIN' && status !== 'active' && db.countActiveAdmins() <= 1) {
        return NextResponse.json(
          { error: 'Cannot suspend or deactivate the last active platform administrator.' },
          { status: 400 }
        );
      }
      updates.status = status as UserStatus;

      let action: AuditActionType = 'user_updated';
      if (status === 'suspended') action = 'user_suspended';
      else if (status === 'inactive') action = 'user_deactivated';
      else if (status === 'active' && targetUser.status === 'suspended') action = 'user_restored';
      else if (status === 'active') action = 'user_activated';

      auditActions.push({
        action,
        metadata: { previousStatus: targetUser.status, newStatus: status },
      });
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: 'No valid update fields provided' }, { status: 400 });
    }

    const updated = db.updateUser(id, updates);
    if (!updated) {
      return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
    }

    if (auditActions.length === 0) {
      auditActions.push({
        action: 'user_updated',
        metadata: { updatedFields: Object.keys(updates) },
      });
    }

    for (const act of auditActions) {
      db.logAudit({
        actorId: auth.user.id,
        actorEmail: auth.user.email,
        actorName: auth.user.name,
        action: act.action,
        targetType: 'user',
        targetId: updated.id,
        targetLabel: `${updated.name} (${updated.email})`,
        metadata: act.metadata,
      });
    }

    return NextResponse.json({
      success: true,
      user: sanitizeUser(updated),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'User update failed' }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = requireAdmin(req);
  if ('error' in auth) return auth.error;

  const { id } = await params;
  const targetUser = db.getUserById(id);
  if (!targetUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  if (targetUser.id === auth.user.id) {
    return NextResponse.json(
      { error: 'Administrators cannot delete their own account from user management.' },
      { status: 400 }
    );
  }

  if (targetUser.id === 'usr_demo_researcher_01') {
    return NextResponse.json(
      { error: 'The built-in demo researcher account is protected and cannot be deleted.' },
      { status: 400 }
    );
  }

  if (targetUser.role === 'ADMIN' && db.countActiveAdmins() <= 1) {
    return NextResponse.json(
      { error: 'Cannot delete the last active platform administrator.' },
      { status: 400 }
    );
  }

  const deleted = db.deleteUser(id);
  if (!deleted) {
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
  }

  db.logAudit({
    actorId: auth.user.id,
    actorEmail: auth.user.email,
    actorName: auth.user.name,
    action: 'user_deleted',
    targetType: 'user',
    targetId: targetUser.id,
    targetLabel: `${targetUser.name} (${targetUser.email})`,
    metadata: { role: targetUser.role },
  });

  return NextResponse.json({
    success: true,
    deletedUserId: id,
    message: `Account ${targetUser.email} and associated private projects were permanently deleted.`,
  });
}
