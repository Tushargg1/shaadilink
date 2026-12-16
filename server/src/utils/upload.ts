import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { getConfig } from '../config.js';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);

export function getSafeUploadDir(): string {
  const cfg = getConfig();
  fs.mkdirSync(cfg.UPLOAD_DIR, { recursive: true });
  return cfg.UPLOAD_DIR;
}

/**
 * Configures Multer to store only allowlisted raster images (blocking SVG/HTML/JS XSS uploads).
 */
export function createSafeImageUpload() {
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, getSafeUploadDir()),
    filename: (_req, file, cb) => {
      const rawExt = path.extname(file.originalname || '').toLowerCase();
      const safeExt = ALLOWED_EXTENSIONS.has(rawExt)
        ? rawExt
        : MIME_TO_EXT[(file.mimetype || '').toLowerCase()] || '.jpg';
      cb(null, `${crypto.randomUUID()}${safeExt}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const mime = (file.mimetype || '').toLowerCase();
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mime) || (ext && !ALLOWED_EXTENSIONS.has(ext))) {
        const err = new Error('Only raster image files (JPG, PNG, WEBP, GIF, AVIF) are allowed.');
        (err as any).code = 'INVALID_FILE_TYPE';
        cb(err);
        return;
      }
      cb(null, true);
    },
  });
}

export function createSafeMemoryImageUpload() {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const mime = (file.mimetype || '').toLowerCase();
      const ext = path.extname(file.originalname || '').toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mime) || (ext && !ALLOWED_EXTENSIONS.has(ext))) {
        const err = new Error('Only raster image files (JPG, PNG, WEBP, GIF, AVIF) are allowed.');
        (err as any).code = 'INVALID_FILE_TYPE';
        cb(err);
        return;
      }
      cb(null, true);
    },
  });
}

export function getSafeImageExtension(originalname: string, mimetype: string): string {
  const rawExt = path.extname(originalname || '').toLowerCase();
  return ALLOWED_EXTENSIONS.has(rawExt)
    ? rawExt
    : MIME_TO_EXT[(mimetype || '').toLowerCase()] || '.jpg';
}

export function isSafeHttpOrUploadUrl(val: string | null | undefined, allowRelativeUpload = false): boolean {
  if (!val || !val.trim()) return true;
  const trimmed = val.trim();
  if (allowRelativeUpload && trimmed.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
