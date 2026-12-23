import net from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TenantBootstrapResponse } from '../../shared/types.js';
import { createApp } from '../src/index.js';
import {
  createTempTestEnv,
  rawHttpRequest,
  startTestServer,
  type RunningTestServer,
  type TempTestEnv,
} from './testHelpers.js';

describe('tenant resolution middleware', () => {
  let env: TempTestEnv;
  let srv: RunningTestServer;

  beforeEach(async () => {
    delete process.env.APP_BASE_DOMAIN;
    delete process.env.TRUST_PROXY;
    env = createTempTestEnv(true);

    // Insert a second tenant (suspended) for status/isolation tests
    const now = new Date().toISOString();
    env.db
      .prepare(
        `INSERT INTO tenants (
          id, slug, title, groom_name, bride_name, plan_id, status, created_at, updated_at
        ) VALUES ('tenant_suspended', 'suspended-wed', 'Suspended Wedding', 'A', 'B', 'plan_normal', 'SUSPENDED', ?, ?)`,
      )
      .run(now, now);

    const app = createApp({ db: env.db });
    srv = await startTestServer(app);
  });

  afterEach(async () => {
    delete process.env.APP_BASE_DOMAIN;
    delete process.env.TRUST_PROXY;
    await srv.close();
    env.cleanup();
  });

  it('resolves PLATFORM mode on apex hosts and reserved subdomains', async () => {
    for (const host of [
      `localhost:${srv.port}`,
      `127.0.0.1:${srv.port}`,
      'wedding.com',
      'www.wedding.com',
      'admin.wedding.com',
      'api.wedding.com',
      'app.wedding.com',
      'static.localhost:3000',
      'assets.localhost:3000',
    ]) {
      const res = await rawHttpRequest(srv.port, {
        path: '/api/tenant/bootstrap',
        headers: { Host: host },
      });
      expect(res.status).toBe(200);
      const body = res.json<TenantBootstrapResponse>();
      expect(body.mode).toBe('PLATFORM');
      expect(body.tenant).toBeNull();
    }
  });

  it('resolves tenant via <slug>.localhost and <slug>.<APP_BASE_DOMAIN>', async () => {
    process.env.APP_BASE_DOMAIN = 'shaadi.example.co.in';

    const r1 = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
    });
    expect(r1.status).toBe(200);
    expect(r1.json<TenantBootstrapResponse>().mode).toBe('TENANT');
    expect(r1.json<TenantBootstrapResponse>().tenant?.slug).toBe('annu-aman');

    const r2 = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: 'annu-aman.shaadi.example.co.in:8443' },
    });
    expect(r2.status).toBe(200);
    expect(r2.json<TenantBootstrapResponse>().tenant?.slug).toBe('annu-aman');

    // Apex of multi-label base domain stays PLATFORM
    const r3 = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: 'shaadi.example.co.in' },
    });
    expect(r3.status).toBe(200);
    expect(r3.json<TenantBootstrapResponse>().mode).toBe('PLATFORM');
  });

  it('supports X-Forwarded-Host on loopback and /api/t/:slug rewrite', async () => {
    const rFwd = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `127.0.0.1:${srv.port}`,
        'X-Forwarded-Host': 'annu-aman.wedding.com',
      },
    });
    expect(rFwd.status).toBe(200);
    expect(rFwd.json<TenantBootstrapResponse>().tenant?.slug).toBe('annu-aman');

    const rPath = await rawHttpRequest(srv.port, {
      path: '/api/t/annu-aman/tenant/bootstrap?via=path',
      headers: { Host: `localhost:${srv.port}` },
    });
    expect(rPath.status).toBe(200);
    expect(rPath.json<TenantBootstrapResponse>().tenant?.slug).toBe('annu-aman');
  });

  it('rejects conflicting host and path slugs with 400 TENANT_MISMATCH', async () => {
    const res = await rawHttpRequest(srv.port, {
      path: '/api/t/suspended-wed/tenant/bootstrap',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
    });
    expect(res.status).toBe(400);
    expect(res.json<{ error: string }>().error).toBe('TENANT_MISMATCH');
  });

  it('uses X-Tenant-Slug strictly when hostSlug and pathSlug are absent', async () => {
    const rHeader = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `127.0.0.1:${srv.port}`,
        'X-Tenant-Slug': 'annu-aman',
      },
    });
    expect(rHeader.status).toBe(200);
    expect(rHeader.json<TenantBootstrapResponse>().tenant?.slug).toBe('annu-aman');

    // Cannot override an existing host subdomain
    const rNoOverride = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `annu-aman.localhost:${srv.port}`,
        'X-Tenant-Slug': 'suspended-wed',
      },
    });
    expect(rNoOverride.status).toBe(200);
    expect(rNoOverride.json<TenantBootstrapResponse>().tenant?.slug).toBe(
      'annu-aman',
    );
  });

  it('returns 404 TENANT_NOT_FOUND for unknown/multi-label hosts and 403 TENANT_SUSPENDED for suspended tenants', async () => {
    const rUnknown = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: `nobody.localhost:${srv.port}` },
    });
    expect(rUnknown.status).toBe(404);
    expect(rUnknown.json<{ error: string }>().error).toBe('TENANT_NOT_FOUND');

    const rMultiLabel = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: 'foo.bar.localhost:3000' },
    });
    expect(rMultiLabel.status).toBe(404);
    expect(rMultiLabel.json<{ error: string }>().error).toBe('TENANT_NOT_FOUND');

    const rSuspended = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: `suspended-wed.localhost:${srv.port}` },
    });
    expect(rSuspended.status).toBe(403);
    expect(rSuspended.json<{ error: string }>().error).toBe('TENANT_SUSPENDED');

    // /api/health remains exempt even on unknown/suspended hosts
    const rHealth = await rawHttpRequest(srv.port, {
      path: '/api/health',
      headers: { Host: 'nobody.localhost:3000' },
    });
    expect(rHealth.status).toBe(200);
    const healthJson = rHealth.json<{ ok: boolean; db: string; tenants: number }>();
    expect(healthJson.ok).toBe(true);
    expect(healthJson.db).toBe('ok');
    expect(typeof healthJson.tenants).toBe('number');
  });

  it('normalizes trailing dots before and after :port on Host, X-Forwarded-Host, and IPv6 bracketed hosts', async () => {
    const rDotAfterPort = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: 'Annu-Aman.LOCALHOST:3000.' },
    });
    expect(rDotAfterPort.status).toBe(200);
    expect(rDotAfterPort.json<TenantBootstrapResponse>().mode).toBe('TENANT');
    expect(rDotAfterPort.json<TenantBootstrapResponse>().tenant?.slug).toBe(
      'annu-aman',
    );

    const rDotBeforeAndAfterPort = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: 'Annu-Aman.LOCALHOST.:3000.' },
    });
    expect(rDotBeforeAndAfterPort.status).toBe(200);
    expect(
      rDotBeforeAndAfterPort.json<TenantBootstrapResponse>().tenant?.slug,
    ).toBe('annu-aman');

    const rMismatch = await rawHttpRequest(srv.port, {
      path: '/api/t/rohan-priya/tenant/bootstrap',
      headers: { Host: 'Annu-Aman.LOCALHOST:3000.' },
    });
    expect(rMismatch.status).toBe(400);
    expect(rMismatch.json<{ error: string }>().error).toBe('TENANT_MISMATCH');

    const rPageMismatch = await rawHttpRequest(srv.port, {
      path: '/t/rohan-priya',
      headers: { Host: 'Annu-Aman.LOCALHOST:3000.' },
    });
    expect(rPageMismatch.status).toBe(400);
    expect(rPageMismatch.text).toContain('TENANT MISMATCH');

    const rForwardedDot = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `127.0.0.1:${srv.port}`,
        'X-Forwarded-Host': 'Annu-Aman.LOCALHOST:3000.',
      },
    });
    expect(rForwardedDot.status).toBe(200);
    expect(rForwardedDot.json<TenantBootstrapResponse>().mode).toBe('TENANT');
    expect(rForwardedDot.json<TenantBootstrapResponse>().tenant?.slug).toBe(
      'annu-aman',
    );

    const rIpv6Dot = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: '[::1]:3000.' },
    });
    expect(rIpv6Dot.status).toBe(200);
    expect(rIpv6Dot.json<TenantBootstrapResponse>().mode).toBe('PLATFORM');
    expect(rIpv6Dot.json<TenantBootstrapResponse>().tenant).toBeNull();

    const rIpv6ForwardedDot = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `127.0.0.1:${srv.port}`,
        'X-Forwarded-Host': '[::1].:3000.',
      },
    });
    expect(rIpv6ForwardedDot.status).toBe(200);
    expect(rIpv6ForwardedDot.json<TenantBootstrapResponse>().mode).toBe('PLATFORM');
    expect(rIpv6ForwardedDot.json<TenantBootstrapResponse>().tenant).toBeNull();
  });

  it('rejects conflicting duplicate X-Tenant-Slug headers and resolves identical duplicates over real TCP/HTTP', async () => {
    const sendRawTcp = (rawRequest: string): Promise<{ status: number; body: string }> =>
      new Promise((resolve, reject) => {
        const socket = net.createConnection(
          { host: '127.0.0.1', port: srv.port },
          () => {
            socket.write(rawRequest);
          },
        );
        const chunks: Buffer[] = [];
        socket.on('data', (chunk) => chunks.push(chunk));
        socket.on('error', reject);
        socket.on('end', () => {
          const rawResp = Buffer.concat(chunks).toString('utf8');
          const [head, ...rest] = rawResp.split('\r\n\r\n');
          const statusLine = head.split('\r\n')[0] ?? '';
          const status = Number(statusLine.split(' ')[1] ?? '0');
          resolve({ status, body: rest.join('\r\n\r\n') });
        });
      });

    // Conflicting duplicate X-Tenant-Slug headers over TCP (API -> 400 JSON)
    const rConflictApi = await sendRawTcp(
      `GET /api/tenant/bootstrap HTTP/1.1\r\nHost: 127.0.0.1:${srv.port}\r\nX-Tenant-Slug: annu-aman\r\nX-Tenant-Slug: rohan-priya\r\nConnection: close\r\n\r\n`,
    );
    expect(rConflictApi.status).toBe(400);
    expect(
      (JSON.parse(rConflictApi.body) as { error: string; message: string }).error,
    ).toBe('TENANT_MISMATCH');

    // Conflicting duplicate X-Tenant-Slug headers via node:http array -> 400 JSON
    const rConflictHttp = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `127.0.0.1:${srv.port}`,
        'X-Tenant-Slug': ['annu-aman', 'rohan-priya'],
      },
    });
    expect(rConflictHttp.status).toBe(400);
    expect(rConflictHttp.json<{ error: string }>().error).toBe('TENANT_MISMATCH');

    // Conflicting duplicate X-Tenant-Slug headers over TCP (Page -> 400 HTML)
    const rConflictPage = await sendRawTcp(
      `GET / HTTP/1.1\r\nHost: 127.0.0.1:${srv.port}\r\nX-Tenant-Slug: annu-aman\r\nX-Tenant-Slug: rohan-priya\r\nConnection: close\r\n\r\n`,
    );
    expect(rConflictPage.status).toBe(400);
    expect(rConflictPage.body).toContain('TENANT MISMATCH');

    // Identical duplicate X-Tenant-Slug headers over TCP -> 200 annu-aman
    const rIdenticalTcp = await sendRawTcp(
      `GET /api/tenant/bootstrap HTTP/1.1\r\nHost: 127.0.0.1:${srv.port}\r\nX-Tenant-Slug: annu-aman\r\nX-Tenant-Slug: Annu-Aman\r\nConnection: close\r\n\r\n`,
    );
    expect(rIdenticalTcp.status).toBe(200);
    expect(
      (JSON.parse(rIdenticalTcp.body) as TenantBootstrapResponse).tenant?.slug,
    ).toBe('annu-aman');

    // Identical duplicate X-Tenant-Slug headers via node:http array -> 200 annu-aman
    const rIdenticalHttp = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `127.0.0.1:${srv.port}`,
        'X-Tenant-Slug': ['annu-aman', 'annu-aman'],
      },
    });
    expect(rIdenticalHttp.status).toBe(200);
    expect(rIdenticalHttp.json<TenantBootstrapResponse>().tenant?.slug).toBe(
      'annu-aman',
    );

    // Empty and whitespace-only comma segments are ignored safely
    const rWhitespaceOnly = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `127.0.0.1:${srv.port}`,
        'X-Tenant-Slug': ' ,  , ',
      },
    });
    expect(rWhitespaceOnly.status).toBe(200);
    expect(rWhitespaceOnly.json<TenantBootstrapResponse>().mode).toBe('PLATFORM');

    const rEmptyWithSlug = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: {
        Host: `127.0.0.1:${srv.port}`,
        'X-Tenant-Slug': [' , ', 'Annu-Aman , '],
      },
    });
    expect(rEmptyWithSlug.status).toBe(200);
    expect(rEmptyWithSlug.json<TenantBootstrapResponse>().tenant?.slug).toBe(
      'annu-aman',
    );
  });

  it('resolves tenant via custom_domain Host header', async () => {
    env.db
      .prepare(`UPDATE tenants SET custom_domain = 'wedding.custom.org' WHERE id = 'tenant_annu_aman'`)
      .run();

    const res = await rawHttpRequest(srv.port, {
      path: '/api/tenant/bootstrap',
      headers: { Host: 'wedding.custom.org' },
    });
    expect(res.status).toBe(200);
    const body = res.json<TenantBootstrapResponse>();
    expect(body.mode).toBe('TENANT');
    expect(body.tenant?.slug).toBe('annu-aman');
    expect(body.tenant?.customDomain).toBe('wedding.custom.org');
  });

  it('expires Normal Site links after 1 month (30 days) while All Features stays never-ending', async () => {
    const oldDate = '2025-01-01';
    const now = new Date().toISOString();
    env.db
      .prepare(
        `INSERT INTO tenants (
          id, slug, title, groom_name, bride_name, plan_id, go_live_at, status, created_at, updated_at
        ) VALUES ('tenant_expired_normal', 'old-normal', 'Old Normal', 'A', 'B', 'plan_normal', ?, 'ACTIVE', ?, ?)`,
      )
      .run(oldDate, now, now);

    const expiredRes = await rawHttpRequest(srv.port, {
      path: '/api/public/card',
      headers: { Host: 'old-normal.wedding.com' },
    });
    expect(expiredRes.status).toBe(403);
    expect(expiredRes.json<{ error: string }>().error).toBe('SITE_EXPIRED');

    // All Features site with old go_live_at remains active (never-ending)
    env.db
      .prepare(`UPDATE tenants SET go_live_at = ? WHERE id = 'tenant_annu_aman'`)
      .run(oldDate);
    const lifetimeRes = await rawHttpRequest(srv.port, {
      path: '/api/public/card',
      headers: { Host: 'annu-aman.wedding.com' },
    });
    expect(lifetimeRes.status).toBe(200);
  });
});
