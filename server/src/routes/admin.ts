import crypto from 'node:crypto';
import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { isValidTenantSlug } from '../../../shared/normalize.js';
import { hashPassword } from '../middleware/auth.js';
import { parsePlanFeatures } from '../services/featureResolver.js';
import { getTenantStorageConfig, upsertTenantStorageConfig } from '../utils/tenantStorage.js';
import { isSafeHttpOrUploadUrl } from '../utils/upload.js';

function requirePlatformAdmin(req: any, res: any, next: any) {
  if (!req.auth?.platformUser || req.auth.platformUser.role !== 'PLATFORM_ADMIN') {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Platform admin access required' });
    return;
  }
  next();
}

function addDaysIso(isoDate: string, days: number): string {
  const dt = new Date(isoDate.slice(0, 10) + 'T00:00:00Z');
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function capNormalExpiry(startIso: string, requestedExpires: string | null | undefined): string {
  const maxIso = addDaysIso(startIso, 30);
  if (requestedExpires && requestedExpires <= maxIso) return requestedExpires;
  return maxIso;
}

const createTenantSchema = z.object({
  slug: z.string().min(3).max(64),
  title: z.string().min(1).max(200),
  groomName: z.string().min(1).max(100),
  brideName: z.string().min(1).max(100),
  weddingDate: z.string().optional().default(''),
  city: z.string().optional().default(''),
  planId: z.string().min(1),
  groomEmail: z.string().email(),
  groomPassword: z.string().min(6),
  brideEmail: z.string().email(),
  bridePassword: z.string().min(6),
  themePreset: z.string().min(1).max(120).optional().default('ROYAL_MAROON'),
  goLiveAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

const updateTenantStatusSchema = z.object({
  status: z.enum(['PENDING','ACTIVE','SUSPENDED']),
});

const updateFeatureOverridesSchema = z.object({
  overrides: z.record(z.string(), z.boolean().nullable()),
});

const updateGatingConfigSchema = z.object({
  gatingConfig: z.object({
    invitationCard: z.boolean().optional(),
    liveUpdates: z.boolean().optional(),
    preweddingGallery: z.boolean().optional(),
    mainGallery: z.boolean().optional(),
    visitorGallery: z.boolean().optional(),
    visitorUpload: z.boolean().optional(),
    rsvpPasses: z.boolean().optional(),
  }),
});

const updatePlanSchema = z.object({
  planId: z.string().min(1),
});

export function createAdminRouter(db: DatabaseSync): Router {
  const router = Router();
  router.use(requirePlatformAdmin);

  // ── Subscription Plans ──────────────────────────────────────────────────────
  router.get('/plans', (_req, res) => {
    const rows = db.prepare(`SELECT * FROM subscription_plans ORDER BY price_inr`).all();
    res.json({ plans: rows });
  });

  // ── Tenants ─────────────────────────────────────────────────────────────────
  router.get('/tenants', (_req, res) => {
    const rows = db.prepare(`
      SELECT t.*, p.name AS plan_name, p.slug AS plan_slug, p.price_inr AS plan_base_price_inr,
        COALESCE(s.provider, 'PLATFORM_DEFAULT') AS storage_provider,
        COALESCE(s.account_email, '') AS storage_account_email,
        COALESCE(s.storage_link, '') AS storage_link,
        COALESCE(s.bucket_or_cloud, '') AS storage_bucket,
        COALESCE(s.notes, '') AS storage_notes,
        CASE WHEN COALESCE(s.encrypted_token, '') != '' THEN 1 ELSE 0 END AS storage_has_token
      FROM tenants t
      JOIN subscription_plans p ON p.id = t.plan_id
      LEFT JOIN tenant_storage_configs s ON s.tenant_id = t.id
      ORDER BY t.created_at DESC
    `).all();
    res.json({ tenants: rows });
  });

  router.post('/tenants', (req, res) => {
    const parsed = createTenantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;

    if (!isValidTenantSlug(d.slug)) {
      res.status(400).json({ error: 'INVALID_SLUG', message: 'Slug must be 3-64 lowercase alphanumeric/dash characters' });
      return;
    }

    const plan = db.prepare(`SELECT * FROM subscription_plans WHERE id = ? AND is_active = 1`).get(d.planId) as any;
    if (!plan) {
      res.status(400).json({ error: 'PLAN_NOT_FOUND' });
      return;
    }

    const existing = db.prepare(`SELECT id FROM tenants WHERE slug = ?`).get(d.slug);
    if (existing) {
      res.status(409).json({ error: 'SLUG_TAKEN', message: `Slug "${d.slug}" is already in use` });
      return;
    }

    const now = new Date().toISOString();
    const tenantId = `tenant_${crypto.randomUUID().replace(/-/g,'')}`;
    const groomId = `user_${crypto.randomUUID().replace(/-/g,'')}`;
    const brideId = `user_${crypto.randomUUID().replace(/-/g,'')}`;
    const scannerId = `user_${crypto.randomUUID().replace(/-/g,'')}`;
    const planFeatures = parsePlanFeatures(plan.features_json);
    const defaultGating = { invitationCard:false, liveUpdates:true, mainGallery:true, visitorGallery:true, visitorUpload:true, rsvpPasses:true };

    const startIso = d.goLiveAt || now.slice(0, 10);
    const effectiveExpiresAt =
      plan.slug === 'normal' ? capNormalExpiry(startIso, d.expiresAt) : d.expiresAt || null;

    db.prepare(`
      INSERT INTO tenants (
        id, slug, title, groom_name, bride_name, wedding_date, city,
        theme_preset, reveal_style, music_enabled, music_url,
        hashtag, blessing_text, hero_subtitle, story_text,
        groom_bio, groom_photo_media_id, bride_bio, bride_photo_media_id,
        plan_id, admin_feature_overrides_json, couple_feature_toggles_json,
        gating_config_json, go_live_at, expires_at, status, created_at, updated_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(
      tenantId, d.slug, d.title, d.groomName, d.brideName,
      d.weddingDate, d.city, d.themePreset, 'NONE', 0, null,
      `#${d.groomName.split(' ')[0]}Ki${d.brideName.split(' ')[0]}`, '', '', '',
      '', null, '', null,
      d.planId, '{}', JSON.stringify(planFeatures),
      JSON.stringify(defaultGating), d.goLiveAt || null, effectiveExpiresAt, 'ACTIVE', now, now,
    );

    db.prepare(`INSERT INTO users (id,tenant_id,email,name,role,password_hash,is_active,created_at) VALUES (?,?,?,?,?,?,?,?)`).run(
      groomId, tenantId, d.groomEmail, d.groomName, 'GROOM', hashPassword(d.groomPassword), 1, now
    );
    db.prepare(`INSERT INTO users (id,tenant_id,email,name,role,password_hash,is_active,created_at) VALUES (?,?,?,?,?,?,?,?)`).run(
      brideId, tenantId, d.brideEmail, d.brideName, 'BRIDE', hashPassword(d.bridePassword), 1, now
    );
    db.prepare(`INSERT INTO users (id,tenant_id,email,name,role,password_hash,is_active,created_at) VALUES (?,?,?,?,?,?,?,?)`).run(
      scannerId, tenantId, `scanner@${d.slug}.in`, 'Scanner', 'SCANNER', hashPassword('Scanner@1234'), 1, now
    );

    const tenant = db.prepare(`SELECT * FROM tenants WHERE id = ?`).get(tenantId);
    res.status(201).json({ tenant });
  });

  router.get('/tenants/:tenantId', (req, res) => {
    const tenant = db.prepare(`SELECT t.*, p.name AS plan_name FROM tenants t JOIN subscription_plans p ON p.id=t.plan_id WHERE t.id=?`).get(req.params.tenantId);
    if (!tenant) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    res.json({ tenant });
  });

  router.patch('/tenants/:tenantId/status', (req, res) => {
    const parsed = updateTenantStatusSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const result = db.prepare(`UPDATE tenants SET status=?, updated_at=? WHERE id=?`).run(parsed.data.status, new Date().toISOString(), req.params.tenantId);
    if (result.changes === 0) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    res.json({ ok: true });
  });

  const slugApprovalSchema = z.object({
    action: z.enum(['APPROVE', 'REJECT']),
  });

  router.patch('/tenants/:tenantId/slug-approval', (req, res) => {
    const parsed = slugApprovalSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tenant = db.prepare(`SELECT id, slug, requested_slug FROM tenants WHERE id=?`).get(req.params.tenantId) as
      | { id: string; slug: string; requested_slug: string | null }
      | undefined;
    if (!tenant) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    if (!tenant.requested_slug) { res.status(400).json({ error: 'NO_PENDING_SLUG' }); return; }
    const now = new Date().toISOString();
    if (parsed.data.action === 'APPROVE') {
      if (!isValidTenantSlug(tenant.requested_slug)) {
        res.status(400).json({ error: 'INVALID_SLUG', message: 'Requested link slug is reserved or invalid.' });
        return;
      }
      const conflict = db
        .prepare(`SELECT id FROM tenants WHERE slug=? AND id != ?`)
        .get(tenant.requested_slug, tenant.id);
      if (conflict) {
        res.status(409).json({ error: 'SLUG_TAKEN', message: 'Another wedding site already claimed this slug.' });
        return;
      }
      db.prepare(`UPDATE tenants SET slug=?, requested_slug=NULL, status='ACTIVE', updated_at=? WHERE id=?`).run(
        tenant.requested_slug,
        now,
        tenant.id,
      );
      res.json({ ok: true, slug: tenant.requested_slug });
      return;
    }
    db.prepare(`UPDATE tenants SET requested_slug=NULL, updated_at=? WHERE id=?`).run(now, tenant.id);
    res.json({ ok: true, slug: tenant.slug });
  });

  router.patch('/tenants/:tenantId/plan', (req, res) => {
    const parsed = updatePlanSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const plan = db.prepare(`SELECT * FROM subscription_plans WHERE id=? AND is_active=1`).get(parsed.data.planId) as any;
    if (!plan) { res.status(400).json({ error: 'PLAN_NOT_FOUND' }); return; }
    const existing = db.prepare(`SELECT go_live_at, created_at, expires_at FROM tenants WHERE id=?`).get(req.params.tenantId) as any;
    if (!existing) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    const planFeatures = parsePlanFeatures(plan.features_json);
    const startIso = (existing.go_live_at || existing.created_at || new Date().toISOString()).slice(0, 10);
    const nextExpires = plan.slug === 'normal' ? capNormalExpiry(startIso, existing.expires_at) : null;
    db.prepare(`
      UPDATE tenants
      SET plan_id=?, plan_price_inr=?, couple_feature_toggles_json=?, expires_at=?, updated_at=?
      WHERE id=?
    `).run(
      parsed.data.planId,
      plan.price_inr,
      JSON.stringify(planFeatures),
      nextExpires,
      new Date().toISOString(),
      req.params.tenantId,
    );
    res.json({ ok: true, expiresAt: nextExpires });
  });

  const scheduleSchema = z.object({
    goLiveAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  });

  router.patch('/tenants/:tenantId/schedule', (req, res) => {
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      return;
    }
    const existing = db
      .prepare(`SELECT t.id, t.go_live_at, t.expires_at, t.created_at, p.slug AS plan_slug FROM tenants t JOIN subscription_plans p ON p.id=t.plan_id WHERE t.id=?`)
      .get(req.params.tenantId) as any;
    if (!existing) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    const nextGoLive = parsed.data.goLiveAt !== undefined ? parsed.data.goLiveAt : existing.go_live_at;
    let nextExpires = parsed.data.expiresAt !== undefined ? parsed.data.expiresAt : existing.expires_at;
    if (existing.plan_slug === 'normal') {
      const startIso = (nextGoLive || existing.created_at || new Date().toISOString()).slice(0, 10);
      nextExpires = capNormalExpiry(startIso, nextExpires);
    }
    db.prepare(`UPDATE tenants SET go_live_at=?, expires_at=?, updated_at=? WHERE id=?`).run(
      nextGoLive || null,
      nextExpires || null,
      new Date().toISOString(),
      req.params.tenantId,
    );
    res.json({ ok: true, goLiveAt: nextGoLive || null, expiresAt: nextExpires || null });
  });

  router.patch('/tenants/:tenantId/feature-overrides', (req, res) => {
    const parsed = updateFeatureOverridesSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tenant = db.prepare(`SELECT admin_feature_overrides_json FROM tenants WHERE id=?`).get(req.params.tenantId) as any;
    if (!tenant) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    const existing = JSON.parse(tenant.admin_feature_overrides_json || '{}');
    const merged = { ...existing, ...parsed.data.overrides };
    db.prepare(`UPDATE tenants SET admin_feature_overrides_json=?, updated_at=? WHERE id=?`).run(JSON.stringify(merged), new Date().toISOString(), req.params.tenantId);
    res.json({ ok: true, overrides: merged });
  });

  router.patch('/tenants/:tenantId/gating', (req, res) => {
    const parsed = updateGatingConfigSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tenant = db.prepare(`SELECT gating_config_json FROM tenants WHERE id=?`).get(req.params.tenantId) as any;
    if (!tenant) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    const existing = JSON.parse(tenant.gating_config_json || '{}');
    const merged = { ...existing, ...parsed.data.gatingConfig };
    db.prepare(`UPDATE tenants SET gating_config_json=?, updated_at=? WHERE id=?`).run(JSON.stringify(merged), new Date().toISOString(), req.params.tenantId);
    res.json({ ok: true, gatingConfig: merged });
  });

  // ── Per-Tenant Blob Storage & Account Tracking ──────────────────────────────
  const adminStorageSchema = z.object({
    provider: z.enum(['PLATFORM_DEFAULT', 'VERCEL_BLOB', 'CLOUDINARY', 'SUPABASE_STORAGE']),
    accountEmail: z.string().max(160).optional().default(''),
    storageLink: z.string().max(500).optional().default(''),
    bucketOrCloud: z.string().max(160).optional().default(''),
    token: z.string().max(500).optional(),
    clearToken: z.boolean().optional(),
    notes: z.string().max(500).optional().default(''),
  });

  router.get('/tenants/:tenantId/storage', (req, res) => {
    const tenant = db.prepare(`SELECT id FROM tenants WHERE id=?`).get(req.params.tenantId);
    if (!tenant) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    res.json({ storage: getTenantStorageConfig(db, req.params.tenantId) });
  });

  router.put('/tenants/:tenantId/storage', (req, res) => {
    const tenant = db.prepare(`SELECT id FROM tenants WHERE id=?`).get(req.params.tenantId);
    if (!tenant) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    const parsed = adminStorageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    if (d.storageLink && !isSafeHttpOrUploadUrl(d.storageLink, false)) {
      res.status(400).json({ error: 'INVALID_STORAGE_LINK', message: 'Storage link must start with http:// or https://' });
      return;
    }
    const storage = upsertTenantStorageConfig(db, req.params.tenantId, {
      provider: d.provider,
      accountEmail: d.accountEmail,
      storageLink: d.storageLink,
      bucketOrCloud: d.bucketOrCloud,
      token: d.token,
      clearToken: d.clearToken,
      notes: d.notes,
    });
    res.json({ ok: true, storage });
  });

  // ── Access Requests (admin view) ─────────────────────────────────────────────
  router.get('/tenants/:tenantId/access-requests', (req, res) => {
    const rows = db.prepare(`SELECT * FROM access_requests WHERE tenant_id=? ORDER BY created_at DESC`).all(req.params.tenantId);
    res.json({ accessRequests: rows });
  });

  // ── RSVPs & Plate Count ──────────────────────────────────────────────────────
  router.get('/tenants/:tenantId/rsvp-summary', (req, res) => {
    const summary = db.prepare(`
      SELECT 
        COUNT(*) AS total_responses,
        SUM(CASE WHEN attending_status='ATTENDING' THEN 1 ELSE 0 END) AS attending_count,
        SUM(CASE WHEN attending_status='ATTENDING' THEN party_size ELSE 0 END) AS total_plates,
        SUM(CASE WHEN attending_status='NOT_ATTENDING' THEN 1 ELSE 0 END) AS not_attending_count
      FROM rsvps WHERE tenant_id=?
    `).get(req.params.tenantId);
    res.json({ summary });
  });

  // ── Passes ──────────────────────────────────────────────────────────────────
  router.get('/tenants/:tenantId/passes', (req, res) => {
    const rows = db.prepare(`
      SELECT ep.*, g.full_name AS guest_name, g.phone_raw
      FROM entrance_passes ep
      JOIN guests g ON g.id = ep.guest_id
      WHERE ep.tenant_id=?
      ORDER BY ep.created_at DESC
    `).all(req.params.tenantId);
    res.json({ passes: rows });
  });

  router.patch('/tenants/:tenantId/passes/:passId/void', (req, res) => {
    const result = db.prepare(`UPDATE entrance_passes SET status='VOID' WHERE id=? AND tenant_id=?`).run(req.params.passId, req.params.tenantId);
    if (result.changes === 0) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    res.json({ ok: true });
  });

  // ── Stats ────────────────────────────────────────────────────────────────────
  router.get('/stats', (_req, res) => {
    const tenantCount = (db.prepare(`SELECT COUNT(*) AS n FROM tenants`).get() as any).n;
    const guestCount = (db.prepare(`SELECT COUNT(*) AS n FROM guests`).get() as any).n;
    const rsvpCount = (db.prepare(`SELECT COUNT(*) AS n FROM rsvps`).get() as any).n;
    const plateCount = (db.prepare(`SELECT COALESCE(SUM(party_size),0) AS n FROM rsvps WHERE attending_status='ATTENDING'`).get() as any).n;
    res.json({ tenantCount, guestCount, rsvpCount, totalPlates: plateCount });
  });

  // ── Edit or Delete Wedding Site ──────────────────────────────────────────────
  const adminUpdateTenantSchema = z.object({
    title: z.string().min(1).max(200).optional(),
    groomName: z.string().min(1).max(100).optional(),
    brideName: z.string().min(1).max(100).optional(),
    weddingDate: z.string().optional(),
    city: z.string().optional(),
    themePreset: z.string().min(1).max(120).optional(),
    customDomain: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/)
      .nullable()
      .optional(),
  });

  router.patch('/tenants/:tenantId', (req, res) => {
    const parsed = adminUpdateTenantSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const d = parsed.data;
    const fields: string[] = [];
    const vals: any[] = [];
    if (d.title !== undefined) { fields.push('title=?'); vals.push(d.title); }
    if (d.groomName !== undefined) { fields.push('groom_name=?'); vals.push(d.groomName); }
    if (d.brideName !== undefined) { fields.push('bride_name=?'); vals.push(d.brideName); }
    if (d.weddingDate !== undefined) { fields.push('wedding_date=?'); vals.push(d.weddingDate); }
    if (d.city !== undefined) { fields.push('city=?'); vals.push(d.city); }
    if (d.themePreset !== undefined) { fields.push('theme_preset=?'); vals.push(d.themePreset); }
    if (d.customDomain !== undefined) {
      if (d.customDomain) {
        const dup = db.prepare(`SELECT id FROM tenants WHERE LOWER(custom_domain)=LOWER(?) AND id!=?`).get(d.customDomain, req.params.tenantId);
        if (dup) { res.status(409).json({ error: 'DOMAIN_TAKEN', message: 'Custom domain is already assigned.' }); return; }
      }
      fields.push('custom_domain=?');
      vals.push(d.customDomain || null);
    }
    if (fields.length === 0) { res.json({ ok: true }); return; }
    fields.push('updated_at=?');
    vals.push(new Date().toISOString(), req.params.tenantId);
    const result = db.prepare(`UPDATE tenants SET ${fields.join(',')} WHERE id=?`).run(...vals);
    if (result.changes === 0) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    res.json({ ok: true });
  });

  router.delete('/tenants/:tenantId', (req, res) => {
    const result = db.prepare(`DELETE FROM tenants WHERE id=?`).run(req.params.tenantId);
    if (result.changes === 0) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    res.json({ ok: true });
  });

  // ── Template Management (Activate / Deactivate / Delete / Category) ─────────
  router.get('/templates', (_req, res) => {
    const rows = db.prepare(`SELECT slug, status, category_override, updated_at FROM template_overrides`).all() as Array<{
      slug: string;
      status: string;
      category_override: string | null;
      updated_at: string;
    }>;
    const statuses: Record<string, string> = {};
    const categories: Record<string, string> = {};
    for (const r of rows) {
      if (r.status !== 'ACTIVE') statuses[r.slug] = r.status;
      if (r.category_override) categories[r.slug] = r.category_override;
    }
    res.json({ overrides: rows, statuses, categories });
  });

  const templatePatchSchema = z.object({
    status: z.enum(['ACTIVE', 'DEACTIVATED', 'DELETED']).optional(),
    category: z.string().min(1).max(60).nullable().optional(),
  });

  router.patch('/templates/:slug', (req, res) => {
    const parsed = templatePatchSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const existing = db.prepare(`SELECT status, category_override FROM template_overrides WHERE slug=?`).get(req.params.slug) as
      | { status: string; category_override: string | null }
      | undefined;

    if (existing?.status === 'DELETED') {
      res.status(410).json({ error: 'TEMPLATE_DELETED', message: 'This template has been permanently deleted.' });
      return;
    }

    const nextStatus = parsed.data.status ?? existing?.status ?? 'ACTIVE';
    const nextCategory =
      parsed.data.category !== undefined ? parsed.data.category : existing?.category_override ?? null;
    const now = new Date().toISOString();

    if (nextStatus === 'ACTIVE' && !nextCategory) {
      db.prepare(`DELETE FROM template_overrides WHERE slug=?`).run(req.params.slug);
    } else {
      db.prepare(`
        INSERT INTO template_overrides (slug, status, category_override, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(slug) DO UPDATE SET
          status=excluded.status,
          category_override=excluded.category_override,
          updated_at=excluded.updated_at
      `).run(req.params.slug, nextStatus, nextCategory, now);
    }
    res.json({ ok: true, slug: req.params.slug, status: nextStatus, category: nextCategory });
  });

  router.delete('/templates/:slug', (req, res) => {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO template_overrides (slug, status, updated_at)
      VALUES (?, 'DELETED', ?)
      ON CONFLICT(slug) DO UPDATE SET status='DELETED', updated_at=excluded.updated_at
    `).run(req.params.slug, now);
    res.json({ ok: true, slug: req.params.slug, status: 'DELETED' });
  });

  return router;
}
