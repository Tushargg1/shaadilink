import cookieParser from 'cookie-parser';
import express from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlanFeatureSet } from '../../shared/types.js';
import { createSession, guestCookieName } from '../src/middleware/auth.js';
import { requireFeature, requireSectionAccess } from '../src/middleware/gating.js';
import { resolveTenant } from '../src/middleware/tenant.js';
import { attachAuth } from '../src/middleware/auth.js';
import { resolveFeature } from '../src/services/featureResolver.js';
import {
  createTempTestEnv,
  rawHttpRequest,
  startTestServer,
  type TempTestEnv,
} from './testHelpers.js';

const BASE_PLAN: PlanFeatureSet = {
  extra_festivals: true,
  family_details: true,
  prewedding_gallery: false,
  live_updates: false,
  guest_gating: true,
  main_gallery: true,
  visitor_gallery: false,
  rsvp_passes: true,
};

describe('two-layer feature resolver & gating middleware', () => {
  let env: TempTestEnv | null = null;

  afterEach(() => {
    env?.cleanup();
    env = null;
  });

  it('computes the full truth table for planAllowed, adminOverride, and coupleEnabled', () => {
    // 1. Plan true, no override, couple true -> ENABLED
    expect(resolveFeature('main_gallery', BASE_PLAN, {}, {})).toMatchObject({
      planAllowed: true,
      adminOverride: null,
      permittedByPlatform: true,
      coupleEnabled: true,
      effectiveEnabled: true,
      reason: 'ENABLED',
    });

    // 2. Plan false, no override, couple true -> PLAN_EXCLUDED
    expect(resolveFeature('live_updates', BASE_PLAN, {}, { live_updates: true })).toMatchObject({
      planAllowed: false,
      adminOverride: null,
      permittedByPlatform: false,
      coupleEnabled: true,
      effectiveEnabled: false,
      reason: 'PLAN_EXCLUDED',
    });

    // 3. Plan false, adminOverride true, couple true -> ENABLED
    expect(
      resolveFeature('live_updates', BASE_PLAN, { live_updates: true }, { live_updates: true }),
    ).toMatchObject({
      planAllowed: false,
      adminOverride: true,
      permittedByPlatform: true,
      coupleEnabled: true,
      effectiveEnabled: true,
      reason: 'ENABLED',
    });

    // 4. Plan true, adminOverride false, couple true -> PLAN_EXCLUDED
    expect(
      resolveFeature('main_gallery', BASE_PLAN, { main_gallery: false }, { main_gallery: true }),
    ).toMatchObject({
      planAllowed: true,
      adminOverride: false,
      permittedByPlatform: false,
      coupleEnabled: true,
      effectiveEnabled: false,
      reason: 'PLAN_EXCLUDED',
    });

    // 5. Plan true, no override, couple false -> COUPLE_DISABLED
    expect(
      resolveFeature('main_gallery', BASE_PLAN, {}, { main_gallery: false }),
    ).toMatchObject({
      planAllowed: true,
      adminOverride: null,
      permittedByPlatform: true,
      coupleEnabled: false,
      effectiveEnabled: false,
      reason: 'COUPLE_DISABLED',
    });
  });

  it('enforces requireFeature and requireSectionAccess in Express pipeline', async () => {
    env = createTempTestEnv(true);
    const now = new Date().toISOString();

    // Normal tenant with all add-on features excluded by plan, plus All-Features tenant with main_gallery toggled off by couple
    env.db
      .prepare(
        `INSERT INTO tenants (
          id, slug, title, groom_name, bride_name, plan_id,
          admin_feature_overrides_json, couple_feature_toggles_json, status, created_at, updated_at
        ) VALUES (
          'tenant_essential', 'essential-pair', 'Essential Pair', 'A', 'B', 'plan_normal',
          '{}', '{}', 'ACTIVE', ?, ?
        ), (
          'tenant_couple_off', 'couple-off-pair', 'Couple Off Pair', 'C', 'D', 'plan_all_features',
          '{}', '{"main_gallery": false}', 'ACTIVE', ?, ?
        )`,
      )
      .run(now, now, now, now);

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(resolveTenant(env.db));
    app.use(attachAuth(env.db));

    app.get('/api/test/live', requireFeature('live_updates'), (_req, res) =>
      res.json({ ok: true }),
    );
    app.get('/api/test/main-gallery', requireFeature('main_gallery'), (_req, res) =>
      res.json({ ok: true }),
    );
    app.get(
      '/api/test/gated-gallery',
      requireFeature('main_gallery'),
      requireSectionAccess('mainGallery'),
      (_req, res) => res.json({ ok: true }),
    );

    const srv = await startTestServer(app);
    try {
      // Plan excluded -> 403 FEATURE_EXCLUDED_BY_PLAN
      const rPlanExcluded = await rawHttpRequest(srv.port, {
        path: '/api/test/live',
        headers: { Host: `essential-pair.localhost:${srv.port}` },
      });
      expect(rPlanExcluded.status).toBe(403);
      expect(rPlanExcluded.json<{ error: string; reason: string }>()).toMatchObject({
        error: 'FEATURE_EXCLUDED_BY_PLAN',
        reason: 'PLAN_EXCLUDED',
      });

      // Couple disabled on All-Features plan -> 403 FEATURE_DISABLED
      const rCoupleDisabled = await rawHttpRequest(srv.port, {
        path: '/api/test/main-gallery',
        headers: { Host: `couple-off-pair.localhost:${srv.port}` },
      });
      expect(rCoupleDisabled.status).toBe(403);
      expect(rCoupleDisabled.json<{ error: string; reason: string }>()).toMatchObject({
        error: 'FEATURE_DISABLED',
        reason: 'COUPLE_DISABLED',
      });

      // Gated section on annu-aman: anonymous -> 401 GUEST_AUTH_REQUIRED
      const rAnonGated = await rawHttpRequest(srv.port, {
        path: '/api/test/gated-gallery',
        headers: { Host: `annu-aman.localhost:${srv.port}` },
      });
      expect(rAnonGated.status).toBe(401);
      expect(rAnonGated.json<{ error: string }>().error).toBe('GUEST_AUTH_REQUIRED');

      // Scanner user on gated section -> 403 FORBIDDEN
      const scannerSess = createSession(env.db, {
        scope: 'COUPLE',
        tenantId: 'tenant_annu_aman',
        userId: 'user_annu_scanner',
        guestId: null,
        role: 'SCANNER',
      });
      const rScannerGated = await rawHttpRequest(srv.port, {
        path: '/api/test/gated-gallery',
        headers: {
          Host: `annu-aman.localhost:${srv.port}`,
          Cookie: `shaadi_couple_sid=${scannerSess.rawToken}`,
        },
      });
      expect(rScannerGated.status).toBe(403);

      // Approved guest on gated section -> 200 ok
      const guestSess = createSession(env.db, {
        scope: 'GUEST',
        tenantId: 'tenant_annu_aman',
        userId: null,
        guestId: 'guest_annu_1',
        role: 'GUEST',
      });
      const rGuestGated = await rawHttpRequest(srv.port, {
        path: '/api/test/gated-gallery',
        headers: {
          Host: `annu-aman.localhost:${srv.port}`,
          Cookie: `${guestCookieName('annu-aman')}=${guestSess.rawToken}`,
        },
      });
      expect(rGuestGated.status).toBe(200);
      expect(rGuestGated.json<{ ok: boolean }>().ok).toBe(true);
    } finally {
      await srv.close();
    }
  });
});
