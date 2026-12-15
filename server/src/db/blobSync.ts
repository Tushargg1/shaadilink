import fs from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { get, put } from '@vercel/blob';
import { getConfig } from '../config.js';
import { closeDb } from './client.js';

const BLOB_DB_PATHNAME = 'shaadilink/shaadi.db';

let lastSyncedEtag: string | null = null;
let initializedOnce = false;
let syncChain: Promise<unknown> = Promise.resolve();

export function isBlobSyncEnabled(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = syncChain.then(fn, fn);
  syncChain = next.catch(() => {});
  return next;
}

/**
 * Pulls the latest SQLite database snapshot from Vercel Blob if another
 * serverless instance wrote a newer version (or on cold start).
 * Returns true if the local DB file was replaced and the Express app must rebuild.
 */
export function pullDbFromBlobIfNewer(): Promise<boolean> {
  if (!isBlobSyncEnabled()) return Promise.resolve(false);

  return enqueue(async () => {
    try {
      const result = await get(BLOB_DB_PATHNAME, {
        access: 'private',
        useCache: false,
        ifNoneMatch: initializedOnce && lastSyncedEtag ? lastSyncedEtag : undefined,
      });

      initializedOnce = true;
      if (!result || result.statusCode === 304 || !result.stream) {
        return false;
      }

      const arrayBuf = await new Response(result.stream).arrayBuffer();
      const buf = Buffer.from(arrayBuf);
      if (buf.length < 100) return false;

      const cfg = getConfig();
      closeDb();
      fs.mkdirSync(cfg.DATA_DIR, { recursive: true });
      for (const suffix of ['-wal', '-shm']) {
        const walPath = `${cfg.DB_PATH}${suffix}`;
        if (fs.existsSync(walPath)) fs.rmSync(walPath, { force: true });
      }
      fs.writeFileSync(cfg.DB_PATH, buf);
      lastSyncedEtag = result.blob.etag;
      return true;
    } catch (err) {
      console.error('[blobSync] pull error:', err);
      return false;
    }
  });
}

/**
 * Flushes SQLite WAL into the main DB file and uploads the snapshot to Vercel Blob
 * before the HTTP mutation response completes.
 */
export function pushDbToBlob(db: DatabaseSync): Promise<void> {
  if (!isBlobSyncEnabled()) return Promise.resolve();

  return enqueue(async () => {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      const cfg = getConfig();
      if (!fs.existsSync(cfg.DB_PATH)) return;
      const buf = fs.readFileSync(cfg.DB_PATH);
      const res = await put(BLOB_DB_PATHNAME, buf, {
        access: 'private',
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: 'application/octet-stream',
      });
      lastSyncedEtag = res.etag;
      initializedOnce = true;
    } catch (err) {
      console.error('[blobSync] push error:', err);
    }
  });
}
