import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AuthUserDto, TenantBootstrapResponse } from '../../shared/types.js';
import { createApp } from '../src/index.js';
import {
  hashPassword,
  requireRole,
  verifyPassword,
} from '../src/middleware/auth.js';
import {
  createTempTestEnv,
  extractCookiePair,
  rawHttpRequest,
  startTestServer,
  type RunningTestServer,
  type TempTestEnv,
} from './testHelpers.js';

describe('auth & multi-tenant session isolation', () => {
  let env: TempTestEnv;
  let srv: RunningTestServer;

  beforeEach(async () => {
    env = createTempTestEnv(true);
    const now = new Date().toISOString();

    // Create second tenant rohan-priya + its groom user + an inactive user on annu-aman
    env.db
      .prepare(
        `INSERT INTO tenants (
          id, slug, title, groom_name, bride_name, plan_id, status, created_at, updated_at
        ) VALUES ('tenant_rohan_priya', 'rohan-priya', 'Rohan & Priya', 'Rohan', 'Priya', 'plan_all_features', 'ACTIVE', ?, ?)`,
      )
      .run(now, now);

    env.db
      .prepare(
        `INSERT INTO users (
          id, tenant_id, email, name, role, password_hash, is_active, created_at
        ) VALUES
          ('user_rohan_groom', 'tenant_rohan_priya', 'groom@rohan-priya.in', 'Rohan', 'GROOM', ?, 1, ?),
          ('user_annu_inactive', 'tenant_annu_aman', 'inactive@annu-aman.in', 'Inactive User', 'BRIDE', ?, 0, ?)`,
      )
      .run(hashPassword('Couple@1234'), now, hashPassword('Couple@1234'), now);

    const app = createApp({ db: env.db });

    // Mount role-guarded probe endpoints before API 404 for auth tests
    // Note: createApp registers /api 404 after core routes; attach probe app wrapping createApp or mount separately
    // Better: create a minimal probe server on a separate test or verify via /api/auth/me + dedicated express router
    srv = await startTestServer(app);
  });

  afterEach(async () => {
    await srv.close();
    env.cleanup();
  });

  it('hashes and verifies passwords with scryptSync + timingSafeEqual', () => {
    const h1 = hashPassword('Secret@123');
    const h2 = hashPassword('Secret@123');
    expect(h1).not.toBe(h2);
    expect(h1.split(':')).toHaveLength(2);
    expect(verifyPassword('Secret@123', h1)).toBe(true);
    expect(verifyPassword('Wrong@123', h1)).toBe(false);
    expect(verifyPassword('Secret@123', 'badformat')).toBe(false);
    expect(verifyPassword('', h1)).toBe(false);
  });

  it('issues host-only platform cookie, authenticates /api/auth/me, and revokes on logout', async () => {
    const loginRes = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/platform/login',
      headers: { Host: `localhost:${srv.port}` },
      body: { email: 'ADMIN@shaadilink.in', password: 'Admin@1234' },
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.json<{ user: AuthUserDto }>().user.role).toBe(
      'PLATFORM_ADMIN',
    );

    const setCookie = loginRes.setCookies[0] ?? '';
    expect(setCookie).toContain('shaadi_platform_sid=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(setCookie.toLowerCase()).not.toContain('domain=');
    expect(setCookie.toLowerCase()).not.toContain('secure');

    const cookiePair = extractCookiePair(setCookie);

    const meRes = await rawHttpRequest(srv.port, {
      path: '/api/auth/me',
      headers: {
        Host: `localhost:${srv.port}`,
        Cookie: cookiePair,
      },
    });
    expect(meRes.status).toBe(200);
    expect(
      meRes.json<{ platformUser: AuthUserDto | null }>().platformUser?.email,
    ).toBe('admin@shaadilink.in');

    const logoutRes = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/logout',
      headers: {
        Host: `localhost:${srv.port}`,
        Cookie: cookiePair,
      },
      body: { scope: 'PLATFORM' },
    });
    expect(logoutRes.status).toBe(200);

    // Token is deleted from sessions table so reusing cookie yields null
    const afterLogout = await rawHttpRequest(srv.port, {
      path: '/api/auth/me',
      headers: {
        Host: `localhost:${srv.port}`,
        Cookie: cookiePair,
      },
    });
    expect(afterLogout.status).toBe(200);
    expect(
      afterLogout.json<{ platformUser: AuthUserDto | null }>().platformUser,
    ).toBeNull();
  });

  it('isolates couple sessions strictly by tenant and rejects cross-tenant login or cookie reuse', async () => {
    // Logging in on wrong tenant fails
    const wrongTenantLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `rohan-priya.localhost:${srv.port}` },
      body: { email: 'groom@annu-aman.in', password: 'Couple@1234' },
    });
    expect(wrongTenantLogin.status).toBe(401);

    // Inactive user fails
    const inactiveLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
      body: { email: 'inactive@annu-aman.in', password: 'Couple@1234' },
    });
    expect(inactiveLogin.status).toBe(401);

    // Valid login on annu-aman
    const loginRes = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
      body: { email: 'groom@annu-aman.in', password: 'Couple@1234' },
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.json<{ user: AuthUserDto }>().user.role).toBe('GROOM');

    const coupleCookie = extractCookiePair(loginRes.setCookies[0] ?? '');
    expect(coupleCookie).toContain('shaadi_couple_sid=');

    // Valid on annu-aman
    const ownBootstrap = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `annu-aman.localhost:${srv.port}`,
        Cookie: coupleCookie,
      },
    });
    expect(ownBootstrap.status).toBe(200);
    expect(
      ownBootstrap.json<TenantBootstrapResponse>().auth.coupleUser?.email,
    ).toBe('groom@annu-aman.in');

    // Rejected on rohan-priya even when cookie is manually sent (e.g. path-based localhost)
    const crossTenantBootstrap = await rawHttpRequest(srv.port, {
      path: '/api/t/rohan-priya/tenant/bootstrap',
      headers: {
        Host: `localhost:${srv.port}`,
        Cookie: coupleCookie,
      },
    });
    expect(crossTenantBootstrap.status).toBe(200);
    expect(
      crossTenantBootstrap.json<TenantBootstrapResponse>().auth.coupleUser,
    ).toBeNull();
  });

  it('rejects expired sessions and enforces requireRole 401 vs 403', async () => {
    const loginRes = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
      body: { email: 'scanner@annu-aman.in', password: 'Scanner@1234' },
    });
    expect(loginRes.status).toBe(200);
    const scannerCookie = extractCookiePair(loginRes.setCookies[0] ?? '');

    // Expire session directly in DB
    env.db
      .prepare(`UPDATE sessions SET expires_at = '2020-01-01T00:00:00.000Z'`)
      .run();

    const expiredMe = await rawHttpRequest(srv.port, {
      path: '/api/auth/me',
      headers: {
        Host: `annu-aman.localhost:${srv.port}`,
        Cookie: scannerCookie,
      },
    });
    expect(expiredMe.status).toBe(200);
    expect(expiredMe.json<{ coupleUser: AuthUserDto | null }>().coupleUser).toBeNull();
  });

  it('enforces requireRole 401 for unauthenticated and 403 for insufficient role', async () => {
    const express = (await import('express')).default;
    const cookieParser = (await import('cookie-parser')).default;
    const { resolveTenant } = await import('../src/middleware/tenant.js');
    const { attachAuth } = await import('../src/middleware/auth.js');

    const probeApp = express();
    probeApp.use(express.json());
    probeApp.use(cookieParser());
    probeApp.use(resolveTenant(env.db));
    probeApp.use(attachAuth(env.db));
    probeApp.get('/api/probe/admin', requireRole('PLATFORM_ADMIN'), (_req, res) =>
      res.json({ ok: true }),
    );
    probeApp.get('/api/probe/couple', requireRole('GROOM', 'BRIDE'), (_req, res) =>
      res.json({ ok: true }),
    );

    const probeSrv = await startTestServer(probeApp);
    try {
      const anonAdmin = await rawHttpRequest(probeSrv.port, {
        path: '/api/probe/admin',
        headers: { Host: `localhost:${probeSrv.port}` },
      });
      expect(anonAdmin.status).toBe(401);

      const anonCouple = await rawHttpRequest(probeSrv.port, {
        path: '/api/probe/couple',
        headers: { Host: `annu-aman.localhost:${probeSrv.port}` },
      });
      expect(anonCouple.status).toBe(401);

      // Login as SCANNER on main srv (shared DB)
      const scannerLogin = await rawHttpRequest(srv.port, {
        method: 'POST',
        path: '/api/auth/couple/login',
        headers: { Host: `annu-aman.localhost:${srv.port}` },
        body: { email: 'scanner@annu-aman.in', password: 'Scanner@1234' },
      });
      const scannerCookie = extractCookiePair(scannerLogin.setCookies[0] ?? '');

      const scannerOnCouple = await rawHttpRequest(probeSrv.port, {
        path: '/api/probe/couple',
        headers: {
          Host: `annu-aman.localhost:${probeSrv.port}`,
          Cookie: scannerCookie,
        },
      });
      expect(scannerOnCouple.status).toBe(403);
      expect(scannerOnCouple.json<{ error: string }>().error).toBe('FORBIDDEN');

      const scannerOnAdmin = await rawHttpRequest(probeSrv.port, {
        path: '/api/probe/admin',
        headers: {
          Host: `annu-aman.localhost:${probeSrv.port}`,
          Cookie: scannerCookie,
        },
      });
      expect(scannerOnAdmin.status).toBe(403);
    } finally {
      await probeSrv.close();
    }
  });

  it('blocks scanner from couple PII/delete, rejects unsafe URLs, reserved slugs, and SVG uploads', async () => {
    const scannerLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
      body: { email: 'scanner@annu-aman.in', password: 'Scanner@1234' },
    });
    const scannerCookie = extractCookiePair(scannerLogin.setCookies[0] ?? '');

    const scannerGuests = await rawHttpRequest(srv.port, {
      path: '/api/couple/guests',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: scannerCookie },
    });
    expect(scannerGuests.status).toBe(403);

    const scannerDelete = await rawHttpRequest(srv.port, {
      method: 'DELETE',
      path: '/api/couple/media/nonexistent',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: scannerCookie },
    });
    expect(scannerDelete.status).toBe(403);

    const groomLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
      body: { email: 'groom@annu-aman.in', password: 'Couple@1234' },
    });
    const groomCookie = extractCookiePair(groomLogin.setCookies[0] ?? '');

    const xssUrlRes = await rawHttpRequest(srv.port, {
      method: 'PATCH',
      path: '/api/couple/details',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: groomCookie },
      body: { mapUrl: 'javascript:alert(1)' },
    });
    expect(xssUrlRes.status).toBe(400);

    const reservedSlugRes = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/couple/request-slug',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: groomCookie },
      body: { slug: 'admin' },
    });
    expect(reservedSlugRes.status).toBe(400);

    const fd = new FormData();
    fd.append('file', new Blob(['<svg onload="alert(1)"></svg>'], { type: 'image/svg+xml' }), 'evil.svg');
    const svgUploadRes = await fetch(`http://127.0.0.1:${srv.port}/api/t/annu-aman/couple/media/upload`, {
      method: 'POST',
      headers: { Cookie: groomCookie },
      body: fd,
    });
    expect(svgUploadRes.status).toBe(400);
    const svgJson = (await svgUploadRes.json()) as { error: string };
    expect(svgJson.error).toBe('INVALID_FILE_TYPE');
  });

  it('supports couple team management, password updates, and SQLite rate limiting', async () => {
    const groomLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
      body: { email: 'groom@annu-aman.in', password: 'Couple@1234' },
    });
    expect(groomLogin.status).toBe(200);
    const groomCookie = extractCookiePair(groomLogin.setCookies[0] ?? '');

    // Add partner login
    const partnerRes = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/couple/team/partner',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: groomCookie },
      body: {
        name: 'Annu Partner',
        email: 'partner@annu-aman.in',
        password: 'Partner@1234',
        role: 'BRIDE',
      },
    });
    expect(partnerRes.status).toBe(201);

    // Reset scanner credentials
    const scannerRes = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/couple/team/scanner-reset',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: groomCookie },
      body: { password: 'NewScanner@1234' },
    });
    expect(scannerRes.status).toBe(200);

    // Verify partner can log in
    const partnerLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
      body: { email: 'partner@annu-aman.in', password: 'Partner@1234' },
    });
    expect(partnerLogin.status).toBe(200);

    // Update groom password
    const pwRes = await rawHttpRequest(srv.port, {
      method: 'PATCH',
      path: '/api/couple/account/password',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: groomCookie },
      body: { currentPassword: 'Couple@1234', newPassword: 'NewCouple@1234' },
    });
    expect(pwRes.status).toBe(200);

    // Trigger SQLite-backed rate limit on repeated failed logins (max 30 per 5 min)
    let hit429 = false;
    for (let i = 0; i < 31; i++) {
      const attempt = await rawHttpRequest(srv.port, {
        method: 'POST',
        path: '/api/auth/couple/login',
        headers: { Host: `annu-aman.localhost:${srv.port}` },
        body: { email: 'groom@annu-aman.in', password: 'WrongPassword' },
      });
      if (attempt.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
    const rateRow = env.db
      .prepare(`SELECT count FROM rate_limits WHERE bucket_key LIKE 'auth_login:%'`)
      .get() as { count: number } | undefined;
    expect(rateRow?.count).toBeGreaterThanOrEqual(30);
  });

  it('prevents photo mixing, link mixing, and tracks per-couple blob storage accounts securely', async () => {
    // 1. Admin configures per-couple storage account email & encrypted token for annu-aman
    const adminLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/platform/login',
      headers: { Host: `localhost:${srv.port}` },
      body: { email: 'admin@shaadilink.in', password: 'Admin@1234' },
    });
    const adminCookie = extractCookiePair(adminLogin.setCookies[0] ?? '');

    const putStorage = await rawHttpRequest(srv.port, {
      method: 'PUT',
      path: '/api/admin/tenants/tenant_annu_aman/storage',
      headers: { Host: `localhost:${srv.port}`, Cookie: adminCookie },
      body: {
        provider: 'CLOUDINARY',
        accountEmail: 'annu.storage@gmail.com',
        storageLink: 'https://cloudinary.com/console/c-annu',
        bucketOrCloud: 'annu-cloud',
        token: 'super-secret-preset-9999',
        notes: 'Free Cloudinary account #1',
      },
    });
    expect(putStorage.status).toBe(200);
    const putBody = putStorage.json<{ storage: any }>();
    expect(putBody.storage.accountEmail).toBe('annu.storage@gmail.com');
    expect(putBody.storage.hasToken).toBe(true);
    expect(putBody.storage.tokenPreview).toBe('••••9999');
    expect(JSON.stringify(putBody)).not.toContain('super-secret-preset-9999');

    const rawRow = env.db
      .prepare(`SELECT encrypted_token FROM tenant_storage_configs WHERE tenant_id = 'tenant_annu_aman'`)
      .get() as { encrypted_token: string };
    expect(rawRow.encrypted_token).not.toContain('super-secret-preset-9999');

    // Reset annu-aman to PLATFORM_DEFAULT so local upload test works without external network
    await rawHttpRequest(srv.port, {
      method: 'PUT',
      path: '/api/admin/tenants/tenant_annu_aman/storage',
      headers: { Host: `localhost:${srv.port}`, Cookie: adminCookie },
      body: {
        provider: 'PLATFORM_DEFAULT',
        accountEmail: 'annu.storage@gmail.com',
        storageLink: 'https://vercel.com/annu-storage',
        clearToken: true,
      },
    });

    // 2. Upload photo as annu-aman -> stored under /uploads/tenants/tenant_annu_aman/...
    const annuLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
      body: { email: 'groom@annu-aman.in', password: 'Couple@1234' },
    });
    const annuCookie = extractCookiePair(annuLogin.setCookies[0] ?? '');

    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    const fd = new FormData();
    fd.append('file', new Blob([pngBytes], { type: 'image/png' }), 'test.png');
    fd.append('bucket', 'MAIN_GALLERY');
    const upRes = await fetch(`http://127.0.0.1:${srv.port}/api/t/annu-aman/couple/media/upload`, {
      method: 'POST',
      headers: { Cookie: annuCookie },
      body: fd,
    });
    expect(upRes.status).toBe(201);
    const upJson = (await upRes.json()) as { id: string; storageKey: string; url: string };
    expect(upJson.storageKey.startsWith('tenants/tenant_annu_aman/')).toBe(true);
    expect(upJson.url.startsWith('/uploads/tenants/tenant_annu_aman/')).toBe(true);

    // 3. Tenant B (rohan-priya) cannot fetch annu-aman's /uploads/tenants/tenant_annu_aman/... URL
    const crossFetch = await rawHttpRequest(srv.port, {
      path: upJson.url,
      headers: { Host: `rohan-priya.localhost:${srv.port}` },
    });
    expect(crossFetch.status).toBe(403);

    // 4. Tenant B cannot link annu-aman's image URL or mediaId or family_members.id
    const rohanLogin = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/auth/couple/login',
      headers: { Host: `rohan-priya.localhost:${srv.port}` },
      body: { email: 'groom@rohan-priya.in', password: 'Couple@1234' },
    });
    const rohanCookie = extractCookiePair(rohanLogin.setCookies[0] ?? '');

    const crossHero = await rawHttpRequest(srv.port, {
      method: 'PATCH',
      path: '/api/couple/details',
      headers: { Host: `rohan-priya.localhost:${srv.port}`, Cookie: rohanCookie },
      body: { heroImageUrl: upJson.url },
    });
    expect(crossHero.status).toBe(403);

    const crossFamMedia = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/couple/family',
      headers: { Host: `rohan-priya.localhost:${srv.port}`, Cookie: rohanCookie },
      body: {
        side: 'GROOM',
        name: 'Spoof Member',
        photoMediaId: upJson.id,
      },
    });
    expect(crossFamMedia.status).toBe(403);

    // 5. Link mixing prevention: Tenant B cannot claim annu-aman's pending requested_slug or reserved domain
    const reqSlugA = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/couple/request-slug',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: annuCookie },
      body: { slug: 'royal-baman-2027' },
    });
    expect(reqSlugA.status).toBe(200);

    const reqSlugB = await rawHttpRequest(srv.port, {
      method: 'POST',
      path: '/api/couple/request-slug',
      headers: { Host: `rohan-priya.localhost:${srv.port}`, Cookie: rohanCookie },
      body: { slug: 'ROYAL-BAMAN-2027' },
    });
    expect(reqSlugB.status).toBe(409);

    const reservedDomain = await rawHttpRequest(srv.port, {
      method: 'PATCH',
      path: '/api/couple/details',
      headers: { Host: `rohan-priya.localhost:${srv.port}`, Cookie: rohanCookie },
      body: { customDomain: 'wedding.com' },
    });
    expect(reservedDomain.status).toBe(400);

    // 6. Schedule & go-live window updates by couple and admin
    const coupleGoLive = await rawHttpRequest(srv.port, {
      method: 'PATCH',
      path: '/api/couple/details',
      headers: { Host: `annu-aman.localhost:${srv.port}`, Cookie: annuCookie },
      body: { goLiveAt: '2027-01-10' },
    });
    expect(coupleGoLive.status).toBe(200);

    const adminSched = await rawHttpRequest(srv.port, {
      method: 'PATCH',
      path: '/api/admin/tenants/tenant_annu_aman/schedule',
      headers: { Host: `localhost:${srv.port}`, Cookie: adminCookie },
      body: { goLiveAt: '2027-01-10', expiresAt: '2027-04-10' },
    });
    expect(adminSched.status).toBe(200);
    expect(adminSched.json<{ goLiveAt: string; expiresAt: string }>().expiresAt).toBe('2027-04-10');
  });
});
