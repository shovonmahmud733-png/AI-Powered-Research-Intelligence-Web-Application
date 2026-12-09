import fs from 'fs';
import path from 'path';
import os from 'os';

export interface UploadStorageStatus {
  directory: string;
  writable: boolean;
  persistent: boolean;
}

function resolveUploadsDir(): UploadStorageStatus {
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
        persistent: !isTmp,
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

function sanitizePaperId(paperId: string): string {
  return paperId.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function getUploadStorageStatus(): UploadStorageStatus {
  return resolveUploadsDir();
}

export function saveUploadedPdf(paperId: string, buffer: Buffer): { saved: boolean; filePath?: string } {
  const storage = resolveUploadsDir();
  if (!storage.writable) {
    return { saved: false };
  }
  try {
    const filePath = path.join(storage.directory, `${sanitizePaperId(paperId)}.pdf`);
    fs.writeFileSync(filePath, buffer);
    return { saved: true, filePath };
  } catch {
    return { saved: false };
  }
}

export function readUploadedPdf(paperId: string): Buffer | null {
  const storage = resolveUploadsDir();
  const filePath = path.join(storage.directory, `${sanitizePaperId(paperId)}.pdf`);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  try {
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}
