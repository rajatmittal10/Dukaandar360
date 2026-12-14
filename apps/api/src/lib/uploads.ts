import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { badRequest } from './errors';

// Bill photos are kept on this computer, in apps/api/uploads/<shopId>/.
// (Free and private. On a real server this folder would be a cloud bucket.)
export const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads');

/** Files are held in memory first (max 10 MB) so we can check them before saving. */
export const billPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
}).single('photo');

/**
 * What the file REALLY is, from its first bytes ("magic numbers"), not from the
 * name or the type the browser claims. A renamed .exe cannot pass as a photo.
 */
export function detectFileType(buf: Buffer): { ext: string; mime: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', mime: 'image/png' };
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  if (buf.length >= 5 && buf.toString('ascii', 0, 5) === '%PDF-') return { ext: 'pdf', mime: 'application/pdf' };
  return null;
}

export const MIME_BY_EXT: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };

/** Saves a checked file under the shop's folder; returns its path relative to UPLOAD_ROOT. */
export async function saveShopFile(shopId: string, prefix: string, buf: Buffer): Promise<string> {
  const type = detectFileType(buf);
  if (!type) throw badRequest('Please upload a photo (JPG, PNG, WEBP) or a PDF');
  // Ids are cuids (letters and digits only), so they are safe as folder/file names.
  if (!/^[a-z0-9]+$/i.test(shopId) || !/^[a-z0-9]+$/i.test(prefix)) throw badRequest('Invalid id');
  const rel = path.posix.join(shopId, `${prefix}-${crypto.randomBytes(6).toString('hex')}.${type.ext}`);
  await fs.mkdir(path.join(UPLOAD_ROOT, shopId), { recursive: true });
  await fs.writeFile(path.join(UPLOAD_ROOT, rel), buf);
  return rel;
}

/** Absolute path of a stored file, refusing anything that would escape the uploads folder. */
export function resolveShopFile(rel: string): string {
  const abs = path.resolve(UPLOAD_ROOT, rel);
  if (!abs.startsWith(UPLOAD_ROOT + path.sep)) throw badRequest('Invalid file path');
  return abs;
}

export async function deleteShopFile(rel: string | null | undefined) {
  if (!rel) return;
  await fs.rm(resolveShopFile(rel), { force: true });
}
