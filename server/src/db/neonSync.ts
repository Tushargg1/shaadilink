import crypto from 'node:crypto';
import fs from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { getConfig } from '../config.js';
import { closeDb } from './client.js';

const { Pool } = pg;

const SNAPSHOT_KEY = 'primary';

let pool: pg.Pool | null = null;
let lastSyncedEtag: string | null = null;
let initializedOnce = false;
let schemaReady = false;
let syncChain: Promise<unknown> = Promise.resolve();

function getNeonConnectionString(): string {
  return (
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    ''
  ).trim();
}

export function isNeonSyncEnabled(): boolean {
  return Boolean(getNeonConnectionString());
}

export function getNeonPool(): pg.Pool | null {
  const conn = getNeonConnectionString();
  if (!conn) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: conn,
      ssl: { rejectUnauthorized: false },
      max: 4,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
    });
  }
  return pool;
}

export async function closeNeonPool(): Promise<void> {
  if (pool) {
    try {
      await pool.end();
    } catch {
      // Ignore close errors
    }
    pool = null;
    schemaReady = false;
  }
}

async function ensureNeonTables(): Promise<pg.Pool | null> {
  const p = getNeonPool();
  if (!p) return null;
  if (schemaReady) return p;

  await p.query(`
    CREATE TABLE IF NOT EXISTS shaadilink_db_snapshots (
      snapshot_key TEXT PRIMARY KEY,
      data BYTEA NOT NULL,
      byte_size INTEGER NOT NULL,
      etag TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS shaadilink_media_blobs (
      storage_key TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      content_type TEXT NOT NULL,
      data BYTEA NOT NULL,
      byte_size INTEGER NOT NULL,
      etag TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_shaadilink_media_tenant
      ON shaadilink_media_blobs(tenant_id);
  `);
  schemaReady = true;
  return p;
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = syncChain.then(fn, fn);
  syncChain = next.catch(() => {});
  return next;
}

/**
 * Pulls the latest SQLite database snapshot from Neon Postgres if another
 * instance wrote a newer version (or on cold start).
 * Returns true if the local DB file was replaced.
 */
export function pullDbFromNeonIfNewer(): Promise<boolean> {
  if (!isNeonSyncEnabled()) return Promise.resolve(false);

  return enqueue(async () => {
    try {
      const p = await ensureNeonTables();
      if (!p) return false;

      const metaRes = await p.query<{ etag: string }>(
        `SELECT etag FROM shaadilink_db_snapshots WHERE snapshot_key = $1`,
        [SNAPSHOT_KEY],
      );
      initializedOnce = true;
      if (metaRes.rows.length === 0) {
        return false;
      }
      const remoteEtag = metaRes.rows[0].etag;
      if (lastSyncedEtag && remoteEtag === lastSyncedEtag) {
        return false;
      }

      const dataRes = await p.query<{ data: Buffer; etag: string }>(
        `SELECT data, etag FROM shaadilink_db_snapshots WHERE snapshot_key = $1`,
        [SNAPSHOT_KEY],
      );
      if (dataRes.rows.length === 0) return false;
      const buf = dataRes.rows[0].data;
      if (!buf || buf.length < 100) return false;

      const cfg = getConfig();
      closeDb();
      fs.mkdirSync(cfg.DATA_DIR, { recursive: true });
      for (const suffix of ['-wal', '-shm']) {
        const walPath = `${cfg.DB_PATH}${suffix}`;
        if (fs.existsSync(walPath)) fs.rmSync(walPath, { force: true });
      }
      fs.writeFileSync(cfg.DB_PATH, buf);
      lastSyncedEtag = dataRes.rows[0].etag;
      return true;
    } catch (err) {
      console.error('[neonSync] pull error:', err);
      return false;
    }
  });
}

/**
 * Flushes SQLite WAL into the main DB file and persists the snapshot
 * into Neon Postgres (`shaadilink_db_snapshots`).
 */
export function pushDbToNeon(db: DatabaseSync): Promise<void> {
  if (!isNeonSyncEnabled()) return Promise.resolve();

  return enqueue(async () => {
    try {
      const p = await ensureNeonTables();
      if (!p) return;

      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      const cfg = getConfig();
      if (!fs.existsSync(cfg.DB_PATH)) return;
      const buf = fs.readFileSync(cfg.DB_PATH);
      if (buf.length < 100) return;

      const etag = crypto.createHash('sha256').update(buf).digest('hex');
      await p.query(
        `INSERT INTO shaadilink_db_snapshots (snapshot_key, data, byte_size, etag, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (snapshot_key) DO UPDATE SET
           data = EXCLUDED.data,
           byte_size = EXCLUDED.byte_size,
           etag = EXCLUDED.etag,
           updated_at = NOW()`,
        [SNAPSHOT_KEY, buf, buf.length, etag],
      );
      lastSyncedEtag = etag;
      initializedOnce = true;
    } catch (err) {
      console.error('[neonSync] push error:', err);
    }
  });
}

export async function pingNeon(): Promise<boolean> {
  const p = getNeonPool();
  if (!p) return false;
  try {
    await p.query('SELECT 1 AS ok');
    return true;
  } catch {
    return false;
  }
}

export async function putNeonMediaBlob(opts: {
  storageKey: string;
  tenantId: string;
  contentType: string;
  buffer: Buffer;
}): Promise<string> {
  const p = await ensureNeonTables();
  if (!p) {
    throw new Error('NEON_NOT_CONFIGURED');
  }
  const etag = crypto.createHash('sha256').update(opts.buffer).digest('hex').slice(0, 24);
  await p.query(
    `INSERT INTO shaadilink_media_blobs (storage_key, tenant_id, content_type, data, byte_size, etag, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (storage_key) DO UPDATE SET
       content_type = EXCLUDED.content_type,
       data = EXCLUDED.data,
       byte_size = EXCLUDED.byte_size,
       etag = EXCLUDED.etag`,
    [opts.storageKey, opts.tenantId, opts.contentType, opts.buffer, opts.buffer.length, etag],
  );
  return `/api/media/${opts.storageKey}`;
}

export async function getNeonMediaBlob(storageKey: string): Promise<{
  tenantId: string;
  contentType: string;
  data: Buffer;
  etag: string;
} | null> {
  const p = await ensureNeonTables();
  if (!p) return null;
  const res = await p.query<{
    tenant_id: string;
    content_type: string;
    data: Buffer;
    etag: string;
  }>(
    `SELECT tenant_id, content_type, data, etag FROM shaadilink_media_blobs WHERE storage_key = $1`,
    [storageKey],
  );
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  return {
    tenantId: row.tenant_id,
    contentType: row.content_type,
    data: row.data,
    etag: row.etag,
  };
}

export async function deleteNeonMediaBlob(storageKey: string): Promise<void> {
  const p = await ensureNeonTables();
  if (!p) return;
  await p.query(`DELETE FROM shaadilink_media_blobs WHERE storage_key = $1`, [storageKey]);
}

export function getNeonSyncStatus(): { enabled: boolean; initialized: boolean } {
  return { enabled: isNeonSyncEnabled(), initialized: initializedOnce };
}
