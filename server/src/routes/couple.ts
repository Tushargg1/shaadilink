import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { isValidTenantSlug, normalizeName, tryNormalizePhone } from '../../../shared/normalize.js';
import { hashPassword, verifyPassword } from '../middleware/auth.js';
import { parseFeatureToggles, parseGatingConfig } from '../services/featureResolver.js';
import { createSafeMemoryImageUpload, isSafeHttpOrUploadUrl } from '../utils/upload.js';
import {
  deleteTenantMedia,
  getTenantStorageConfig,
  isTenantScopedUploadUrl,
  resolveMediaUrl,
  uploadTenantMedia,
  upsertTenantStorageConfig,
} from '../utils/tenantStorage.js';

function requireCouple(req: any, res: any, next: any) {
  if (!req.auth?.coupleUser || !['GROOM', 'BRIDE', 'SCANNER'].includes(req.auth.coupleUser.role)) {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Couple login required' });
    return;
  }
  if (!req.tenantCtx) {
    res.status(400).json({ error: 'TENANT_REQUIRED' });
    return;
  }
  next();
}

function requireGroomOrBride(req: any, res: any, next: any) {
  if (!req.auth?.coupleUser || !['GROOM', 'BRIDE'].includes(req.auth.coupleUser.role)) {
    res.status(403).json({ error: 'FORBIDDEN', message: 'Groom or bride login required' });
    return;
  }
  next();
}

const safeWebUrl = z
  .string()
  .refine((v) => isSafeHttpOrUploadUrl(v, false), 'URL must start with http:// or https://');

const safeMediaUrl = z
  .string()
  .refine((v) => isSafeHttpOrUploadUrl(v, true), 'Image URL must be an https://, http://, or /uploads/ path');

const updateWeddingDetailsSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  groomName: z.string().min(1).max(100).optional(),
  brideName: z.string().min(1).max(100).optional(),
  weddingDate: z.string().optional(),
  weddingTime: z.string().optional(),
  city: z.string().optional(),
  venueName: z.string().optional(),
  venueAddress: z.string().optional(),
  mapUrl: safeWebUrl.optional(),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  heroImageUrl: safeMediaUrl.optional(),
  groomImageUrl: safeMediaUrl.optional(),
  brideImageUrl: safeMediaUrl.optional(),
  hashtag: z.string().optional(),
  blessingText: z.string().optional(),
  heroSubtitle: z.string().optional(),
  storyText: z.string().optional(),
  groomBio: z.string().optional(),
  brideBio: z.string().optional(),
  themePreset: z.string().min(1).max(120).optional(),
  musicEnabled: z.boolean().optional(),
  musicUrl: safeWebUrl.nullable().optional(),
  customDomain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/, 'Enter a valid domain like wedding.example.com')
    .nullable()
    .optional(),
  goLiveAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

const upsertEventSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(200),
  category: z.enum(['MAIN_WEDDING', 'HALDI', 'MEHENDI', 'SANGEET', 'RECEPTION', 'OTHER']),
  isExtraFestival: z.boolean().default(false),
  isVisible: z.boolean().default(true),
  eventDate: z.string().optional().default(''),
  startTime: z.string().optional().default(''),
  endTime: z.string().optional().default(''),
  venueName: z.string().optional().default(''),
  venueAddress: z.string().optional().default(''),
  mapUrl: safeWebUrl.optional().default(''),
  latitude: z.number().nullable().optional(),
  longitude: z.number().nullable().optional(),
  dressCode: z.string().optional().default(''),
  description: z.string().optional().default(''),
  sortOrder: z.number().int().default(0),
});

const toggleEventSchema = z.object({ isVisible: z.boolean() });

const upsertFamilyMemberSchema = z.object({
  id: z.string().optional(),
  side: z.enum(['GROOM', 'BRIDE']),
  name: z.string().min(1).max(100),
  designation: z.string().optional().default(''),
  relationNote: z.string().optional().default(''),
  photoMediaId: z.string().nullable().optional(),
  sortOrder: z.number().int().default(0),
});

const bulkGuestsSchema = z.object({
  guests: z.array(z.object({
    fullName: z.string().min(1),
    phone: z.string().min(6),
    side: z.enum(['GROOM', 'BRIDE', 'BOTH']).default('BOTH'),
    maxPartySize: z.number().int().min(1).max(20).default(4),
  })),
});

const addGuestSchema = z.object({
  fullName: z.string().min(1),
  phone: z.string().min(6),
  side: z.enum(['GROOM', 'BRIDE', 'BOTH']).default('BOTH'),
  maxPartySize: z.number().int().min(1).max(20).default(4),
});

const featureToggleSchema = z.object({
  toggles: z.record(z.string(), z.boolean()),
});

const gatingConfigSchema = z.object({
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

const liveUpdateSchema = z.object({
  category: z.enum(['BARAAT', 'FOOD_DINNER', 'EVENT', 'GENERAL']),
  title: z.string().min(1).max(200),
  message: z.string().min(1).max(1000),
  isPinned: z.boolean().default(false),
  eventId: z.string().nullable().optional(),
});

const resolveAccessRequestSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  side: z.enum(['GROOM', 'BRIDE', 'BOTH']).default('BOTH'),
  maxPartySize: z.number().int().min(1).max(20).default(4),
});

export function createCoupleRouter(db: DatabaseSync, sseClients: Map<string, Set<Response>>): Router {
  const router = Router();
  const upload = createSafeMemoryImageUpload();

  router.use(requireCouple);

  // ── Dashboard summary ────────────────────────────────────────────────────────
  router.get('/dashboard', (req, res) => {
    const tid = req.tenantCtx!.tenant.id;
    const eventCount = (db.prepare(`SELECT COUNT(*) AS n FROM events WHERE tenant_id=?`).get(tid) as any).n;
    const guestCount = (db.prepare(`SELECT COUNT(*) AS n FROM guests WHERE tenant_id=? AND status='APPROVED'`).get(tid) as any).n;
    const pendingRequests = (db.prepare(`SELECT COUNT(*) AS n FROM access_requests WHERE tenant_id=? AND status='PENDING'`).get(tid) as any).n;
    const rsvpSummary = db.prepare(`SELECT COALESCE(SUM(party_size),0) AS total_plates, COUNT(*) AS rsvp_count FROM rsvps WHERE tenant_id=? AND attending_status='ATTENDING'`).get(tid);
    const liveUpdateCount = (db.prepare(`SELECT COUNT(*) AS n FROM live_updates WHERE tenant_id=?`).get(tid) as any).n;
    const checkedInPasses = (db.prepare(`SELECT COUNT(*) AS n FROM entrance_passes WHERE tenant_id=? AND status='CHECKED_IN'`).get(tid) as any).n;
    res.json({ eventCount, guestCount, pendingRequests, rsvpSummary, liveUpdateCount, checkedInPasses });
  });

  // ── Wedding Details ──────────────────────────────────────────────────────────
  router.get('/details', (req, res) => {
    const tenant = db.prepare(`SELECT * FROM tenants WHERE id=?`).get(req.tenantCtx!.tenant.id);
    res.json({ tenant });
  });

  router.patch('/details', requireGroomOrBride, (req, res) => {
    const parsed = updateWeddingDetailsSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const d = parsed.data;
    const tid = req.tenantCtx!.tenant.id;
    const fields: string[] = [];
    const vals: any[] = [];
    if (d.title !== undefined) { fields.push('title=?'); vals.push(d.title); }
    if (d.groomName !== undefined) { fields.push('groom_name=?'); vals.push(d.groomName); }
    if (d.brideName !== undefined) { fields.push('bride_name=?'); vals.push(d.brideName); }
    if (d.weddingDate !== undefined) { fields.push('wedding_date=?'); vals.push(d.weddingDate); }
    if (d.weddingTime !== undefined) { fields.push('wedding_time=?'); vals.push(d.weddingTime); }
    if (d.city !== undefined) { fields.push('city=?'); vals.push(d.city); }
    if (d.venueName !== undefined) { fields.push('venue_name=?'); vals.push(d.venueName); }
    if (d.venueAddress !== undefined) { fields.push('venue_address=?'); vals.push(d.venueAddress); }
    if (d.mapUrl !== undefined) { fields.push('map_url=?'); vals.push(d.mapUrl); }
    if (d.latitude !== undefined) { fields.push('latitude=?'); vals.push(d.latitude); }
    if (d.longitude !== undefined) { fields.push('longitude=?'); vals.push(d.longitude); }
    if (
      !isTenantScopedUploadUrl(d.heroImageUrl, tid) ||
      !isTenantScopedUploadUrl(d.groomImageUrl, tid) ||
      !isTenantScopedUploadUrl(d.brideImageUrl, tid)
    ) {
      res.status(403).json({
        error: 'CROSS_TENANT_MEDIA_FORBIDDEN',
        message: 'Image URLs cannot reference another wedding site.',
      });
      return;
    }
    if (d.heroImageUrl !== undefined) { fields.push('hero_image_url=?'); vals.push(d.heroImageUrl); }
    if (d.groomImageUrl !== undefined) { fields.push('groom_image_url=?'); vals.push(d.groomImageUrl); }
    if (d.brideImageUrl !== undefined) { fields.push('bride_image_url=?'); vals.push(d.brideImageUrl); }
    if (d.hashtag !== undefined) { fields.push('hashtag=?'); vals.push(d.hashtag); }
    if (d.blessingText !== undefined) { fields.push('blessing_text=?'); vals.push(d.blessingText); }
    if (d.heroSubtitle !== undefined) { fields.push('hero_subtitle=?'); vals.push(d.heroSubtitle); }
    if (d.storyText !== undefined) { fields.push('story_text=?'); vals.push(d.storyText); }
    if (d.groomBio !== undefined) { fields.push('groom_bio=?'); vals.push(d.groomBio); }
    if (d.brideBio !== undefined) { fields.push('bride_bio=?'); vals.push(d.brideBio); }
    if (d.themePreset !== undefined) { fields.push('theme_preset=?'); vals.push(d.themePreset); }
    if (d.musicEnabled !== undefined) { fields.push('music_enabled=?'); vals.push(d.musicEnabled ? 1 : 0); }
    if (d.musicUrl !== undefined) { fields.push('music_url=?'); vals.push(d.musicUrl); }
    if (d.customDomain !== undefined) {
      if (d.customDomain) {
        const lowerDom = d.customDomain.toLowerCase();
        if (
          lowerDom === 'localhost' ||
          lowerDom === '127.0.0.1' ||
          lowerDom === 'wedding.com' ||
          lowerDom.endsWith('.wedding.com') ||
          lowerDom.endsWith('.vercel.app')
        ) {
          res.status(400).json({ error: 'RESERVED_DOMAIN', message: 'Platform domains cannot be used as a custom domain.' });
          return;
        }
        const dup = db.prepare(`SELECT id FROM tenants WHERE LOWER(custom_domain)=LOWER(?) AND id!=?`).get(d.customDomain, tid);
        if (dup) {
          res.status(409).json({ error: 'DOMAIN_TAKEN', message: 'This custom domain is already linked to another wedding site.' });
          return;
        }
      }
      fields.push('custom_domain=?');
      vals.push(d.customDomain || null);
    }
    if (d.goLiveAt !== undefined) {
      fields.push('go_live_at=?');
      vals.push(d.goLiveAt || null);
    }
    if (fields.length === 0) { res.json({ ok: true }); return; }
    fields.push('updated_at=?'); vals.push(new Date().toISOString()); vals.push(tid);
    db.prepare(`UPDATE tenants SET ${fields.join(',')} WHERE id=?`).run(...vals);
    res.json({ ok: true });
  });

  // ── Purchase Plan (Normal 1-Month Site or All-Features Never-Ending Link) ───
  const purchasePlanSchema = z.object({
    themePreset: z.string().min(1).max(120),
    planPriceInr: z.number().int().min(999).max(3999),
    planId: z.enum(['plan_normal', 'plan_all_features']).optional(),
  });

  router.post('/purchase-plan', requireGroomOrBride, (req, res) => {
    const parsed = purchasePlanSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tid = req.tenantCtx!.tenant.id;
    const now = new Date().toISOString();
    const chosenPlanId = parsed.data.planId || req.tenantCtx!.plan.id;
    const plan = db.prepare(`SELECT id, slug, features_json FROM subscription_plans WHERE id=?`).get(chosenPlanId) as any;
    const nextExpires =
      plan?.slug === 'normal'
        ? (() => {
            const dt = new Date();
            dt.setUTCDate(dt.getUTCDate() + 30);
            return dt.toISOString().slice(0, 10);
          })()
        : null;
    db.prepare(`
      UPDATE tenants
      SET theme_preset=?, plan_id=?, plan_purchased=1, plan_price_inr=?, plan_purchased_at=?,
          couple_feature_toggles_json=COALESCE(?, couple_feature_toggles_json), expires_at=?, updated_at=?
      WHERE id=?
    `).run(
      parsed.data.themePreset,
      plan?.id || chosenPlanId,
      parsed.data.planPriceInr,
      now,
      plan?.features_json || null,
      nextExpires,
      now,
      tid,
    );
    res.json({
      ok: true,
      planPurchased: true,
      planPriceInr: parsed.data.planPriceInr,
      status: req.tenantCtx!.tenant.status,
    });
  });

  // ── Request Custom Link / Slug (requires Admin approval) ─────────────────────
  const requestSlugSchema = z.object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/, 'Link slug must be 3-50 lowercase letters, numbers, or hyphens'),
  });

  router.post('/request-slug', requireGroomOrBride, (req, res) => {
    const parsed = requestSlugSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid link slug',
      });
      return;
    }
    const tid = req.tenantCtx!.tenant.id;
    const newSlug = parsed.data.slug;
    if (!isValidTenantSlug(newSlug)) {
      res.status(400).json({ error: 'INVALID_SLUG', message: 'This custom link slug is reserved or invalid.' });
      return;
    }
    const conflict = db
      .prepare(`SELECT id FROM tenants WHERE (LOWER(slug)=LOWER(?) OR LOWER(requested_slug)=LOWER(?)) AND id != ?`)
      .get(newSlug, newSlug, tid);
    if (conflict) {
      res.status(409).json({ error: 'SLUG_TAKEN', message: 'This custom link is already taken or requested.' });
      return;
    }
    db.prepare(`UPDATE tenants SET requested_slug=?, updated_at=? WHERE id=?`).run(
      newSlug,
      new Date().toISOString(),
      tid,
    );
    res.json({ ok: true, requestedSlug: newSlug });
  });

  // ── Pause / Resume Wedding Site ─────────────────────────────────────────────
  const pauseSchema = z.object({ paused: z.boolean() });

  router.patch('/pause', requireGroomOrBride, (req, res) => {
    const parsed = pauseSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tid = req.tenantCtx!.tenant.id;
    db.prepare(`UPDATE tenants SET couple_paused=?, updated_at=? WHERE id=?`).run(
      parsed.data.paused ? 1 : 0,
      new Date().toISOString(),
      tid,
    );
    res.json({ ok: true, paused: parsed.data.paused });
  });

  // ── Couple Account, Partner & Scanner Team Management ───────────────────────
  router.get('/team', requireGroomOrBride, (req, res) => {
    const rows = db.prepare(`
      SELECT id, email, name, role, is_active, created_at
      FROM users
      WHERE tenant_id=? AND role IN ('GROOM', 'BRIDE', 'SCANNER')
      ORDER BY CASE role WHEN 'GROOM' THEN 0 WHEN 'BRIDE' THEN 1 ELSE 2 END, created_at ASC
    `).all(req.tenantCtx!.tenant.id);
    res.json({ team: rows });
  });

  const partnerSchema = z.object({
    name: z.string().trim().min(1).max(100),
    email: z.string().trim().email(),
    password: z.string().min(6).max(100),
    role: z.enum(['GROOM', 'BRIDE']),
  });

  router.post('/team/partner', requireGroomOrBride, (req, res) => {
    const parsed = partnerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid partner details' });
      return;
    }
    const d = parsed.data;
    const tid = req.tenantCtx!.tenant.id;
    const existing = db.prepare(`SELECT id FROM users WHERE LOWER(email)=LOWER(?)`).get(d.email);
    if (existing) {
      res.status(409).json({ error: 'EMAIL_TAKEN', message: 'An account with this email already exists.' });
      return;
    }
    const id = `user_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (id, tenant_id, email, name, role, password_hash, is_active, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, tid, d.email, d.name, d.role, hashPassword(d.password), now);
    const created = db.prepare(`SELECT id, email, name, role, is_active, created_at FROM users WHERE id=?`).get(id);
    res.status(201).json({ member: created });
  });

  const scannerResetSchema = z.object({
    email: z.string().trim().email().optional(),
    password: z.string().min(6).max(100),
  });

  router.post('/team/scanner-reset', requireGroomOrBride, (req, res) => {
    const parsed = scannerResetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Password must be at least 6 characters.' });
      return;
    }
    const tenant = req.tenantCtx!.tenant;
    const tid = tenant.id;
    const existingScanner = db.prepare(`
      SELECT id, email FROM users WHERE tenant_id=? AND role='SCANNER' LIMIT 1
    `).get(tid) as { id: string; email: string } | undefined;

    if (existingScanner) {
      db.prepare(`UPDATE users SET password_hash=?, is_active=1 WHERE id=?`).run(
        hashPassword(parsed.data.password),
        existingScanner.id,
      );
      res.json({ ok: true, email: existingScanner.email, created: false });
      return;
    }

    const email = parsed.data.email || `scanner@${tenant.slug}.in`;
    const dup = db.prepare(`SELECT id FROM users WHERE LOWER(email)=LOWER(?)`).get(email);
    if (dup) {
      res.status(409).json({ error: 'EMAIL_TAKEN', message: 'Scanner email is already in use.' });
      return;
    }
    const id = `user_${crypto.randomUUID().replace(/-/g, '')}`;
    db.prepare(`
      INSERT INTO users (id, tenant_id, email, name, role, password_hash, is_active, created_at)
      VALUES (?, ?, ?, 'Scanner', 'SCANNER', ?, 1, ?)
    `).run(id, tid, email, hashPassword(parsed.data.password), new Date().toISOString());
    res.status(201).json({ ok: true, email, created: true });
  });

  const changePasswordSchema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6).max(100),
  });

  router.patch('/account/password', requireGroomOrBride, (req, res) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'New password must be at least 6 characters.' });
      return;
    }
    const userId = req.auth!.coupleUser!.id;
    const row = db.prepare(`SELECT password_hash FROM users WHERE id=?`).get(userId) as { password_hash: string } | undefined;
    if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      res.status(401).json({ error: 'INVALID_CURRENT_PASSWORD', message: 'Current password is incorrect.' });
      return;
    }
    db.prepare(`UPDATE users SET password_hash=? WHERE id=?`).run(hashPassword(parsed.data.newPassword), userId);
    res.json({ ok: true });
  });

  // ── Events ───────────────────────────────────────────────────────────────────
  router.get('/events', (req, res) => {
    const rows = db.prepare(`SELECT * FROM events WHERE tenant_id=? ORDER BY sort_order, event_date, start_time`).all(req.tenantCtx!.tenant.id);
    res.json({ events: rows });
  });

  router.post('/events', requireGroomOrBride, (req, res) => {
    const parsed = upsertEventSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const d = parsed.data;
    const tid = req.tenantCtx!.tenant.id;
    const id = d.id || `evt_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT OR REPLACE INTO events (
        id, tenant_id, title, category, is_extra_festival, is_visible,
        event_date, start_time, end_time, venue_name, venue_address,
        map_url, latitude, longitude, dress_code, description, sort_order, created_at
      ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(id, tid, d.title, d.category, d.isExtraFestival ? 1 : 0, d.isVisible ? 1 : 0,
      d.eventDate, d.startTime, d.endTime, d.venueName, d.venueAddress,
      d.mapUrl, d.latitude ?? null, d.longitude ?? null, d.dressCode, d.description, d.sortOrder, now);
    res.status(201).json({ id, event: db.prepare(`SELECT * FROM events WHERE id=?`).get(id) });
  });

  router.patch('/events/:eventId/visibility', requireGroomOrBride, (req, res) => {
    const parsed = toggleEventSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const result = db.prepare(`UPDATE events SET is_visible=? WHERE id=? AND tenant_id=?`).run(parsed.data.isVisible ? 1 : 0, req.params.eventId, req.tenantCtx!.tenant.id);
    if (result.changes === 0) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    res.json({ ok: true });
  });

  router.delete('/events/:eventId', requireGroomOrBride, (req, res) => {
    db.prepare(`DELETE FROM events WHERE id=? AND tenant_id=?`).run(req.params.eventId, req.tenantCtx!.tenant.id);
    res.json({ ok: true });
  });

  // ── Family Members ───────────────────────────────────────────────────────────
  router.get('/family', (req, res) => {
    const rows = db.prepare(`
      SELECT fm.*, m.storage_key AS photo_storage_key, m.storage_url AS photo_storage_url
      FROM family_members fm
      LEFT JOIN media_assets m ON m.id = fm.photo_media_id AND m.tenant_id = fm.tenant_id
      WHERE fm.tenant_id=? ORDER BY fm.side, fm.sort_order
    `).all(req.tenantCtx!.tenant.id);
    res.json({
      familyMembers: rows.map((r: any) => ({
        ...r,
        photoUrl: r.photo_storage_key
          ? resolveMediaUrl({ storage_key: r.photo_storage_key, storage_url: r.photo_storage_url })
          : null,
      })),
    });
  });

  router.post('/family', requireGroomOrBride, (req, res) => {
    const parsed = upsertFamilyMemberSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const d = parsed.data;
    const tid = req.tenantCtx!.tenant.id;
    if (d.photoMediaId) {
      const ownMedia = db.prepare(`SELECT id FROM media_assets WHERE id=? AND tenant_id=?`).get(d.photoMediaId, tid);
      if (!ownMedia) {
        res.status(403).json({ error: 'CROSS_TENANT_MEDIA_FORBIDDEN', message: 'Photo does not belong to this wedding site.' });
        return;
      }
    }
    const now = new Date().toISOString();
    if (d.id) {
      const existingFam = db.prepare(`SELECT id, tenant_id FROM family_members WHERE id=?`).get(d.id) as { id: string; tenant_id: string } | undefined;
      if (existingFam && existingFam.tenant_id !== tid) {
        res.status(403).json({ error: 'FORBIDDEN', message: 'Cannot modify another wedding site record.' });
        return;
      }
      if (existingFam) {
        db.prepare(`
          UPDATE family_members
          SET side=?, name=?, designation=?, relation_note=?, photo_media_id=?, sort_order=?
          WHERE id=? AND tenant_id=?
        `).run(d.side, d.name, d.designation, d.relationNote, d.photoMediaId ?? null, d.sortOrder, d.id, tid);
        res.status(200).json({ id: d.id, familyMember: db.prepare(`SELECT * FROM family_members WHERE id=? AND tenant_id=?`).get(d.id, tid) });
        return;
      }
    }
    const id = d.id || `fam_${crypto.randomUUID().replace(/-/g, '')}`;
    db.prepare(`
      INSERT INTO family_members (id, tenant_id, side, name, designation, relation_note, photo_media_id, sort_order, created_at)
      VALUES (?,?,?,?,?,?,?,?,?)
    `).run(id, tid, d.side, d.name, d.designation, d.relationNote, d.photoMediaId ?? null, d.sortOrder, now);
    res.status(201).json({ id, familyMember: db.prepare(`SELECT * FROM family_members WHERE id=? AND tenant_id=?`).get(id, tid) });
  });

  router.delete('/family/:memberId', requireGroomOrBride, (req, res) => {
    db.prepare(`DELETE FROM family_members WHERE id=? AND tenant_id=?`).run(req.params.memberId, req.tenantCtx!.tenant.id);
    res.json({ ok: true });
  });

  // ── Guests ───────────────────────────────────────────────────────────────────
  router.get('/guests', requireGroomOrBride, (req, res) => {
    const rows = db.prepare(`SELECT * FROM guests WHERE tenant_id=? ORDER BY created_at DESC`).all(req.tenantCtx!.tenant.id);
    res.json({ guests: rows });
  });

  router.post('/guests', requireGroomOrBride, (req, res) => {
    const parsed = addGuestSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const d = parsed.data;
    const nPhone = tryNormalizePhone(d.phone);
    if (!nPhone) {
      res.status(400).json({ error: 'INVALID_PHONE', message: 'Phone number must have 10 valid digits.' });
      return;
    }
    const tid = req.tenantCtx!.tenant.id;
    const id = `guest_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();
    try {
      db.prepare(`
        INSERT INTO guests (id,tenant_id,full_name,normalized_name,phone_raw,normalized_phone,side,max_party_size,status,source,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)
      `).run(id, tid, d.fullName, normalizeName(d.fullName), d.phone, nPhone, d.side, d.maxPartySize, 'APPROVED', 'COUPLE_LIST', now);
      res.status(201).json({ id, guest: db.prepare(`SELECT * FROM guests WHERE id=?`).get(id) });
    } catch (e: any) {
      if (e?.message?.includes('UNIQUE')) { res.status(409).json({ error: 'GUEST_ALREADY_EXISTS' }); return; }
      throw e;
    }
  });

  router.post('/guests/bulk', requireGroomOrBride, (req, res) => {
    const parsed = bulkGuestsSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const tid = req.tenantCtx!.tenant.id;
    const now = new Date().toISOString();
    let inserted = 0, skipped = 0, invalid = 0;
    const stmt = db.prepare(`
      INSERT OR IGNORE INTO guests (id,tenant_id,full_name,normalized_name,phone_raw,normalized_phone,side,max_party_size,status,source,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `);
    for (const g of parsed.data.guests) {
      const nPhone = tryNormalizePhone(g.phone);
      const nName = normalizeName(g.fullName);
      if (!nPhone || !nName) {
        invalid++;
        continue;
      }
      const result = stmt.run(`guest_${crypto.randomUUID().replace(/-/g, '')}`, tid, g.fullName.trim(), nName, g.phone.trim(), nPhone, g.side, g.maxPartySize, 'APPROVED', 'COUPLE_LIST', now);
      if (result.changes > 0) inserted++; else skipped++;
    }
    res.json({ inserted, skipped, invalid });
  });

  const guestStatusSchema = z.object({
    status: z.enum(['APPROVED', 'REVOKED']),
  });

  router.patch('/guests/:guestId/status', requireGroomOrBride, (req, res) => {
    const parsed = guestStatusSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tid = req.tenantCtx!.tenant.id;
    const guestId = req.params.guestId;
    const nextStatus = parsed.data.status;
    const now = new Date().toISOString();

    const result = db.prepare(`
      UPDATE guests SET status=?, revoked_at=? WHERE id=? AND tenant_id=?
    `).run(nextStatus, nextStatus === 'REVOKED' ? now : null, guestId, tid);
    if (result.changes === 0) {
      res.status(404).json({ error: 'NOT_FOUND' });
      return;
    }

    if (nextStatus === 'REVOKED') {
      db.prepare(`DELETE FROM sessions WHERE guest_id=? AND tenant_id=?`).run(guestId, tid);
      db.prepare(`UPDATE entrance_passes SET status='VOID' WHERE guest_id=? AND tenant_id=? AND status='VALID'`).run(guestId, tid);
    }

    res.json({ ok: true, status: nextStatus });
  });

  const bulkGuestStatusSchema = z.object({
    guestIds: z.array(z.string().min(1)).min(1).max(500),
    status: z.enum(['APPROVED', 'REVOKED']),
  });

  router.patch('/guests/bulk-status', requireGroomOrBride, (req, res) => {
    const parsed = bulkGuestStatusSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tid = req.tenantCtx!.tenant.id;
    const nextStatus = parsed.data.status;
    const now = new Date().toISOString();
    const updateStmt = db.prepare(`UPDATE guests SET status=?, revoked_at=? WHERE id=? AND tenant_id=?`);
    const delSessionsStmt = db.prepare(`DELETE FROM sessions WHERE guest_id=? AND tenant_id=?`);
    const voidPassesStmt = db.prepare(`UPDATE entrance_passes SET status='VOID' WHERE guest_id=? AND tenant_id=? AND status='VALID'`);
    let updated = 0;
    for (const gid of parsed.data.guestIds) {
      const r = updateStmt.run(nextStatus, nextStatus === 'REVOKED' ? now : null, gid, tid);
      if (r.changes > 0) {
        updated++;
        if (nextStatus === 'REVOKED') {
          delSessionsStmt.run(gid, tid);
          voidPassesStmt.run(gid, tid);
        }
      }
    }
    res.json({ ok: true, updated, status: nextStatus });
  });

  router.delete('/guests/:guestId', requireGroomOrBride, (req, res) => {
    db.prepare(`DELETE FROM guests WHERE id=? AND tenant_id=?`).run(req.params.guestId, req.tenantCtx!.tenant.id);
    res.json({ ok: true });
  });

  // ── Access Requests ──────────────────────────────────────────────────────────
  router.get('/access-requests', requireGroomOrBride, (req, res) => {
    const rows = db.prepare(`SELECT * FROM access_requests WHERE tenant_id=? ORDER BY created_at DESC`).all(req.tenantCtx!.tenant.id);
    res.json({ accessRequests: rows });
  });

  router.post('/access-requests/:requestId/resolve', requireGroomOrBride, (req, res) => {
    const parsed = resolveAccessRequestSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const { action, side, maxPartySize } = parsed.data;
    const tid = req.tenantCtx!.tenant.id;
    const request = db.prepare(`SELECT * FROM access_requests WHERE id=? AND tenant_id=? AND status='PENDING'`).get(req.params.requestId, tid) as any;
    if (!request) { res.status(404).json({ error: 'NOT_FOUND_OR_ALREADY_RESOLVED' }); return; }
    const now = new Date().toISOString();
    const userId = req.auth!.coupleUser!.id;
    db.prepare(`UPDATE access_requests SET status=?, reviewed_by_user_id=?, reviewed_at=? WHERE id=?`).run(action === 'APPROVE' ? 'APPROVED' : 'REJECTED', userId, now, request.id);
    if (action === 'APPROVE') {
      const guestId = `guest_${crypto.randomUUID().replace(/-/g, '')}`;
      try {
        db.prepare(`
          INSERT OR IGNORE INTO guests (id,tenant_id,full_name,normalized_name,phone_raw,normalized_phone,side,max_party_size,status,source,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)
        `).run(guestId, tid, request.full_name, request.normalized_name, request.phone_raw, request.normalized_phone, side, maxPartySize, 'APPROVED', 'ACCESS_REQUEST', now);
      } catch { /* already exists */ }
    }
    res.json({ ok: true });
  });

  // ── Feature Toggles ──────────────────────────────────────────────────────────
  router.get('/features', (req, res) => {
    res.json({ features: req.tenantCtx!.features });
  });

  router.patch('/features', requireGroomOrBride, (req, res) => {
    const parsed = featureToggleSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tid = req.tenantCtx!.tenant.id;
    const tenant = db.prepare(`SELECT couple_feature_toggles_json FROM tenants WHERE id=?`).get(tid) as any;
    const existing = parseFeatureToggles(tenant?.couple_feature_toggles_json);
    const merged = { ...existing, ...parsed.data.toggles };
    db.prepare(`UPDATE tenants SET couple_feature_toggles_json=?, updated_at=? WHERE id=?`).run(JSON.stringify(merged), new Date().toISOString(), tid);
    res.json({ ok: true, toggles: merged });
  });

  // ── Gating Config ────────────────────────────────────────────────────────────
  router.get('/gating', (req, res) => {
    res.json({ gatingConfig: req.tenantCtx!.gatingConfig });
  });

  router.patch('/gating', requireGroomOrBride, (req, res) => {
    const parsed = gatingConfigSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tid = req.tenantCtx!.tenant.id;
    const tenant = db.prepare(`SELECT gating_config_json FROM tenants WHERE id=?`).get(tid) as any;
    const existing = parseGatingConfig(tenant?.gating_config_json);
    const merged = { ...existing, ...parsed.data.gatingConfig };
    db.prepare(`UPDATE tenants SET gating_config_json=?, updated_at=? WHERE id=?`).run(JSON.stringify(merged), new Date().toISOString(), tid);
    res.json({ ok: true, gatingConfig: merged });
  });

  // ── Live Updates ─────────────────────────────────────────────────────────────
  router.get('/live-updates', (req, res) => {
    const rows = db.prepare(`SELECT * FROM live_updates WHERE tenant_id=? ORDER BY is_pinned DESC, created_at DESC LIMIT 50`).all(req.tenantCtx!.tenant.id);
    res.json({ liveUpdates: rows });
  });

  router.post('/live-updates', requireGroomOrBride, (req, res) => {
    const parsed = liveUpdateSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const d = parsed.data;
    const tid = req.tenantCtx!.tenant.id;
    const user = req.auth!.coupleUser!;
    const id = `lu_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO live_updates (id,tenant_id,event_id,category,title,message,is_pinned,published_by_user_id,published_by_role,published_by_name,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `).run(id, tid, d.eventId ?? null, d.category, d.title, d.message, d.isPinned ? 1 : 0, user.id, user.role, user.name, now);

    const update = db.prepare(`SELECT * FROM live_updates WHERE id=?`).get(id);
    const clients = sseClients.get(tid);
    if (clients) {
      const data = `event: live_update\ndata: ${JSON.stringify(update)}\n\n`;
      clients.forEach((client) => { try { client.write(data); } catch { /* ignore closed */ } });
    }

    res.status(201).json({ id, update });
  });

  router.delete('/live-updates/:updateId', requireGroomOrBride, (req, res) => {
    db.prepare(`DELETE FROM live_updates WHERE id=? AND tenant_id=?`).run(req.params.updateId, req.tenantCtx!.tenant.id);
    res.json({ ok: true });
  });

  // ── Media Upload & Dedicated Blob Storage ───────────────────────────────────
  const storageConfigSchema = z.object({
    provider: z.enum(['PLATFORM_DEFAULT', 'VERCEL_BLOB', 'CLOUDINARY', 'SUPABASE_STORAGE']),
    accountEmail: z.string().max(160).optional().default(''),
    storageLink: z.string().max(500).optional().default(''),
    bucketOrCloud: z.string().max(160).optional().default(''),
    token: z.string().max(500).optional(),
    clearToken: z.boolean().optional(),
    notes: z.string().max(500).optional().default(''),
  });

  router.get('/storage', requireGroomOrBride, (req, res) => {
    const config = getTenantStorageConfig(db, req.tenantCtx!.tenant.id);
    res.json({ storage: config });
  });

  router.put('/storage', requireGroomOrBride, (req, res) => {
    const parsed = storageConfigSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      return;
    }
    const d = parsed.data;
    if (d.storageLink && !isSafeHttpOrUploadUrl(d.storageLink, false)) {
      res.status(400).json({ error: 'INVALID_STORAGE_LINK', message: 'Storage link must start with http:// or https://' });
      return;
    }
    const config = upsertTenantStorageConfig(db, req.tenantCtx!.tenant.id, {
      provider: d.provider,
      accountEmail: d.accountEmail,
      storageLink: d.storageLink,
      bucketOrCloud: d.bucketOrCloud,
      token: d.token,
      clearToken: d.clearToken,
      notes: d.notes,
    });
    res.json({ ok: true, storage: config });
  });

  router.post('/media/upload', requireGroomOrBride, upload.single('file'), async (req: any, res) => {
    if (!req.file) { res.status(400).json({ error: 'NO_FILE' }); return; }
    const bucket = (req.body.bucket as string) || 'MAIN_GALLERY';
    const tid = req.tenantCtx!.tenant.id;
    const user = req.auth!.coupleUser!;
    const id = `media_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();
    try {
      const { storageKey, storageUrl } = await uploadTenantMedia({ db, tenantId: tid, file: req.file });
      db.prepare(`
        INSERT INTO media_assets (id,tenant_id,bucket,storage_key,storage_url,original_filename,mime_type,size_bytes,caption,event_tag,uploaded_by_role,uploaded_by_guest_id,uploaded_by_name,approval_status,sort_order,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `).run(id, tid, bucket, storageKey, storageUrl, req.file.originalname || storageKey, req.file.mimetype, req.file.size, req.body.caption || '', req.body.eventTag || '', user.role, null, user.name, 'APPROVED', 0, now);
      res.status(201).json({ id, storageKey, url: storageUrl });
    } catch (err: any) {
      res.status(502).json({ error: 'STORAGE_UPLOAD_FAILED', message: err?.message || 'Failed to upload photo to storage' });
    }
  });

  router.get('/media', (req, res) => {
    const bucket = req.query.bucket as string | undefined;
    const rows = bucket
      ? db.prepare(`SELECT * FROM media_assets WHERE tenant_id=? AND bucket=? ORDER BY CASE approval_status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, sort_order, created_at DESC`).all(req.tenantCtx!.tenant.id, bucket)
      : db.prepare(`SELECT * FROM media_assets WHERE tenant_id=? ORDER BY CASE approval_status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, bucket, sort_order, created_at DESC`).all(req.tenantCtx!.tenant.id);
    res.json({ media: rows.map((m: any) => ({ ...m, url: resolveMediaUrl(m) })) });
  });

  const mediaApprovalSchema = z.object({
    action: z.enum(['APPROVE', 'REJECT']),
  });

  router.patch('/media/:mediaId/approval', requireGroomOrBride, (req, res) => {
    const parsed = mediaApprovalSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tid = req.tenantCtx!.tenant.id;
    const userId = req.auth!.coupleUser!.id;
    const nextStatus = parsed.data.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const result = db.prepare(`
      UPDATE media_assets
      SET approval_status=?, reviewed_by_user_id=?, reviewed_at=?
      WHERE id=? AND tenant_id=?
    `).run(nextStatus, userId, new Date().toISOString(), req.params.mediaId, tid);
    if (result.changes === 0) {
      res.status(404).json({ error: 'NOT_FOUND' });
      return;
    }
    res.json({ ok: true, approvalStatus: nextStatus });
  });

  router.post('/media/approve-all', requireGroomOrBride, (req, res) => {
    const tid = req.tenantCtx!.tenant.id;
    const userId = req.auth!.coupleUser!.id;
    const result = db.prepare(`
      UPDATE media_assets
      SET approval_status='APPROVED', reviewed_by_user_id=?, reviewed_at=?
      WHERE tenant_id=? AND approval_status='PENDING'
    `).run(userId, new Date().toISOString(), tid);
    res.json({ ok: true, approvedCount: result.changes });
  });

  router.delete('/media/:mediaId', requireGroomOrBride, async (req, res) => {
    const tid = req.tenantCtx!.tenant.id;
    const row = db.prepare(`SELECT storage_key, storage_url FROM media_assets WHERE id=? AND tenant_id=?`).get(req.params.mediaId, tid) as any;
    if (!row) { res.status(404).json({ error: 'NOT_FOUND' }); return; }
    await deleteTenantMedia({ db, tenantId: tid, storageKey: row.storage_key, storageUrl: row.storage_url });
    db.prepare(`DELETE FROM media_assets WHERE id=? AND tenant_id=?`).run(req.params.mediaId, tid);
    res.json({ ok: true });
  });

  // ── RSVP Summary ─────────────────────────────────────────────────────────────
  router.get('/rsvp-summary', requireGroomOrBride, (req, res) => {
    const tid = req.tenantCtx!.tenant.id;
    const summary = db.prepare(`
      SELECT 
        COUNT(*) AS total_responses,
        SUM(CASE WHEN attending_status='ATTENDING' THEN 1 ELSE 0 END) AS attending_count,
        SUM(CASE WHEN attending_status='ATTENDING' THEN party_size ELSE 0 END) AS total_plates,
        SUM(CASE WHEN attending_status='NOT_ATTENDING' THEN 1 ELSE 0 END) AS not_attending_count
      FROM rsvps WHERE tenant_id=?
    `).get(tid);
    const rsvps = db.prepare(`
      SELECT r.*, g.full_name, g.phone_raw, g.side
      FROM rsvps r JOIN guests g ON g.id = r.guest_id
      WHERE r.tenant_id=? ORDER BY r.updated_at DESC
    `).all(tid);
    const passes = db.prepare(`
      SELECT ep.*, g.full_name AS guest_name
      FROM entrance_passes ep JOIN guests g ON g.id = ep.guest_id
      WHERE ep.tenant_id=? AND ep.status != 'VOID'
      ORDER BY ep.created_at DESC, ep.member_index
    `).all(tid);
    res.json({ summary, rsvps, passes });
  });

  return router;
}
