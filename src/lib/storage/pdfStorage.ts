import fs from 'fs';
import path from 'path';
import os from 'os';

export interface UploadStorageStatus {
  provider: 'supabase' | 'local';
  bucket?: string;
  directory?: string;
  writable: boolean;
  persistent: boolean;
  supabaseConfigured: boolean;
}

export interface SavePdfResult {
  saved: boolean;
  provider: 'supabase' | 'local';
  bucket?: string;
  key?: string;
  filePath?: string;
  mimeType: string;
  error?: string;
}

export interface PdfStorageMetadata {
  storageProvider?: 'supabase' | 'local';
  storageBucket?: string;
  storageKey?: string;
}

function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '') || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';
  const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'research-pdfs';
  return {
    configured: Boolean(url && serviceRoleKey),
    url,
    serviceRoleKey,
    bucket,
  };
}

export function isSupabaseStorageConfigured(): boolean {
  return getSupabaseConfig().configured;
}

function resolveLocalUploadsDir(): { directory: string; writable: boolean; persistent: boolean } {
  const candidates = [
    process.env.UPLOADS_DIR ? path.resolve(process.env.UPLOADS_DIR) : null,
    path.join(process.cwd(), 'data', 'uploads'),
    path.join(os.tmpdir(), 'research-platform-uploads'),
  ].filter(Boolean) as string[];

  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const probe = path.join(dir, `.write_probe_${process.pid}`);
      fs.writeFileSync(probe, 'ok');
      fs.unlinkSync(probe);
      const isTmp = dir.startsWith(os.tmpdir());
      return {
        directory: dir,
        writable: true,
        persistent: !isTmp && !process.env.RENDER && !process.env.VERCEL,
      };
    } catch {
      continue;
    }
  }

  return {
    directory: path.join(os.tmpdir(), 'research-platform-uploads'),
    writable: false,
    persistent: false,
  };
}

function sanitizeSegment(segment: string): string {
  return segment.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function encodeObjectKey(key: string): string {
  return key
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
}

export function getUploadStorageStatus(): UploadStorageStatus {
  const sb = getSupabaseConfig();
  if (sb.configured) {
    return {
      provider: 'supabase',
      bucket: sb.bucket,
      writable: true,
      persistent: true,
      supabaseConfigured: true,
    };
  }
  const local = resolveLocalUploadsDir();
  return {
    provider: 'local',
    directory: local.directory,
    writable: local.writable,
    persistent: local.persistent,
    supabaseConfigured: false,
  };
}

export async function saveUploadedPdf(
  paperId: string,
  buffer: Buffer,
  options?: { userId?: string; projectId?: string; fileName?: string }
): Promise<SavePdfResult> {
  const sb = getSupabaseConfig();
  const safePaperId = sanitizeSegment(paperId);

  if (sb.configured) {
    const userPart = sanitizeSegment(options?.userId || 'shared');
    const projectPart = sanitizeSegment(options?.projectId || 'default');
    const objectKey = `${userPart}/${projectPart}/${safePaperId}.pdf`;
    const endpoint = `${sb.url}/storage/v1/object/${encodeURIComponent(sb.bucket)}/${encodeObjectKey(objectKey)}`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sb.serviceRoleKey}`,
          apikey: sb.serviceRoleKey,
          'Content-Type': 'application/pdf',
          'x-upsert': 'true',
        },
        body: new Uint8Array(buffer),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => res.statusText);
        return {
          saved: false,
          provider: 'supabase',
          bucket: sb.bucket,
          key: objectKey,
          mimeType: 'application/pdf',
          error: `Supabase Storage upload failed (${res.status}): ${errText}`,
        };
      }

      return {
        saved: true,
        provider: 'supabase',
        bucket: sb.bucket,
        key: objectKey,
        mimeType: 'application/pdf',
      };
    } catch (err: any) {
      return {
        saved: false,
        provider: 'supabase',
        bucket: sb.bucket,
        key: objectKey,
        mimeType: 'application/pdf',
        error: err?.message || 'Supabase Storage network error',
      };
    }
  }

  // Local development / test fallback (preserves existing local files)
  const local = resolveLocalUploadsDir();
  if (!local.writable) {
    return {
      saved: false,
      provider: 'local',
      mimeType: 'application/pdf',
      error: 'Local upload directory is not writable',
    };
  }

  try {
    const key = `${safePaperId}.pdf`;
    const filePath = path.join(local.directory, key);
    fs.writeFileSync(filePath, buffer);
    return {
      saved: true,
      provider: 'local',
      key,
      filePath,
      mimeType: 'application/pdf',
    };
  } catch (err: any) {
    return {
      saved: false,
      provider: 'local',
      mimeType: 'application/pdf',
      error: err?.message || 'Local file write failed',
    };
  }
}

export async function readUploadedPdf(
  paperId: string,
  metadata?: PdfStorageMetadata
): Promise<Buffer | null> {
  const sb = getSupabaseConfig();
  const safePaperId = sanitizeSegment(paperId);

  if (
    sb.configured &&
    metadata?.storageKey &&
    (metadata.storageProvider === 'supabase' || !metadata.storageProvider)
  ) {
    const bucket = metadata.storageBucket || sb.bucket;
    const endpoint = `${sb.url}/storage/v1/object/authenticated/${encodeURIComponent(bucket)}/${encodeObjectKey(
      metadata.storageKey
    )}`;
    try {
      const res = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${sb.serviceRoleKey}`,
          apikey: sb.serviceRoleKey,
        },
      });
      if (res.ok) {
        const arr = await res.arrayBuffer();
        return Buffer.from(arr);
      }
    } catch {
      // Fall through to check local fallback if present
    }
  }

  const local = resolveLocalUploadsDir();
  const candidates = [
    metadata?.storageKey ? path.join(local.directory, path.basename(metadata.storageKey)) : null,
    path.join(local.directory, `${safePaperId}.pdf`),
  ].filter(Boolean) as string[];

  for (const filePath of candidates) {
    if (fs.existsSync(filePath)) {
      try {
        return fs.readFileSync(filePath);
      } catch {
        continue;
      }
    }
  }

  return null;
}

export async function deleteUploadedPdf(
  paperId: string,
  metadata?: PdfStorageMetadata
): Promise<boolean> {
  const sb = getSupabaseConfig();
  const safePaperId = sanitizeSegment(paperId);

  if (sb.configured && metadata?.storageProvider === 'supabase' && metadata.storageKey) {
    const bucket = metadata.storageBucket || sb.bucket;
    const endpoint = `${sb.url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeObjectKey(
      metadata.storageKey
    )}`;
    try {
      const res = await fetch(endpoint, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${sb.serviceRoleKey}`,
          apikey: sb.serviceRoleKey,
        },
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  const local = resolveLocalUploadsDir();
  const filePath = path.join(local.directory, `${safePaperId}.pdf`);
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
