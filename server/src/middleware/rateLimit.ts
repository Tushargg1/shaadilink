import type { NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';

interface RateLimitOptions {
  keyPrefix: string;
  windowMs: number;
  max: number;
  db?: DatabaseSync;
}

const memBuckets = new Map<string, number[]>();

/**
 * Rate limiter backed by SQLite when `db` is provided (persists across restarts and
 * multi-instance serverless invocations synced via Blob), with in-memory fallback.
 */
export function createRateLimiter(opts: RateLimitOptions) {
  const db = opts.db;
  const getStmt = db?.prepare(`SELECT count, window_start FROM rate_limits WHERE bucket_key = ?`);
  const upsertStmt = db?.prepare(`
    INSERT INTO rate_limits (bucket_key, count, window_start)
    VALUES (?, ?, ?)
    ON CONFLICT(bucket_key) DO UPDATE SET
      count = excluded.count,
      window_start = excluded.window_start
  `);

  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0]?.trim()
        : undefined) ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';

    const tenantPart = req.tenantCtx?.tenant.id || 'platform';
    const key = `${opts.keyPrefix}:${tenantPart}:${ip}`;
    const now = Date.now();

    if (db && getStmt && upsertStmt) {
      const row = getStmt.get(key) as { count: number; window_start: number } | undefined;
      if (!row || now - row.window_start >= opts.windowMs) {
        upsertStmt.run(key, 1, now);
        next();
        return;
      }
      if (row.count >= opts.max) {
        const retryAfterSec = Math.max(1, Math.ceil((row.window_start + opts.windowMs - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          error: 'RATE_LIMITED',
          message: 'Too many attempts. Please wait a moment and try again.',
          retryAfterSeconds: retryAfterSec,
        });
        return;
      }
      upsertStmt.run(key, row.count + 1, row.window_start);
      next();
      return;
    }

    const cutoff = now - opts.windowMs;
    const existing = (memBuckets.get(key) || []).filter((ts) => ts > cutoff);
    if (existing.length >= opts.max) {
      const oldest = existing[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + opts.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many attempts. Please wait a moment and try again.',
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }
    existing.push(now);
    memBuckets.set(key, existing);
    next();
  };
}
