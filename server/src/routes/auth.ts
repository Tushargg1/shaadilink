import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { UserRole } from '../../../shared/types.js';
import {
  buildSessionCookieOptions,
  COUPLE_COOKIE_NAME,
  createSession,
  guestCookieName,
  mapUserRowToDto,
  PLATFORM_COOKIE_NAME,
  revokeSessionByToken,
  verifyPassword,
} from '../middleware/auth.js';

const loginBodySchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

const logoutBodySchema = z
  .object({
    scope: z.enum(['PLATFORM', 'COUPLE', 'GUEST', 'ALL']).optional(),
  })
  .optional();

interface UserAuthRow {
  id: string;
  tenant_id: string | null;
  email: string;
  name: string;
  role: UserRole;
  password_hash: string;
  is_active: number;
  created_at: string;
}

export function createAuthRouter(db: DatabaseSync): Router {
  const router = Router();

  const findPlatformAdminStmt = db.prepare(`
    SELECT id, tenant_id, email, name, role, password_hash, is_active, created_at
    FROM users
    WHERE LOWER(email) = LOWER(?)
      AND role = 'PLATFORM_ADMIN'
      AND tenant_id IS NULL
  `);

  const findCoupleUserStmt = db.prepare(`
    SELECT id, tenant_id, email, name, role, password_hash, is_active, created_at
    FROM users
    WHERE tenant_id = ?
      AND LOWER(email) = LOWER(?)
      AND role IN ('GROOM', 'BRIDE', 'SCANNER')
  `);

  router.post('/auth/platform/login', (req, res) => {
    const parsed = loginBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        details: parsed.error.flatten(),
      });
      return;
    }

    const row = findPlatformAdminStmt.get(parsed.data.email) as
      | UserAuthRow
      | undefined;

    if (
      !row ||
      row.is_active !== 1 ||
      !verifyPassword(parsed.data.password, row.password_hash)
    ) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS' });
      return;
    }

    const { rawToken, ttlMs } = createSession(db, {
      scope: 'PLATFORM',
      tenantId: null,
      userId: row.id,
      guestId: null,
      role: 'PLATFORM_ADMIN',
    });

    res.cookie(
      PLATFORM_COOKIE_NAME,
      rawToken,
      buildSessionCookieOptions(req, ttlMs),
    );

    res.json({ user: mapUserRowToDto(row) });
  });

  router.post('/auth/couple/login', (req, res) => {
    if (!req.tenantCtx) {
      res.status(400).json({
        error: 'TENANT_REQUIRED',
        message: 'Couple login requires a couple wedding site context',
      });
      return;
    }

    const parsed = loginBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        details: parsed.error.flatten(),
      });
      return;
    }

    const tenantId = req.tenantCtx.tenant.id;
    const row = findCoupleUserStmt.get(tenantId, parsed.data.email) as
      | UserAuthRow
      | undefined;

    if (
      !row ||
      row.is_active !== 1 ||
      !verifyPassword(parsed.data.password, row.password_hash)
    ) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS' });
      return;
    }

    const { rawToken, ttlMs } = createSession(db, {
      scope: 'COUPLE',
      tenantId,
      userId: row.id,
      guestId: null,
      role: row.role,
    });

    res.cookie(
      COUPLE_COOKIE_NAME,
      rawToken,
      buildSessionCookieOptions(req, ttlMs),
    );

    res.json({ user: mapUserRowToDto(row) });
  });

  router.post('/auth/logout', (req, res) => {
    const parsed = logoutBodySchema.safeParse(req.body);
    const scope = parsed.success && parsed.data?.scope ? parsed.data.scope : 'ALL';
    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const clearOpts = buildSessionCookieOptions(req);

    if (scope === 'PLATFORM' || scope === 'ALL') {
      revokeSessionByToken(db, cookies[PLATFORM_COOKIE_NAME]);
      res.clearCookie(PLATFORM_COOKIE_NAME, clearOpts);
    }

    if (scope === 'COUPLE' || scope === 'ALL') {
      revokeSessionByToken(db, cookies[COUPLE_COOKIE_NAME]);
      res.clearCookie(COUPLE_COOKIE_NAME, clearOpts);
    }

    if ((scope === 'GUEST' || scope === 'ALL') && req.tenantCtx) {
      const gName = guestCookieName(req.tenantCtx.tenant.slug);
      revokeSessionByToken(db, cookies[gName]);
      res.clearCookie(gName, clearOpts);
    }

    res.json({ ok: true });
  });

  router.get('/auth/me', (req, res) => {
    res.json({
      mode: req.tenantCtx ? 'TENANT' : 'PLATFORM',
      tenantSlug: req.tenantCtx?.tenant.slug ?? null,
      platformUser: req.auth?.platformUser ?? null,
      coupleUser: req.auth?.coupleUser ?? null,
      guest: req.auth?.guest ?? null,
    });
  });

  return router;
}
