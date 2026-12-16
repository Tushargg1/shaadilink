import type { NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  isValidTenantSlug,
  RESERVED_SLUGS,
} from '../../../shared/normalize.js';
import type {
  AuthUserDto,
  FeatureMap,
  GatingConfig,
  GuestDto,
  PublicTenantSummary,
  RevealStyle,
  SubscriptionPlanDto,
  TenantDto,
  TenantStatus,
  ThemePreset,
} from '../../../shared/types.js';
import { getConfig } from '../config.js';
import {
  parseFeatureOverrides,
  parseFeatureToggles,
  parseGatingConfig,
  parsePlanFeatures,
  resolveFeatures,
} from '../services/featureResolver.js';

export interface TenantContext {
  tenant: TenantDto;
  plan: SubscriptionPlanDto;
  features: FeatureMap;
  gatingConfig: GatingConfig;
  resolvedVia: 'SUBDOMAIN' | 'PATH' | 'HEADER' | 'CUSTOM_DOMAIN';
}

export interface AuthContext {
  platformUser: AuthUserDto | null;
  coupleUser: AuthUserDto | null;
  guest: GuestDto | null;
}

declare global {
  namespace Express {
    interface Request {
      tenantCtx: TenantContext | null;
      auth: AuthContext;
    }
  }
}

interface TenantJoinRow {
  t_id: string;
  t_slug: string;
  t_title: string;
  t_groom_name: string;
  t_bride_name: string;
  t_wedding_date: string;
  t_wedding_time: string;
  t_city: string;
  t_venue_name: string;
  t_venue_address: string;
  t_map_url: string;
  t_latitude: number | null;
  t_longitude: number | null;
  t_hero_image_url: string;
  t_groom_image_url: string;
  t_bride_image_url: string;
  t_theme_preset: ThemePreset;
  t_reveal_style: RevealStyle;
  t_music_enabled: number;
  t_music_url: string | null;
  t_hashtag: string;
  t_blessing_text: string;
  t_hero_subtitle: string;
  t_story_text: string;
  t_groom_bio: string;
  t_groom_photo_media_id: string | null;
  t_bride_bio: string;
  t_bride_photo_media_id: string | null;
  t_plan_id: string;
  t_plan_purchased?: number;
  t_plan_price_inr?: number;
  t_plan_purchased_at?: string | null;
  t_requested_slug?: string | null;
  t_custom_domain?: string | null;
  t_couple_paused?: number;
  t_go_live_at?: string | null;
  t_expires_at?: string | null;
  t_admin_feature_overrides_json: string;
  t_couple_feature_toggles_json: string;
  t_gating_config_json: string;
  t_status: TenantStatus;
  t_created_at: string;
  t_updated_at: string;
  p_id: string;
  p_slug: string;
  p_name: string;
  p_price_inr: number;
  p_max_events: number;
  p_max_guests: number;
  p_max_photos: number;
  p_features_json: string;
  p_is_active: number;
  p_created_at: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isLoopbackRemote(req: Request): boolean {
  const remoteAddr = req.socket?.remoteAddress || '';
  return (
    remoteAddr === '127.0.0.1' ||
    remoteAddr === '::1' ||
    remoteAddr === '::ffff:127.0.0.1'
  );
}

function extractNormalizedHost(req: Request, trustProxy: boolean): string {
  const canTrustForwarded = trustProxy || isLoopbackRemote(req);
  const forwardedRaw = canTrustForwarded
    ? req.headers['x-forwarded-host']
    : undefined;

  let rawHost = '';
  if (forwardedRaw !== undefined) {
    const first = Array.isArray(forwardedRaw)
      ? forwardedRaw[0]
      : forwardedRaw;
    rawHost = (first ?? '').split(',')[0] ?? '';
  }
  if (!rawHost.trim()) {
    const hostHeader = req.headers['host'];
    rawHost = Array.isArray(hostHeader)
      ? (hostHeader[0] ?? '')
      : (hostHeader ?? '');
  }

  const trimmed = rawHost.trim().toLowerCase();
  if (!trimmed) {
    return '';
  }

  if (trimmed.startsWith('[')) {
    const ipv6Match = trimmed.match(/^\[([^\]]+)\]\.*(?::\d+)?\.*$/);
    return ipv6Match
      ? ipv6Match[1].replace(/\.+$/, '')
      : trimmed.replace(/\.+$/, '').replace(/:\d+$/, '').replace(/\.+$/, '');
  }

  return trimmed.replace(/\.+$/, '').replace(/:\d+$/, '').replace(/\.+$/, '');
}

function extractHostSlug(host: string, baseDomain: string): string | null {
  if (
    !host ||
    host === baseDomain ||
    host === `www.${baseDomain}` ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1'
  ) {
    return null;
  }

  if (host.endsWith(`.${baseDomain}`)) {
    const sub = host.slice(0, -(baseDomain.length + 1));
    return RESERVED_SLUGS.has(sub) ? null : sub;
  }

  if (host.endsWith('.localhost')) {
    const sub = host.slice(0, -'.localhost'.length);
    return RESERVED_SLUGS.has(sub) ? null : sub;
  }

  return null;
}

function safeDecodeComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function sendErrorResponse(
  res: Response,
  isApi: boolean,
  status: number,
  errorCode: string,
  message: string,
  extra?: Record<string, unknown>,
): void {
  if (isApi) {
    res.status(status).json({
      error: errorCode,
      message,
      ...extra,
    });
    return;
  }

  const title = escapeHtml(errorCode.replace(/_/g, ' '));
  const safeMsg = escapeHtml(message);
  res
    .status(status)
    .type('html')
    .send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — ShaadiLink</title></head><body style="font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#fdf8f5;color:#2c1810;margin:0;padding:24px;"><main style="max-width:460px;text-align:center;background:#fff;padding:32px;border-radius:16px;border:1px solid #eadad2;box-shadow:0 10px 30px rgba(44,24,16,0.08);"><h1 style="margin:0 0 8px;font-size:22px;">${title}</h1><p style="margin:0;color:#6b4f45;line-height:1.5;">${safeMsg}</p></main></body></html>`,
    );
}

function mapTenantJoinRow(row: TenantJoinRow): {
  tenant: TenantDto;
  plan: SubscriptionPlanDto;
  features: FeatureMap;
  gatingConfig: GatingConfig;
} {
  const planFeatures = parsePlanFeatures(row.p_features_json);
  const adminOverrides = parseFeatureOverrides(row.t_admin_feature_overrides_json);
  const coupleToggles = parseFeatureToggles(row.t_couple_feature_toggles_json);
  const gatingConfig = parseGatingConfig(row.t_gating_config_json);
  const features = resolveFeatures(planFeatures, adminOverrides, coupleToggles);

  const plan: SubscriptionPlanDto = {
    id: row.p_id,
    slug: row.p_slug,
    name: row.p_name,
    priceInr: row.p_price_inr,
    maxEvents: row.p_max_events,
    maxGuests: row.p_max_guests,
    maxPhotos: row.p_max_photos,
    features: planFeatures,
    isActive: row.p_is_active === 1,
    createdAt: row.p_created_at,
  };

  const tenant: TenantDto = {
    id: row.t_id,
    slug: row.t_slug,
    title: row.t_title,
    groomName: row.t_groom_name,
    brideName: row.t_bride_name,
    weddingDate: row.t_wedding_date,
    weddingTime: row.t_wedding_time || '',
    city: row.t_city,
    venueName: row.t_venue_name || '',
    venueAddress: row.t_venue_address || '',
    mapUrl: row.t_map_url || '',
    latitude: row.t_latitude ?? null,
    longitude: row.t_longitude ?? null,
    heroImageUrl: row.t_hero_image_url || '',
    groomImageUrl: row.t_groom_image_url || '',
    brideImageUrl: row.t_bride_image_url || '',
    themePreset: row.t_theme_preset,
    revealStyle: row.t_reveal_style,
    musicEnabled: row.t_music_enabled === 1,
    musicUrl: row.t_music_url,
    hashtag: row.t_hashtag,
    blessingText: row.t_blessing_text,
    heroSubtitle: row.t_hero_subtitle,
    storyText: row.t_story_text,
    groomBio: row.t_groom_bio,
    groomPhotoMediaId: row.t_groom_photo_media_id,
    brideBio: row.t_bride_bio,
    bridePhotoMediaId: row.t_bride_photo_media_id,
    planId: row.t_plan_id,
    planPurchased: row.t_plan_purchased === 1,
    planPriceInr: row.t_plan_price_inr ?? 999,
    planPurchasedAt: row.t_plan_purchased_at ?? null,
    requestedSlug: row.t_requested_slug ?? null,
    customDomain: row.t_custom_domain ?? null,
    couplePaused: row.t_couple_paused === 1,
    adminFeatureOverrides: adminOverrides,
    coupleFeatureToggles: coupleToggles,
    gatingConfig,
    status: row.t_status,
    createdAt: row.t_created_at,
    updatedAt: row.t_updated_at,
  };

  return { tenant, plan, features, gatingConfig };
}

export function toPublicTenantSummary(tenant: TenantDto): PublicTenantSummary {
  return {
    id: tenant.id,
    slug: tenant.slug,
    title: tenant.title,
    groomName: tenant.groomName,
    brideName: tenant.brideName,
    weddingDate: tenant.weddingDate,
    weddingTime: tenant.weddingTime || '',
    city: tenant.city,
    venueName: tenant.venueName || '',
    venueAddress: tenant.venueAddress || '',
    mapUrl: tenant.mapUrl || '',
    latitude: tenant.latitude ?? null,
    longitude: tenant.longitude ?? null,
    heroImageUrl: tenant.heroImageUrl || '',
    groomImageUrl: tenant.groomImageUrl || '',
    brideImageUrl: tenant.brideImageUrl || '',
    themePreset: tenant.themePreset,
    revealStyle: tenant.revealStyle,
    musicEnabled: tenant.musicEnabled,
    musicUrl: tenant.musicUrl,
    hashtag: tenant.hashtag,
    blessingText: tenant.blessingText,
    heroSubtitle: tenant.heroSubtitle,
    storyText: tenant.storyText,
    groomBio: tenant.groomBio,
    groomPhotoMediaId: tenant.groomPhotoMediaId,
    brideBio: tenant.brideBio,
    bridePhotoMediaId: tenant.bridePhotoMediaId,
    planPurchased: tenant.planPurchased ?? false,
    planPriceInr: tenant.planPriceInr ?? 999,
    requestedSlug: tenant.requestedSlug ?? null,
    customDomain: tenant.customDomain ?? null,
    couplePaused: tenant.couplePaused ?? false,
    status: tenant.status,
  };
}

export function resolveTenant(db: DatabaseSync) {
  const lookupStmt = db.prepare(`
    SELECT
      t.id AS t_id,
      t.slug AS t_slug,
      t.title AS t_title,
      t.groom_name AS t_groom_name,
      t.bride_name AS t_bride_name,
      t.wedding_date AS t_wedding_date,
      t.wedding_time AS t_wedding_time,
      t.city AS t_city,
      t.venue_name AS t_venue_name,
      t.venue_address AS t_venue_address,
      t.map_url AS t_map_url,
      t.latitude AS t_latitude,
      t.longitude AS t_longitude,
      t.hero_image_url AS t_hero_image_url,
      t.groom_image_url AS t_groom_image_url,
      t.bride_image_url AS t_bride_image_url,
      t.theme_preset AS t_theme_preset,
      t.reveal_style AS t_reveal_style,
      t.music_enabled AS t_music_enabled,
      t.music_url AS t_music_url,
      t.hashtag AS t_hashtag,
      t.blessing_text AS t_blessing_text,
      t.hero_subtitle AS t_hero_subtitle,
      t.story_text AS t_story_text,
      t.groom_bio AS t_groom_bio,
      t.groom_photo_media_id AS t_groom_photo_media_id,
      t.bride_bio AS t_bride_bio,
      t.bride_photo_media_id AS t_bride_photo_media_id,
      t.plan_id AS t_plan_id,
      t.plan_purchased AS t_plan_purchased,
      t.plan_price_inr AS t_plan_price_inr,
      t.plan_purchased_at AS t_plan_purchased_at,
      t.requested_slug AS t_requested_slug,
      t.custom_domain AS t_custom_domain,
      t.couple_paused AS t_couple_paused,
      t.go_live_at AS t_go_live_at,
      t.expires_at AS t_expires_at,
      t.admin_feature_overrides_json AS t_admin_feature_overrides_json,
      t.couple_feature_toggles_json AS t_couple_feature_toggles_json,
      t.gating_config_json AS t_gating_config_json,
      t.status AS t_status,
      t.created_at AS t_created_at,
      t.updated_at AS t_updated_at,
      p.id AS p_id,
      p.slug AS p_slug,
      p.name AS p_name,
      p.price_inr AS p_price_inr,
      p.max_events AS p_max_events,
      p.max_guests AS p_max_guests,
      p.max_photos AS p_max_photos,
      p.features_json AS p_features_json,
      p.is_active AS p_is_active,
      p.created_at AS p_created_at
    FROM tenants t
    JOIN subscription_plans p ON p.id = t.plan_id
    WHERE t.slug = ?
  `);

  const customDomainLookupStmt = db.prepare(`
    SELECT t.slug
    FROM tenants t
    WHERE LOWER(t.custom_domain) = LOWER(?)
      AND t.custom_domain IS NOT NULL
      AND t.custom_domain != ''
    LIMIT 1
  `);

  return (req: Request, res: Response, next: NextFunction): void => {
    const qIdx = req.url.indexOf('?');
    const origPathname = qIdx >= 0 ? req.url.slice(0, qIdx) : req.url;
    const search = qIdx >= 0 ? req.url.slice(qIdx) : '';
    const isApi = origPathname === '/api' || origPathname.startsWith('/api/');

    if (origPathname === '/api/health') {
      req.tenantCtx = null;
      next();
      return;
    }

    const cfg = getConfig();
    const host = extractNormalizedHost(req, cfg.TRUST_PROXY);
    const hostSlug = extractHostSlug(host, cfg.APP_BASE_DOMAIN);

    let pathSlug: string | null = null;
    let rewrittenPathname = origPathname;

    const apiTenantMatch = origPathname.match(/^\/api\/t\/([^/]+)(\/.*)?$/);
    if (apiTenantMatch) {
      const decoded = safeDecodeComponent(apiTenantMatch[1]);
      if (decoded === null) {
        sendErrorResponse(
          res,
          true,
          404,
          'TENANT_NOT_FOUND',
          'Wedding site not found',
        );
        return;
      }
      pathSlug = decoded.trim().toLowerCase();
      rewrittenPathname = `/api${apiTenantMatch[2] ?? ''}`;
      req.url = `${rewrittenPathname}${search}`;
    } else {
      const pageTenantMatch = origPathname.match(/^\/t\/([^/]+)(\/.*)?$/);
      if (pageTenantMatch) {
        const decoded = safeDecodeComponent(pageTenantMatch[1]);
        if (decoded === null) {
          sendErrorResponse(
            res,
            false,
            404,
            'TENANT_NOT_FOUND',
            'Wedding site not found',
          );
          return;
        }
        pathSlug = decoded.trim().toLowerCase();
      }
    }

    let headerSlug: string | null = null;
    const rawHeader = req.headers['x-tenant-slug'];
    if (rawHeader !== undefined) {
      const rawValues = Array.isArray(rawHeader) ? rawHeader : [rawHeader];
      const cleaned = Array.from(
        new Set(
          rawValues
            .flatMap((v) => v.split(','))
            .map((v) => v.trim().toLowerCase())
            .filter((v) => v.length > 0),
        ),
      );
      if (cleaned.length > 1) {
        sendErrorResponse(
          res,
          isApi,
          400,
          'TENANT_MISMATCH',
          'Conflicting X-Tenant-Slug headers',
        );
        return;
      }
      headerSlug = cleaned[0] ?? null;
    }

    if (hostSlug !== null && pathSlug !== null && hostSlug !== pathSlug) {
      sendErrorResponse(
        res,
        isApi,
        400,
        'TENANT_MISMATCH',
        'Subdomain tenant does not match path tenant',
        { hostSlug, pathSlug },
      );
      return;
    }

    let resolvedSlug: string | null = null;
    let resolvedVia: TenantContext['resolvedVia'] = 'SUBDOMAIN';

    if (hostSlug !== null) {
      resolvedSlug = hostSlug;
      resolvedVia = 'SUBDOMAIN';
    } else if (pathSlug !== null) {
      resolvedSlug = pathSlug;
      resolvedVia = 'PATH';
    } else if (headerSlug !== null) {
      resolvedSlug = headerSlug;
      resolvedVia = 'HEADER';
    } else if (
      host &&
      host !== cfg.APP_BASE_DOMAIN &&
      host !== `www.${cfg.APP_BASE_DOMAIN}` &&
      host !== 'localhost' &&
      host !== '127.0.0.1' &&
      host !== '::1' &&
      !host.endsWith('.vercel.app')
    ) {
      const cdRow = customDomainLookupStmt.get(host) as { slug: string } | undefined;
      if (cdRow?.slug) {
        resolvedSlug = cdRow.slug;
        resolvedVia = 'CUSTOM_DOMAIN';
      }
    }

    if (resolvedSlug === null) {
      req.tenantCtx = null;
      next();
      return;
    }

    if (!isValidTenantSlug(resolvedSlug)) {
      sendErrorResponse(
        res,
        isApi,
        404,
        'TENANT_NOT_FOUND',
        `Wedding site "${resolvedSlug}" was not found`,
        { slug: resolvedSlug },
      );
      return;
    }

    const row = lookupStmt.get(resolvedSlug) as TenantJoinRow | undefined;
    if (!row) {
      sendErrorResponse(
        res,
        isApi,
        404,
        'TENANT_NOT_FOUND',
        `Wedding site "${resolvedSlug}" was not found`,
        { slug: resolvedSlug },
      );
      return;
    }

    const isAdminExemptRoute =
      rewrittenPathname.startsWith('/api/admin/') ||
      rewrittenPathname === '/api/admin' ||
      rewrittenPathname.startsWith('/api/auth/platform/') ||
      rewrittenPathname === '/admin' ||
      rewrittenPathname.startsWith('/admin/');

    const isPendingCoupleStudioRoute =
      rewrittenPathname === '/couple' ||
      rewrittenPathname.startsWith('/couple/') ||
      rewrittenPathname === '/api/couple' ||
      rewrittenPathname.startsWith('/api/couple/') ||
      rewrittenPathname.startsWith('/api/auth/couple/') ||
      rewrittenPathname === '/api/auth/logout' ||
      rewrittenPathname === '/api/auth/me' ||
      rewrittenPathname === '/api/tenant/bootstrap' ||
      rewrittenPathname === '/api/public/card' ||
      rewrittenPathname.startsWith('/uploads/') ||
      !isApi;

    if ((row.t_status !== 'ACTIVE' || row.t_couple_paused === 1) && !isAdminExemptRoute) {
      const isPending = row.t_status === 'PENDING';
      const isPaused = row.t_status === 'ACTIVE' && row.t_couple_paused === 1;
      if (!((isPending || isPaused) && isPendingCoupleStudioRoute)) {
        sendErrorResponse(
          res,
          isApi,
          403,
          isPending ? 'PENDING_APPROVAL' : isPaused ? 'SITE_PAUSED' : 'TENANT_SUSPENDED',
          isPending
            ? `Wedding link "/t/${resolvedSlug}" is pending admin approval.`
            : isPaused
            ? `Wedding site "/t/${resolvedSlug}" is currently paused by the couple.`
            : `Wedding site "${resolvedSlug}" is currently suspended`,
          { slug: resolvedSlug, status: row.t_status, paused: isPaused },
        );
        return;
      }
    }

    // Enforce max 1-month (30-day) validity for Normal Site plan
    if (row.p_slug === 'normal' && !isAdminExemptRoute) {
      const startIso = (row.t_go_live_at || row.t_created_at || new Date().toISOString()).slice(0, 10);
      const maxEndDt = new Date(startIso + 'T00:00:00Z');
      maxEndDt.setUTCDate(maxEndDt.getUTCDate() + 30);
      const maxEndIso = maxEndDt.toISOString().slice(0, 10);
      const effectiveExpiry =
        row.t_expires_at && row.t_expires_at < maxEndIso ? row.t_expires_at : maxEndIso;
      const todayIso = new Date().toISOString().slice(0, 10);
      const isCoupleManagementRoute =
        rewrittenPathname === '/couple' ||
        rewrittenPathname.startsWith('/couple/') ||
        rewrittenPathname === '/api/couple' ||
        rewrittenPathname.startsWith('/api/couple/') ||
        rewrittenPathname.startsWith('/api/auth/couple/') ||
        rewrittenPathname === '/api/auth/logout' ||
        rewrittenPathname === '/api/auth/me';
      if (todayIso > effectiveExpiry && !isCoupleManagementRoute) {
        sendErrorResponse(
          res,
          isApi,
          403,
          'SITE_EXPIRED',
          `Wedding link "/t/${resolvedSlug}" has expired after its 1-month validity period and is now inactive.`,
          { slug: resolvedSlug, expiredAt: effectiveExpiry },
        );
        return;
      }
    }

    const mapped = mapTenantJoinRow(row);
    req.tenantCtx = {
      ...mapped,
      resolvedVia,
    };
    next();
  };
}
