import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/index.js';
import {
  createTempTestEnv,
  rawHttpRequest,
  startTestServer,
  type RunningTestServer,
  type TempTestEnv,
} from './testHelpers.js';

describe('SPA shell, OG metadata injection & API 404 guard', () => {
  let env: TempTestEnv;
  let srv: RunningTestServer;

  beforeEach(async () => {
    env = createTempTestEnv(true);
    const now = new Date().toISOString();

    // Tenant with XSS chars in title & subtitle + suspended tenant
    env.db
      .prepare(
        `INSERT INTO tenants (
          id, slug, title, groom_name, bride_name, hero_subtitle, plan_id, status, created_at, updated_at
        ) VALUES
          ('tenant_xss', 'xss-couple', 'A & B <script>alert(1)</script>', 'Rohan"', 'Priya''s', 'Live <img src=x>', 'plan_all_features', 'ACTIVE', ?, ?),
          ('tenant_susp', 'susp-couple', 'Paused', 'C', 'D', '', 'plan_normal', 'SUSPENDED', ?, ?)`,
      )
      .run(now, now, now, now);

    // Create a temp client dist dir with index.html and static asset to verify static + fallback
    const distDir = path.join(env.tmpDir, 'dist-client');
    fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
    fs.writeFileSync(
      path.join(distDir, 'index.html'),
      `<!doctype html><html><head><title>ShaadiLink</title><meta property="og:title" content="ShaadiLink" /></head><body><div id="root"></div></body></html>`,
    );
    fs.writeFileSync(
      path.join(distDir, 'assets', 'app.js'),
      'console.log("shaadilink");',
    );

    const app = createApp({ db: env.db, clientDistDir: distDir });
    srv = await startTestServer(app);
  });

  afterEach(async () => {
    await srv.close();
    env.cleanup();
  });

  it('serves static assets and injects escaped dynamic OG tags for subdomain and /t/:slug pages', async () => {
    const assetRes = await rawHttpRequest(srv.port, {
      path: '/assets/app.js',
      headers: { Host: `nobody.localhost:${srv.port}` },
    });
    expect(assetRes.status).toBe(200);
    expect(assetRes.text).toContain('shaadilink');

    const subPage = await rawHttpRequest(srv.port, {
      path: '/',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
    });
    expect(subPage.status).toBe(200);
    expect(subPage.headers['content-type']).toContain('text/html');
    expect(subPage.text).toContain('<title>Annu &amp; Aman — Shubh Vivah | ShaadiLink</title>');
    expect(subPage.text).toContain('property="og:title" content="Annu &amp; Aman — Shubh Vivah"');

    const pathPage = await rawHttpRequest(srv.port, {
      path: '/t/xss-couple/galleries',
      headers: { Host: `localhost:${srv.port}` },
    });
    expect(pathPage.status).toBe(200);
    expect(pathPage.text).not.toContain('<script>alert(1)</script>');
    expect(pathPage.text).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(pathPage.text).toContain('&lt;img src=x&gt;');
  });

  it('returns JSON 404 on unknown /api/* routes and HTML 404/403 on unknown/suspended tenant pages', async () => {
    const api404 = await rawHttpRequest(srv.port, {
      path: '/api/nonexistent-endpoint',
      headers: { Host: `annu-aman.localhost:${srv.port}` },
    });
    expect(api404.status).toBe(404);
    expect(api404.headers['content-type']).toContain('application/json');
    expect(api404.json<{ error: string }>().error).toBe('API_NOT_FOUND');

    const unknownPage = await rawHttpRequest(srv.port, {
      path: '/',
      headers: { Host: `unknown-wedding.localhost:${srv.port}` },
    });
    expect(unknownPage.status).toBe(404);
    expect(unknownPage.headers['content-type']).toContain('text/html');

    const suspendedPage = await rawHttpRequest(srv.port, {
      path: '/t/susp-couple',
      headers: { Host: `localhost:${srv.port}` },
    });
    expect(suspendedPage.status).toBe(403);
    expect(suspendedPage.headers['content-type']).toContain('text/html');
  });
});
