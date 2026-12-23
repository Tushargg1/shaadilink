import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { del, put } from '@vercel/blob';
import {
  deleteNeonMediaBlob,
  isNeonSyncEnabled,
  putNeonMediaBlob,
} from '../db/neonSync.js';
import { getSessionSigningKey } from '../middleware/auth.js';
import { getSafeImageExtension, getSafeUploadDir } from './upload.js';

export type StorageProvider = 'PLATFORM_DEFAULT' | 'VERCEL_BLOB' | 'CLOUDINARY' | 'SUPABASE_STORAGE';

export interface TenantStorageConfigDto {
  tenantId: string;
  provider: StorageProvider;
  accountEmail: string;
  storageLink: string;
  bucketOrCloud: string;
  hasToken: boolean;
  tokenPreview: string;
  notes: string;
  updatedAt: string | null;
}

interface TenantStorageRow {
  tenant_id: string;
  provider: StorageProvider;
  account_email: string;
  storage_link: string;
  bucket_or_cloud: string;
  encrypted_token: string;
  notes: string;
  updated_at: string;
}

function getAesKey(): Buffer {
  return crypto.createHash('sha256').update(`storage:${getSessionSigningKey()}`).digest();
}

export function encryptStorageToken(plain: string): string {
  if (!plain) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function decryptStorageToken(payload: string): string {
  if (!payload) return '';
  const parts = payload.split(':');
  if (parts.length !== 3) return '';
  try {
    const [ivHex, tagHex, encHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getAesKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch {
    return '';
  }
}

export function maskStorageToken(plain: string): string {
  if (!plain) return '';
  if (plain.length <= 6) return '••••••';
  return `••••${plain.slice(-4)}`;
}

export function getTenantStorageConfig(db: DatabaseSync, tenantId: string): TenantStorageConfigDto {
  const row = db
    .prepare(`SELECT * FROM tenant_storage_configs WHERE tenant_id = ?`)
    .get(tenantId) as TenantStorageRow | undefined;

  if (!row) {
    return {
      tenantId,
      provider: 'PLATFORM_DEFAULT',
      accountEmail: '',
      storageLink: '',
      bucketOrCloud: '',
      hasToken: false,
      tokenPreview: '',
      notes: '',
      updatedAt: null,
    };
  }

  const decrypted = decryptStorageToken(row.encrypted_token);
  return {
    tenantId,
    provider: row.provider,
    accountEmail: row.account_email,
    storageLink: row.storage_link,
    bucketOrCloud: row.bucket_or_cloud,
    hasToken: Boolean(row.encrypted_token),
    tokenPreview: decrypted ? maskStorageToken(decrypted) : row.encrypted_token ? '••••(configured)' : '',
    notes: row.notes,
    updatedAt: row.updated_at,
  };
}

export interface UpsertTenantStorageInput {
  provider: StorageProvider;
  accountEmail: string;
  storageLink: string;
  bucketOrCloud: string;
  token?: string;
  clearToken?: boolean;
  notes: string;
}

export function upsertTenantStorageConfig(
  db: DatabaseSync,
  tenantId: string,
  input: UpsertTenantStorageInput,
): TenantStorageConfigDto {
  const existing = db
    .prepare(`SELECT encrypted_token FROM tenant_storage_configs WHERE tenant_id = ?`)
    .get(tenantId) as { encrypted_token: string } | undefined;

  let encryptedToken = existing?.encrypted_token || '';
  if (input.clearToken) {
    encryptedToken = '';
  } else if (typeof input.token === 'string' && input.token.trim().length > 0) {
    encryptedToken = encryptStorageToken(input.token.trim());
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO tenant_storage_configs (
      tenant_id, provider, account_email, storage_link, bucket_or_cloud, encrypted_token, notes, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tenant_id) DO UPDATE SET
      provider = excluded.provider,
      account_email = excluded.account_email,
      storage_link = excluded.storage_link,
      bucket_or_cloud = excluded.bucket_or_cloud,
      encrypted_token = excluded.encrypted_token,
      notes = excluded.notes,
      updated_at = excluded.updated_at
  `).run(
    tenantId,
    input.provider,
    input.accountEmail.trim().toLowerCase(),
    input.storageLink.trim(),
    input.bucketOrCloud.trim(),
    encryptedToken,
    input.notes.trim(),
    now,
  );

  return getTenantStorageConfig(db, tenantId);
}

export function resolveMediaUrl(row: { storage_key: string; storage_url?: string | null }): string {
  if (row.storage_url && row.storage_url.trim()) {
    return row.storage_url.trim();
  }
  return `/uploads/${row.storage_key}`;
}

/**
 * Prevents cross-tenant `/uploads/tenants/<other_id>/...` URL injection in tenant details.
 */
export function isTenantScopedUploadUrl(url: string | null | undefined, tenantId: string): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  const match = trimmed.match(/^\/(?:api\/)?uploads\/tenants\/([^/]+)\//);
  if (match && match[1] !== tenantId) {
    return false;
  }
  return true;
}

export async function uploadTenantMedia(opts: {
  db: DatabaseSync;
  tenantId: string;
  file: Express.Multer.File;
}): Promise<{ storageKey: string; storageUrl: string }> {
  const { db, tenantId, file } = opts;
  const ext = getSafeImageExtension(file.originalname || '', file.mimetype || '');
  const filename = `${crypto.randomUUID()}${ext}`;
  const storageKey = `tenants/${tenantId}/${filename}`;

  const cfgRow = db
    .prepare(`SELECT * FROM tenant_storage_configs WHERE tenant_id = ?`)
    .get(tenantId) as TenantStorageRow | undefined;

  const provider: StorageProvider = cfgRow?.provider || 'PLATFORM_DEFAULT';
  const token = cfgRow?.encrypted_token ? decryptStorageToken(cfgRow.encrypted_token) : '';

  if (provider === 'VERCEL_BLOB') {
    if (!token) {
      throw new Error('VERCEL_BLOB_TOKEN_MISSING: Configure a Vercel Blob Read/Write token for this wedding site.');
    }
    const res = await put(storageKey, file.buffer, {
      access: 'public',
      contentType: file.mimetype,
      token,
      addRandomSuffix: false,
    });
    return { storageKey, storageUrl: res.url };
  }

  if (provider === 'CLOUDINARY') {
    const cloudName = cfgRow?.bucket_or_cloud?.trim();
    if (!cloudName || !token) {
      throw new Error('CLOUDINARY_CONFIG_MISSING: Configure Cloudinary cloud name and upload preset/API credentials.');
    }
    const form = new FormData();
    const blob = new Blob([new Uint8Array(file.buffer)], { type: file.mimetype || 'image/jpeg' });
    form.append('file', blob, filename);
    form.append('folder', `shaadilink/${tenantId}`);

    if (token.includes(':')) {
      const [apiKey, apiSecret] = token.split(':', 2);
      const timestamp = Math.floor(Date.now() / 1000);
      const sigPayload = `folder=shaadilink/${tenantId}&timestamp=${timestamp}${apiSecret}`;
      const signature = crypto.createHash('sha1').update(sigPayload).digest('hex');
      form.append('api_key', apiKey);
      form.append('timestamp', String(timestamp));
      form.append('signature', signature);
    } else {
      form.append('upload_preset', token);
    }

    const resp = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
      method: 'POST',
      body: form,
    });
    if (!resp.ok) {
      const bodyText = await resp.text();
      throw new Error(`CLOUDINARY_UPLOAD_FAILED: ${resp.status} ${bodyText.slice(0, 200)}`);
    }
    const json = (await resp.json()) as { secure_url?: string; url?: string };
    const storageUrl = json.secure_url || json.url;
    if (!storageUrl) throw new Error('CLOUDINARY_UPLOAD_FAILED: No URL returned');
    return { storageKey, storageUrl };
  }

  if (provider === 'SUPABASE_STORAGE') {
    const baseUrl = (cfgRow?.storage_link || '').replace(/\/+$/, '');
    const bucket = cfgRow?.bucket_or_cloud?.trim();
    if (!baseUrl || !bucket || !token) {
      throw new Error('SUPABASE_CONFIG_MISSING: Configure Supabase URL, bucket name, and service token.');
    }
    const uploadEndpoint = `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${storageKey}`;
    const resp = await fetch(uploadEndpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': file.mimetype || 'application/octet-stream',
        'x-upsert': 'false',
      },
      body: new Uint8Array(file.buffer),
    });
    if (!resp.ok) {
      const bodyText = await resp.text();
      throw new Error(`SUPABASE_UPLOAD_FAILED: ${resp.status} ${bodyText.slice(0, 200)}`);
    }
    const storageUrl = `${baseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${storageKey}`;
    return { storageKey, storageUrl };
  }

  // PLATFORM_DEFAULT: use Vercel Blob if configured globally, else Neon Postgres, else local disk
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const res = await put(storageKey, file.buffer, {
      access: 'public',
      contentType: file.mimetype,
      token: process.env.BLOB_READ_WRITE_TOKEN,
      addRandomSuffix: false,
    });
    return { storageKey, storageUrl: res.url };
  }

  if (isNeonSyncEnabled()) {
    const storageUrl = await putNeonMediaBlob({
      storageKey,
      tenantId,
      contentType: file.mimetype || 'application/octet-stream',
      buffer: file.buffer,
    });
    return { storageKey, storageUrl };
  }

  const uploadRoot = getSafeUploadDir();
  const tenantDir = path.resolve(uploadRoot, 'tenants', tenantId);
  fs.mkdirSync(tenantDir, { recursive: true });
  const targetPath = path.resolve(tenantDir, filename);
  if (!targetPath.startsWith(tenantDir + path.sep)) {
    throw new Error('INVALID_STORAGE_PATH');
  }
  fs.writeFileSync(targetPath, file.buffer);
  return { storageKey, storageUrl: `/uploads/${storageKey}` };
}

export async function deleteTenantMedia(opts: {
  db: DatabaseSync;
  tenantId: string;
  storageKey: string;
  storageUrl?: string | null;
}): Promise<void> {
  const { db, tenantId, storageKey, storageUrl } = opts;

  if (storageUrl && storageUrl.includes('.blob.vercel-storage.com')) {
    const cfgRow = db
      .prepare(`SELECT provider, encrypted_token FROM tenant_storage_configs WHERE tenant_id = ?`)
      .get(tenantId) as { provider: StorageProvider; encrypted_token: string } | undefined;
    const token =
      cfgRow?.provider === 'VERCEL_BLOB' && cfgRow.encrypted_token
        ? decryptStorageToken(cfgRow.encrypted_token)
        : process.env.BLOB_READ_WRITE_TOKEN;
    if (token) {
      try {
        await del(storageUrl, { token });
      } catch {
        // Ignore remote deletion errors if already removed
      }
    }
    return;
  }

  if (storageUrl && storageUrl.startsWith('/api/media/') && isNeonSyncEnabled()) {
    try {
      await deleteNeonMediaBlob(storageKey);
    } catch {
      // Ignore remote deletion errors if already removed
    }
    return;
  }

  if (storageUrl && storageUrl.startsWith('/api/media/') && isNeonSyncEnabled()) {
    try {
      await deleteNeonMediaBlob(storageKey);
    } catch {
      // Ignore remote deletion errors if already removed
    }
    return;
  }

  const uploadRoot = getSafeUploadDir();
  const filePath = path.resolve(uploadRoot, storageKey);
  if (filePath.startsWith(uploadRoot + path.sep) && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}
