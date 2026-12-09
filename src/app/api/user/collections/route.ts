import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  const collections = db.getCollections(auth.user.id);
  return NextResponse.json({ collections });
}

export async function POST(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const { name, description, color, projectId, paperIds } = body;

    if (!name || !String(name).trim()) {
      return NextResponse.json({ error: 'Collection name is required' }, { status: 400 });
    }

    const collection = db.createCollection({
      userId: auth.user.id,
      projectId: projectId || undefined,
      name: String(name).trim().slice(0, 120),
      description: description ? String(description).trim().slice(0, 500) : '',
      color: color || 'blue',
      paperIds: Array.isArray(paperIds) ? paperIds.map(String) : [],
    });

    db.logActivity({
      userId: auth.user.id,
      projectId: projectId || undefined,
      type: 'collection_created',
      title: `Created paper collection "${collection.name}"`,
    });

    return NextResponse.json({ collection }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to create collection' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const { id, name, description, color, paperIds } = body;
    if (!id) {
      return NextResponse.json({ error: 'Collection id is required' }, { status: 400 });
    }

    const existing = db.getCollectionById(id);
    if (!existing) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    if (existing.userId !== auth.user.id) {
      return NextResponse.json({ error: 'Forbidden: You do not own this collection' }, { status: 403 });
    }

    const updated = db.updateCollection(id, {
      ...(name !== undefined ? { name: String(name).trim().slice(0, 120) } : {}),
      ...(description !== undefined ? { description: String(description).trim().slice(0, 500) } : {}),
      ...(color !== undefined ? { color: String(color) } : {}),
      ...(Array.isArray(paperIds) ? { paperIds: paperIds.map(String) } : {}),
    });

    return NextResponse.json({ collection: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Failed to update collection' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = requireAuth(req);
  if ('error' in auth) return auth.error;

  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) {
    return NextResponse.json({ error: 'Collection id is required' }, { status: 400 });
  }

  const existing = db.getCollectionById(id);
  if (!existing) {
    return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
  }

  if (existing.userId !== auth.user.id) {
    return NextResponse.json({ error: 'Forbidden: You do not own this collection' }, { status: 403 });
  }

  db.deleteCollection(id);
  return NextResponse.json({ success: true });
}
