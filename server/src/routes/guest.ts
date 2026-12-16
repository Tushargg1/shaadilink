import crypto from 'node:crypto';
import { Router } from 'express';
import QRCode from 'qrcode';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { normalizeName, tryNormalizePhone } from '../../../shared/normalize.js';
import { guestCookieName, buildSessionCookieOptions, createSession } from '../middleware/auth.js';
import { requireFeature, requireSectionAccess } from '../middleware/gating.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { createSafeMemoryImageUpload } from '../utils/upload.js';
import { resolveMediaUrl, uploadTenantMedia } from '../utils/tenantStorage.js';

function requireGuest(req: any, res: any, next: any) {
  if (!req.tenantCtx) { res.status(400).json({ error: 'TENANT_REQUIRED' }); return; }
  if (!req.auth?.guest) { res.status(401).json({ error: 'GUEST_LOGIN_REQUIRED' }); return; }
  if (req.auth.guest.status !== 'APPROVED') { res.status(403).json({ error: 'GUEST_NOT_APPROVED' }); return; }
  next();
}

const guestLoginSchema = z.object({
  fullName: z.string().min(1).max(100),
  phone: z.string().min(6).max(20),
});

const accessRequestSchema = z.object({
  fullName: z.string().min(1).max(100),
  phone: z.string().min(6).max(20),
  note: z.string().max(500).optional().default(''),
  sideHint: z.enum(['GROOM', 'BRIDE', 'BOTH']).optional().default('BOTH'),
});

const rsvpSchema = z.object({
  attendingStatus: z.enum(['ATTENDING', 'NOT_ATTENDING']),
  partySize: z.number().int().min(0).max(20),
  mealPreference: z.enum(['VEG', 'NON_VEG', 'JAIN', 'MIXED']).default('VEG'),
  attendeeNames: z.array(z.string().min(1)).optional().default([]),
  dietaryNotes: z.string().max(500).optional().default(''),
});

const scanPassSchema = z.object({
  passToken: z.string().min(1),
});

const referralSchema = z.object({
  fullName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(6).max(20),
  side: z.enum(['GROOM', 'BRIDE', 'BOTH']).optional(),
  maxPartySize: z.number().int().min(1).max(10).optional().default(2),
});

export function createGuestRouter(db: DatabaseSync, sseClients: Map<string, Set<any>>): Router {
  const router = Router();
  const upload = createSafeMemoryImageUpload();
  const guestLoginLimiter = createRateLimiter({ db, keyPrefix: 'guest_login', windowMs: 5 * 60 * 1000, max: 35 });
  const accessReqLimiter = createRateLimiter({ db, keyPrefix: 'guest_access_req', windowMs: 15 * 60 * 1000, max: 20 });

  // ── Guest Login ──────────────────────────────────────────────────────────────
  router.post('/guest/login', guestLoginLimiter, (req, res) => {
    if (!req.tenantCtx) { res.status(400).json({ error: 'TENANT_REQUIRED' }); return; }
    const parsed = guestLoginSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const tid = req.tenantCtx.tenant.id;
    const nName = normalizeName(parsed.data.fullName);
    const nPhone = tryNormalizePhone(parsed.data.phone);
    if (!nPhone) {
      res.status(400).json({ error: 'INVALID_PHONE', message: 'Please enter a valid 10-digit phone number.' });
      return;
    }

    let guest = db.prepare(`
      SELECT * FROM guests
      WHERE tenant_id=? AND normalized_phone=? AND normalized_name=?
    `).get(tid, nPhone, nName) as any;

    if (!guest && nName.length >= 2) {
      const phoneMatches = db.prepare(`
        SELECT * FROM guests WHERE tenant_id=? AND normalized_phone=?
      `).all(tid, nPhone) as any[];
      if (phoneMatches.length === 1) {
        const candidate = phoneMatches[0];
        const parts = String(candidate.normalized_name || '').split(' ');
        if (
          parts.includes(nName) ||
          candidate.normalized_name.startsWith(`${nName} `) ||
          nName.startsWith(`${candidate.normalized_name} `)
        ) {
          guest = candidate;
        }
      }
    }

    if (!guest) {
      res.status(401).json({
        error: 'GUEST_NOT_FOUND',
        message: 'Name and phone number not found on the guest list. You can submit an access request.',
      });
      return;
    }

    if (guest.status === 'REVOKED') {
      res.status(403).json({
        error: 'GUEST_REVOKED',
        message: 'Your access to this wedding site has been revoked by the couple.',
      });
      return;
    }

    const { rawToken, ttlMs } = createSession(db, {
      scope: 'GUEST',
      tenantId: tid,
      userId: null,
      guestId: guest.id,
      role: 'GUEST',
    });
    const cookieName = guestCookieName(req.tenantCtx.tenant.slug);
    res.cookie(cookieName, rawToken, buildSessionCookieOptions(req, ttlMs));
    res.json({
      guest: {
        id: guest.id,
        fullName: guest.full_name,
        side: guest.side,
        maxPartySize: guest.max_party_size,
        source: guest.source,
        referredByName: guest.referred_by_name || '',
      },
    });
  });

  // ── Access Request ───────────────────────────────────────────────────────────
  router.post('/guest/access-request', accessReqLimiter, (req, res) => {
    if (!req.tenantCtx) { res.status(400).json({ error: 'TENANT_REQUIRED' }); return; }
    const parsed = accessRequestSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const d = parsed.data;
    const tid = req.tenantCtx.tenant.id;
    const nName = normalizeName(d.fullName);
    const nPhone = tryNormalizePhone(d.phone);
    if (!nPhone) {
      res.status(400).json({ error: 'INVALID_PHONE', message: 'Please enter a valid 10-digit phone number.' });
      return;
    }

    const existing = db.prepare(`SELECT id, status FROM guests WHERE tenant_id=? AND normalized_phone=? AND normalized_name=?`).get(tid, nPhone, nName) as any;
    if (existing) {
      if (existing.status === 'REVOKED') {
        res.status(403).json({ error: 'GUEST_REVOKED', message: 'Your access was revoked by the couple.' });
        return;
      }
      res.status(409).json({ error: 'ALREADY_ON_GUEST_LIST', message: 'You are already on the approved guest list! Please log in.' });
      return;
    }

    const pendingReq = db.prepare(`SELECT id FROM access_requests WHERE tenant_id=? AND normalized_phone=? AND normalized_name=? AND status='PENDING'`).get(tid, nPhone, nName);
    if (pendingReq) { res.status(409).json({ error: 'REQUEST_ALREADY_PENDING', message: 'Your access request is already pending approval.' }); return; }

    const id = `ar_${crypto.randomUUID().replace(/-/g, '')}`;
    db.prepare(`
      INSERT INTO access_requests (id,tenant_id,full_name,normalized_name,phone_raw,normalized_phone,note,side_hint,status,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)
    `).run(id, tid, d.fullName, nName, d.phone, nPhone, d.note, d.sideHint, 'PENDING', new Date().toISOString());
    res.status(201).json({ id, message: 'Access request submitted. The couple will review it shortly.' });
  });

  // ── Guest Referrals (Logged-in guests can refer another guest login) ─────────
  router.get('/guest/referrals', requireGuest, (req, res) => {
    const tid = req.tenantCtx!.tenant.id;
    const guest = req.auth!.guest!;
    const rows = db.prepare(`
      SELECT id, full_name, phone_raw, side, max_party_size, status, created_at, revoked_at
      FROM guests
      WHERE tenant_id=? AND referred_by_guest_id=?
      ORDER BY created_at DESC
    `).all(tid, guest.id);
    res.json({ referrals: rows });
  });

  router.post('/guest/referrals', requireGuest, (req, res) => {
    const parsed = referralSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Please enter a valid full name and phone number.' });
      return;
    }
    const d = parsed.data;
    const tid = req.tenantCtx!.tenant.id;
    const referrer = req.auth!.guest!;
    const nName = normalizeName(d.fullName);
    const nPhone = tryNormalizePhone(d.phone);
    if (!nPhone) {
      res.status(400).json({ error: 'INVALID_PHONE', message: 'Please enter a valid 10-digit phone number for the referral.' });
      return;
    }

    const existing = db.prepare(`
      SELECT id, status FROM guests WHERE tenant_id=? AND normalized_phone=? AND normalized_name=?
    `).get(tid, nPhone, nName) as any;
    if (existing) {
      if (existing.status === 'REVOKED') {
        res.status(403).json({
          error: 'GUEST_REVOKED',
          message: 'This person was revoked by the couple and cannot be referred.',
        });
        return;
      }
      res.status(409).json({
        error: 'ALREADY_ON_GUEST_LIST',
        message: 'This person is already approved on the guest list and can log in directly.',
      });
      return;
    }

    const id = `guest_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();
    const side = d.side ?? referrer.side ?? 'BOTH';

    db.prepare(`
      INSERT INTO guests (
        id, tenant_id, full_name, normalized_name, phone_raw, normalized_phone,
        side, max_party_size, status, source,
        referred_by_guest_id, referred_by_name, referred_by_phone, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', 'GUEST_REFERRAL', ?, ?, ?, ?)
    `).run(
      id,
      tid,
      d.fullName,
      nName,
      d.phone,
      nPhone,
      side,
      d.maxPartySize,
      referrer.id,
      referrer.fullName,
      referrer.phoneRaw,
      now,
    );

    const created = db.prepare(`
      SELECT id, full_name, phone_raw, side, max_party_size, status, created_at, revoked_at
      FROM guests WHERE id=?
    `).get(id);
    res.status(201).json({
      id,
      referral: created,
      message: `${d.fullName} has been added via your referral and can now log in with their name & phone number.`,
    });
  });

  // ── Live Updates SSE ─────────────────────────────────────────────────────────
  router.get('/live-updates/stream', requireFeature('live_updates'), requireSectionAccess('liveUpdates'), (req, res) => {
    if (!req.tenantCtx) { res.status(400).end(); return; }
    const tid = req.tenantCtx.tenant.id;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write(`data: ${JSON.stringify({ type: 'connected', tenantId: tid })}\n\n`);

    if (!sseClients.has(tid)) sseClients.set(tid, new Set());
    sseClients.get(tid)!.add(res);

    const heartbeat = setInterval(() => { try { res.write(': heartbeat\n\n'); } catch {} }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.get(tid)?.delete(res);
    });
  });

  // ── Live Updates (polling) ───────────────────────────────────────────────────
  router.get('/live-updates', requireFeature('live_updates'), requireSectionAccess('liveUpdates'), (req, res) => {
    if (!req.tenantCtx) { res.status(400).json({ error: 'TENANT_REQUIRED' }); return; }
    const rows = db.prepare(`SELECT * FROM live_updates WHERE tenant_id=? ORDER BY is_pinned DESC, created_at DESC LIMIT 30`).all(req.tenantCtx.tenant.id);
    res.json({ liveUpdates: rows });
  });

  // ── Main Gallery (gated) ─────────────────────────────────────────────────────
  router.get('/gallery/main', requireFeature('main_gallery'), requireSectionAccess('mainGallery'), (req, res) => {
    const rows = db.prepare(`SELECT * FROM media_assets WHERE tenant_id=? AND bucket='MAIN_GALLERY' AND approval_status='APPROVED' ORDER BY sort_order, created_at DESC`).all(req.tenantCtx!.tenant.id) as any[];
    res.json({ photos: rows.map((p) => ({ ...p, url: resolveMediaUrl(p) })) });
  });

  // ── Visitor Gallery (gated) ──────────────────────────────────────────────────
  router.get('/gallery/visitor', requireFeature('visitor_gallery'), requireSectionAccess('visitorGallery'), (req, res) => {
    const tid = req.tenantCtx!.tenant.id;
    const rows = db.prepare(`SELECT * FROM media_assets WHERE tenant_id=? AND bucket='VISITOR_GALLERY' AND approval_status='APPROVED' ORDER BY created_at DESC`).all(tid) as any[];
    const guestId = req.auth?.guest?.id;
    const pendingRows = guestId
      ? (db.prepare(`SELECT * FROM media_assets WHERE tenant_id=? AND bucket='VISITOR_GALLERY' AND uploaded_by_guest_id=? AND approval_status='PENDING' ORDER BY created_at DESC`).all(tid, guestId) as any[])
      : [];
    res.json({
      photos: rows.map((p) => ({ ...p, url: resolveMediaUrl(p) })),
      myPendingPhotos: pendingRows.map((p) => ({ ...p, url: resolveMediaUrl(p) })),
    });
  });

  router.post('/gallery/visitor/upload', requireFeature('visitor_gallery'), requireSectionAccess('visitorUpload'), upload.single('file'), async (req: any, res) => {
    if (!req.file) { res.status(400).json({ error: 'NO_FILE' }); return; }
    const tid = req.tenantCtx!.tenant.id;
    const guest = req.auth?.guest;
    const coupleUser = req.auth?.coupleUser;
    const uploaderName = guest?.fullName || coupleUser?.name || (typeof req.body?.uploaderName === 'string' && req.body.uploaderName.trim()) || 'Guest Visitor';
    const uploaderRole = coupleUser ? coupleUser.role : 'GUEST';
    const id = `media_${crypto.randomUUID().replace(/-/g, '')}`;
    const now = new Date().toISOString();
    try {
      const { storageKey, storageUrl } = await uploadTenantMedia({ db, tenantId: tid, file: req.file });
      db.prepare(`
        INSERT INTO media_assets (id,tenant_id,bucket,storage_key,storage_url,original_filename,mime_type,size_bytes,caption,event_tag,uploaded_by_role,uploaded_by_guest_id,uploaded_by_name,approval_status,sort_order,created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      `).run(id, tid, 'VISITOR_GALLERY', storageKey, storageUrl, req.file.originalname, req.file.mimetype, req.file.size, req.body?.caption || '', req.body?.eventTag || '', uploaderRole, guest?.id ?? null, uploaderName, 'PENDING', 0, now);
      res.status(201).json({
        id,
        storageKey,
        url: storageUrl,
        caption: req.body?.caption || '',
        uploaded_by_name: uploaderName,
        approvalStatus: 'PENDING',
        message: 'Photo uploaded and sent for couple approval! It will appear in the gallery once approved.',
      });
    } catch (err: any) {
      res.status(502).json({ error: 'STORAGE_UPLOAD_FAILED', message: err?.message || 'Failed to upload photo to storage' });
    }
  });

  // ── RSVP ─────────────────────────────────────────────────────────────────────
  router.get('/rsvp', requireFeature('rsvp_passes'), requireSectionAccess('rsvpPasses'), requireGuest, async (req, res) => {
    const tid = req.tenantCtx!.tenant.id;
    const guestId = req.auth!.guest!.id;
    const rsvp = db.prepare(`SELECT * FROM rsvps WHERE tenant_id=? AND guest_id=?`).get(tid, guestId) as any;
    if (!rsvp) { res.json({ rsvp: null, passes: [] }); return; }
    const rawPasses = db.prepare(`SELECT * FROM entrance_passes WHERE tenant_id=? AND guest_id=? AND status != 'VOID' ORDER BY member_index`).all(tid, guestId) as any[];
    const passes = await Promise.all(rawPasses.map(async (p) => ({
      id: p.id,
      passCode: p.pass_code,
      passToken: p.pass_token,
      holderName: p.holder_name,
      memberIndex: p.member_index,
      status: p.status,
      checkedInAt: p.checked_in_at,
      qrDataUrl: await QRCode.toDataURL(p.pass_token, { width: 280, margin: 2 }),
    })));
    res.json({ rsvp, passes });
  });

  router.post('/rsvp', requireFeature('rsvp_passes'), requireSectionAccess('rsvpPasses'), requireGuest, async (req, res) => {
    const parsed = rsvpSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }); return; }
    const d = parsed.data;
    const tid = req.tenantCtx!.tenant.id;
    const guest = req.auth!.guest!;

    if (d.attendingStatus === 'ATTENDING' && d.partySize < 1) {
      res.status(400).json({ error: 'PARTY_SIZE_REQUIRED', message: 'Party size must be at least 1 when attending' });
      return;
    }

    const maxSize = (db.prepare(`SELECT max_party_size FROM guests WHERE id=?`).get(guest.id) as any)?.max_party_size ?? 10;
    if (d.partySize > maxSize) {
      res.status(400).json({ error: 'PARTY_SIZE_EXCEEDS_LIMIT', message: `Maximum allowed party size is ${maxSize}` });
      return;
    }

    const effectiveSize = d.attendingStatus === 'NOT_ATTENDING' ? 0 : d.partySize;
    const now = new Date().toISOString();
    const rsvpId = `rsvp_${crypto.randomUUID().replace(/-/g, '')}`;

    db.prepare(`
      INSERT INTO rsvps (id,tenant_id,guest_id,attending_status,party_size,meal_preference,attendee_names_json,dietary_notes,updated_at,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(tenant_id,guest_id) DO UPDATE SET
        attending_status=excluded.attending_status,
        party_size=excluded.party_size,
        meal_preference=excluded.meal_preference,
        attendee_names_json=excluded.attendee_names_json,
        dietary_notes=excluded.dietary_notes,
        updated_at=excluded.updated_at
    `).run(rsvpId, tid, guest.id, d.attendingStatus, effectiveSize, d.mealPreference, JSON.stringify(d.attendeeNames), d.dietaryNotes, now, now);

    const actualRsvp = db.prepare(`SELECT * FROM rsvps WHERE tenant_id=? AND guest_id=?`).get(tid, guest.id) as any;

    db.prepare(`UPDATE entrance_passes SET status='VOID' WHERE tenant_id=? AND guest_id=?`).run(tid, guest.id);

    const passes: any[] = [];
    if (d.attendingStatus === 'ATTENDING') {
      for (let i = 1; i <= effectiveSize; i++) {
        const passId = `pass_${crypto.randomUUID().replace(/-/g, '')}`;
        const passToken = crypto.randomBytes(24).toString('base64url');
        const passCode = `SL-${tid.slice(-6).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const holderName = d.attendeeNames[i - 1]?.trim() || (i === 1 ? guest.fullName : `Guest ${i}`);

        db.prepare(`
          INSERT INTO entrance_passes (id,tenant_id,rsvp_id,guest_id,pass_code,pass_token,member_index,holder_name,status,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,?)
        `).run(passId, tid, actualRsvp.id, guest.id, passCode, passToken, i, holderName, 'VALID', now);

        const qrDataUrl = await QRCode.toDataURL(passToken, { width: 280, margin: 2 });
        passes.push({ id: passId, passCode, passToken, holderName, memberIndex: i, status: 'VALID', qrDataUrl });
      }
    }

    res.json({ rsvp: actualRsvp, passes });
  });

  // ── Pass Stats & Check-In (Scanner) ──────────────────────────────────────────
  router.get('/passes/stats', requireFeature('rsvp_passes'), (req, res) => {
    if (!req.tenantCtx) { res.status(400).json({ error: 'TENANT_REQUIRED' }); return; }
    const user = req.auth?.coupleUser;
    if (!user || !['GROOM', 'BRIDE', 'SCANNER'].includes(user.role)) {
      res.status(403).json({ error: 'SCANNER_REQUIRED', message: 'Couple or scanner login required' });
      return;
    }
    const tid = req.tenantCtx.tenant.id;
    const passCounts = db.prepare(`
      SELECT
        COUNT(*) AS total_passes,
        SUM(CASE WHEN status='CHECKED_IN' THEN 1 ELSE 0 END) AS checked_in_passes
      FROM entrance_passes
      WHERE tenant_id=? AND status != 'VOID'
    `).get(tid) as any;
    const plateRow = db.prepare(`
      SELECT COALESCE(SUM(party_size), 0) AS total_expected_plates
      FROM rsvps
      WHERE tenant_id=? AND attending_status='ATTENDING'
    `).get(tid) as any;
    const recentCheckIns = db.prepare(`
      SELECT id, pass_code, holder_name, checked_in_at
      FROM entrance_passes
      WHERE tenant_id=? AND status='CHECKED_IN'
      ORDER BY checked_in_at DESC
      LIMIT 8
    `).all(tid);

    const totalPasses = Number(passCounts?.total_passes ?? 0);
    const checkedInPasses = Number(passCounts?.checked_in_passes ?? 0);
    res.json({
      totalPasses,
      checkedInPasses,
      remainingPasses: Math.max(0, totalPasses - checkedInPasses),
      totalExpectedPlates: Number(plateRow?.total_expected_plates ?? 0),
      recentCheckIns,
    });
  });

  router.post('/passes/scan', requireFeature('rsvp_passes'), (req, res) => {
    if (!req.tenantCtx) { res.status(400).json({ error: 'TENANT_REQUIRED' }); return; }
    const user = req.auth?.coupleUser;
    if (!user || !['GROOM', 'BRIDE', 'SCANNER'].includes(user.role)) {
      res.status(403).json({ error: 'SCANNER_REQUIRED', message: 'Couple or scanner login required' });
      return;
    }
    const parsed = scanPassSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }
    const tid = req.tenantCtx.tenant.id;
    const tokenOrCode = parsed.data.passToken.trim();
    const pass = db.prepare(`SELECT * FROM entrance_passes WHERE tenant_id=? AND (pass_token=? OR UPPER(pass_code)=UPPER(?))`).get(tid, tokenOrCode, tokenOrCode) as any;
    if (!pass) { res.status(404).json({ error: 'INVALID_PASS', message: 'No pass found with this code' }); return; }
    if (pass.status === 'CHECKED_IN') { res.status(409).json({ error: 'ALREADY_CHECKED_IN', message: `${pass.holder_name} already checked in at ${pass.checked_in_at}`, pass }); return; }
    if (pass.status === 'VOID') { res.status(409).json({ error: 'PASS_VOIDED', message: 'This pass has been voided', pass }); return; }
    const now = new Date().toISOString();
    db.prepare(`UPDATE entrance_passes SET status='CHECKED_IN', checked_in_at=?, checked_in_by_user_id=? WHERE id=?`).run(now, user.id, pass.id);
    const updatedPass = db.prepare(`SELECT * FROM entrance_passes WHERE id=?`).get(pass.id);
    res.json({ ok: true, message: `Welcome, ${pass.holder_name}!`, pass: updatedPass });
  });

  return router;
}
