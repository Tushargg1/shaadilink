import type { NextFunction, Request, Response } from 'express';

interface RateLimitOptions {
  keyPrefix: string;
  windowMs: number;
  max: number;
}

const buckets = new Map<string, number[]>();

/**
 * Lightweight in-memory sliding-window rate limiter for auth and guest-access endpoints.
 */
export function createRateLimiter(opts: RateLimitOptions) {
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
    const cutoff = now - opts.windowMs;

    const existing = (buckets.get(key) || []).filter((ts) => ts > cutoff);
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
    buckets.set(key, existing);

    if (buckets.size > 5000) {
      for (const [bKey, timestamps] of buckets.entries()) {
        if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
          buckets.delete(bKey);
        }
      }
    }

    next();
  };
}
