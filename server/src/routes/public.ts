import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { requireSectionAccess } from '../middleware/gating.js';
import { resolveMediaUrl } from '../utils/tenantStorage.js';

export function createPublicRouter(db: DatabaseSync): Router {
  const router = Router();

  // ── Public Template Status & Category Overrides ──────────────────────────────
  router.get('/templates/status', (_req, res) => {
    const rows = db.prepare(`SELECT slug, status, category_override FROM template_overrides`).all() as Array<{
      slug: string;
      status: string;
      category_override: string | null;
    }>;
    const statuses: Record<string, string> = {};
    const categories: Record<string, string> = {};
    const hiddenSlugs: string[] = [];
    for (const r of rows) {
      if (r.status !== 'ACTIVE') {
        statuses[r.slug] = r.status;
        hiddenSlugs.push(r.slug);
      }
      if (r.category_override) {
        categories[r.slug] = r.category_override;
      }
    }
    res.json({ hiddenSlugs, statuses, categories });
  });

  // ── Invitation Card data (public by default, respects gating & feature flags) ──
  router.get('/card', requireSectionAccess('invitationCard'), (req, res) => {
    if (!req.tenantCtx) { res.status(404).json({ error: 'WEDDING_NOT_FOUND' }); return; }
    const { tenant, features, gatingConfig } = req.tenantCtx;
    if ((tenant.status !== 'ACTIVE' || tenant.couplePaused) && !req.auth?.coupleUser && !req.auth?.platformUser) {
      res.status(403).json({
        error: tenant.status === 'PENDING' ? 'PENDING_APPROVAL' : tenant.couplePaused ? 'SITE_PAUSED' : 'TENANT_SUSPENDED',
        message: tenant.couplePaused
          ? 'This wedding site is currently paused by the couple.'
          : 'This wedding link is pending admin approval before going live.',
      });
      return;
    }
    const tid = tenant.id;

    const extraFestivalsEnabled = features.extra_festivals?.effectiveEnabled ?? true;
    const events = db.prepare(`
      SELECT * FROM events WHERE tenant_id=? AND is_visible=1
      AND (is_extra_festival=0 OR ?)
      ORDER BY sort_order, event_date, start_time
    `).all(tid, extraFestivalsEnabled ? 1 : 0);

    const familyEnabled = features.family_details?.effectiveEnabled ?? true;
    const familyMembers = familyEnabled
      ? db.prepare(`
          SELECT fm.*, m.storage_key AS photo_storage_key, m.storage_url AS photo_storage_url
          FROM family_members fm
          LEFT JOIN media_assets m ON m.id = fm.photo_media_id AND m.tenant_id = fm.tenant_id
          WHERE fm.tenant_id=? ORDER BY fm.side, fm.sort_order
        `).all(tid).map((r: any) => ({
          ...r,
          photoUrl: r.photo_storage_key
            ? resolveMediaUrl({ storage_key: r.photo_storage_key, storage_url: r.photo_storage_url })
            : null,
        }))
      : [];

    const preweddingEnabled = features.prewedding_gallery?.effectiveEnabled ?? false;
    const preweddingOpen =
      !features.guest_gating?.effectiveEnabled ||
      !gatingConfig.preweddingGallery ||
      Boolean(req.auth?.guest || req.auth?.coupleUser || req.auth?.platformUser);
    const preweddingPhotos =
      preweddingEnabled && preweddingOpen
        ? db.prepare(`SELECT id, storage_key, storage_url, caption, sort_order, created_at FROM media_assets WHERE tenant_id=? AND bucket='PREWEDDING' AND approval_status='APPROVED' ORDER BY sort_order, created_at`).all(tid)
        : [];

    res.json({
      tenant: {
        id: tenant.id,
        slug: tenant.slug,
        title: tenant.title,
        groomName: tenant.groomName,
        brideName: tenant.brideName,
        weddingDate: tenant.weddingDate,
        city: tenant.city,
        themePreset: tenant.themePreset,
        hashtag: tenant.hashtag,
        blessingText: tenant.blessingText,
        heroSubtitle: tenant.heroSubtitle,
        storyText: tenant.storyText,
        groomBio: tenant.groomBio,
        brideBio: tenant.brideBio,
        musicEnabled: tenant.musicEnabled,
        musicUrl: tenant.musicUrl,
      },
      events,
      familyMembers,
      preweddingPhotos: preweddingPhotos.map((p: any) => ({ ...p, url: resolveMediaUrl(p) })),
      features: {
        extraFestivals: extraFestivalsEnabled,
        familyDetails: familyEnabled,
        preweddingGallery: preweddingEnabled,
        liveUpdates: features.live_updates?.effectiveEnabled ?? false,
        mainGallery: features.main_gallery?.effectiveEnabled ?? false,
        visitorGallery: features.visitor_gallery?.effectiveEnabled ?? false,
        rsvpPasses: features.rsvp_passes?.effectiveEnabled ?? false,
      },
      gatingConfig,
    });
  });

  return router;
}
