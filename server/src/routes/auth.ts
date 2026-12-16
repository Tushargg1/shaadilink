import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { isValidTenantSlug } from '../../../shared/normalize.js';
import type { UserRole } from '../../../shared/types.js';
import {
  buildSessionCookieOptions,
  COUPLE_COOKIE_NAME,
  createSession,
  guestCookieName,
  hashPassword,
  mapUserRowToDto,
  PLATFORM_COOKIE_NAME,
  revokeSessionByToken,
  verifyPassword,
} from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';

const coupleRegisterSchema = z.object({
  groomName: z.string().trim().min(1).max(100),
  brideName: z.string().trim().min(1).max(100),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/, 'Slug must be 3-50 lowercase letters, numbers, or hyphens'),
  email: z.string().trim().email(),
  password: z.string().min(6).max(100),
  weddingDate: z.string().optional().default(''),
  city: z.string().optional().default(''),
  themePreset: z.string().min(1).max(120).optional().default('ROYAL_MAROON'),
  planId: z.enum(['plan_normal', 'plan_all_features']).optional(),
  planPurchased: z.boolean().optional().default(true),
  planPriceInr: z.number().int().min(999).max(3999).optional().default(1999),
});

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
  const loginLimiter = createRateLimiter({ db, keyPrefix: 'auth_login', windowMs: 5 * 60 * 1000, max: 30 });
  const registerLimiter = createRateLimiter({ db, keyPrefix: 'couple_register', windowMs: 15 * 60 * 1000, max: 15 });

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

  router.post('/auth/platform/login', loginLimiter, (req, res) => {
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

  router.post('/auth/couple/register', registerLimiter, (req, res) => {
    const parsed = coupleRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid registration details',
        details: parsed.error.flatten(),
      });
      return;
    }

    const d = parsed.data;
    if (!isValidTenantSlug(d.slug)) {
      res.status(400).json({ error: 'INVALID_SLUG', message: 'This wedding URL slug is reserved or invalid.' });
      return;
    }
    const existingSlug = db.prepare(`SELECT id FROM tenants WHERE slug = ? OR requested_slug = ?`).get(d.slug, d.slug);
    if (existingSlug) {
      res.status(409).json({ error: 'SLUG_TAKEN', message: 'This wedding URL slug is already taken. Please choose another.' });
      return;
    }
    const existingEmail = db.prepare(`SELECT id FROM users WHERE LOWER(email) = LOWER(?)`).get(d.email);
    if (existingEmail) {
      res.status(409).json({ error: 'EMAIL_TAKEN', message: 'An account with this email already exists.' });
      return;
    }

    const selectedPlan = (
      d.planId
        ? db.prepare(`SELECT id, slug, features_json FROM subscription_plans WHERE id=? AND is_active=1`).get(d.planId)
        : db.prepare(`SELECT id, slug, features_json FROM subscription_plans WHERE is_active=1 ORDER BY price_inr DESC LIMIT 1`).get()
    ) as { id: string; slug: string; features_json: string } | undefined;
    if (!selectedPlan) {
      res.status(500).json({ error: 'NO_PLAN', message: 'No active subscription plan available' });
      return;
    }

    const tenantId = `ten_${crypto.randomUUID().replace(/-/g, '')}`;
    const userId = `usr_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();
    const title = `${d.groomName} & ${d.brideName} — Shubh Vivah`;
    const hashtag = `#${d.groomName.split(/\s+/)[0]}Ki${d.brideName.split(/\s+/)[0]}`;

    const purchasedAt = d.planPurchased ? now : null;
    const expiresAt =
      selectedPlan.slug === 'normal'
        ? (() => {
            const dt = new Date();
            dt.setUTCDate(dt.getUTCDate() + 30);
            return dt.toISOString().slice(0, 10);
          })()
        : null;
    db.prepare(`
      INSERT INTO tenants (
        id, slug, title, groom_name, bride_name, wedding_date, city,
        theme_preset, reveal_style, music_enabled, music_url,
        hashtag, blessing_text, hero_subtitle, story_text,
        groom_bio, bride_bio, plan_id, plan_purchased, plan_price_inr, plan_purchased_at,
        couple_feature_toggles_json, expires_at, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CURTAIN', 0, NULL, ?, '', '', '', '', '', ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
    `).run(
      tenantId, d.slug, title, d.groomName, d.brideName, d.weddingDate, d.city,
      d.themePreset || 'ROYAL_MAROON', hashtag, selectedPlan.id,
      d.planPurchased ? 1 : 0, d.planPriceInr ?? 1999, purchasedAt,
      selectedPlan.features_json, expiresAt, now, now
    );

    db.prepare(`
      INSERT INTO users (id, tenant_id, email, name, role, password_hash, is_active, created_at)
      VALUES (?, ?, ?, ?, 'GROOM', ?, 1, ?)
    `).run(userId, tenantId, d.email, d.groomName, hashPassword(d.password), now);

    const { rawToken, ttlMs } = createSession(db, {
      scope: 'COUPLE',
      tenantId,
      userId,
      guestId: null,
      role: 'GROOM',
    });

    res.cookie(
      COUPLE_COOKIE_NAME,
      rawToken,
      buildSessionCookieOptions(req, ttlMs),
    );

    res.status(201).json({
      ok: true,
      slug: d.slug,
      tenantSlug: d.slug,
      status: 'PENDING',
      planPurchased: d.planPurchased,
      planPriceInr: d.planPriceInr,
      message: 'Account created and plan confirmed! Customize your template and details now — your public wedding link will go live once approved by the admin.',
    });
  });

  router.post('/auth/couple/login', loginLimiter, (req, res) => {
    const parsed = loginBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        details: parsed.error.flatten(),
      });
      return;
    }

    let tenantId = req.tenantCtx?.tenant.id ?? null;
    let tenantSlug = req.tenantCtx?.tenant.slug ?? null;
    let tenantStatus = req.tenantCtx?.tenant.status ?? null;
    let row: UserAuthRow | undefined;

    if (tenantId) {
      row = findCoupleUserStmt.get(tenantId, parsed.data.email) as UserAuthRow | undefined;
    } else {
      const globalRow = db.prepare(`
        SELECT u.id, u.tenant_id, u.email, u.name, u.role, u.password_hash, u.is_active, u.created_at,
               t.slug AS t_slug, t.status AS t_status
        FROM users u
        JOIN tenants t ON t.id = u.tenant_id
        WHERE LOWER(u.email) = LOWER(?)
          AND u.role IN ('GROOM', 'BRIDE', 'SCANNER')
        LIMIT 1
      `).get(parsed.data.email) as (UserAuthRow & { t_slug: string; t_status: string }) | undefined;

      if (globalRow) {
        if (globalRow.t_status === 'SUSPENDED') {
          res.status(403).json({
            error: 'TENANT_SUSPENDED',
            message: 'Your wedding site has been suspended. Please contact support.',
          });
          return;
        }
        row = globalRow;
        tenantId = globalRow.tenant_id;
        tenantSlug = globalRow.t_slug;
        tenantStatus = globalRow.t_status as any;
      }
    }

    if (
      !row ||
      !tenantId ||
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

    res.json({ user: mapUserRowToDto(row), tenantSlug, tenantStatus });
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
