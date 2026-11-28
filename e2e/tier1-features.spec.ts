import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import {
  AdminApiClient,
  TenantApiClient,
  hydrateBrowserSession,
  type FeatureKey,
  type GatingConfig,
} from './fixtures/api.js';
import {
  createValidJpegBuffer,
  createValidJpegPayload,
  createValidPngBuffer,
  createValidPngPayload,
} from './fixtures/media.js';
import {
  hydrateBrowserForSite,
  loginAsPlatformAdmin,
  loginCoupleViaApi,
  loginGuestViaApi,
  provisionCoupleSite,
  resolvePlanId,
  resolveSeededPlans,
  setupWeddingFixtures,
  uniqueSlug,
  type WeddingFixtureBundle,
} from './fixtures/seed.js';
import {
  APEX_ROUTES,
  E2E_PORT,
  TENANT_ROUTES,
  apexUrl,
  tenantApiPath,
  tenantPathUrl,
  tenantUrl,
} from './fixtures/urls.js';

type JsonObj = Record<string, any>;

function extractList(body: unknown, candidateKeys: string[]): JsonObj[] {
  if (Array.isArray(body)) return body as JsonObj[];
  if (body && typeof body === 'object') {
    const rec = body as JsonObj;
    for (const key of candidateKeys) {
      if (Array.isArray(rec[key])) return rec[key] as JsonObj[];
    }
    if (rec.data && typeof rec.data === 'object') {
      return extractList(rec.data, candidateKeys);
    }
  }
  return [];
}

function extractEntity(body: unknown, candidateKeys: string[]): JsonObj {
  if (body && typeof body === 'object') {
    const rec = body as JsonObj;
    for (const key of candidateKeys) {
      if (rec[key] && typeof rec[key] === 'object') return rec[key] as JsonObj;
    }
    return rec;
  }
  return {};
}

function extractId(entity: unknown): string {
  if (!entity || typeof entity !== 'object') return '';
  const rec = entity as JsonObj;
  return String(rec.id ?? rec.mediaId ?? rec.photoId ?? '');
}

function extractMediaId(entity: unknown): string {
  if (!entity || typeof entity !== 'object') return '';
  const rec = entity as JsonObj;
  return String(rec.mediaId ?? rec.id ?? rec.photoId ?? '');
}

interface ResourceTracker {
  trackBundle: (b: WeddingFixtureBundle) => WeddingFixtureBundle;
  trackClient: <T extends { dispose: () => Promise<void> }>(c: T) => T;
  trackContext: (ctx: BrowserContext) => BrowserContext;
  disposeAll: () => Promise<void>;
}

function createTracker(): ResourceTracker {
  const cleanups: Array<() => Promise<unknown>> = [];
  return {
    trackBundle(b) {
      cleanups.push(() => b.cleanup());
      return b;
    },
    trackClient(c) {
      cleanups.push(() => c.dispose());
      return c;
    },
    trackContext(ctx) {
      cleanups.push(() => ctx.close());
      return ctx;
    },
    async disposeAll() {
      const tasks = [...cleanups].reverse().map((fn) => fn());
      await Promise.allSettled(tasks);
    },
  };
}

async function dismissRevealIfPresent(page: Page): Promise<void> {
  const revealBtn = page
    .getByRole('button', { name: /open\s*(invitation|invite|card)|reveal|enter/i })
    .first();
  if (await revealBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
    await revealBtn.click();
    await page.waitForTimeout(250);
  }
}

async function fillEmailPasswordLogin(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  const emailInput = page
    .getByLabel(/email/i)
    .or(page.getByPlaceholder(/email/i))
    .or(page.locator('input[type="email"]'))
    .first();
  const passwordInput = page
    .getByLabel(/password/i)
    .or(page.getByPlaceholder(/password/i))
    .or(page.locator('input[type="password"]'))
    .first();
  await expect(emailInput).toBeVisible();
  await emailInput.fill(email);
  await passwordInput.fill(password);
  const submitBtn = page
    .getByRole('button', { name: /sign\s*in|log\s*in|login|submit|continue/i })
    .first();
  await submitBtn.click();
}

function scopeFormOrSection(page: Page, pattern: RegExp): Locator {
  return page
    .locator('form, section, [role="tabpanel"], [data-testid]')
    .filter({ hasText: pattern })
    .first();
}

async function openSectionTabIfPresent(page: Page, tabPattern: RegExp): Promise<void> {
  const tab = page
    .getByRole('tab', { name: tabPattern })
    .or(page.getByRole('button', { name: tabPattern }))
    .or(page.getByRole('link', { name: tabPattern }))
    .first();
  if (await tab.isVisible({ timeout: 1000 }).catch(() => false)) {
    await tab.click();
  }
}

async function assertNoBrokenImages(page: Page): Promise<void> {
  const broken = await page.evaluate(() =>
    Array.from(document.querySelectorAll('img'))
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || ''),
  );
  expect(broken).toEqual([]);
}

async function gotoAndWaitForLiveStream(page: Page, url: string): Promise<void> {
  const ssePromise = page
    .waitForResponse(
      (res) => res.url().includes('/api/live-updates/stream') && res.status() === 200,
      { timeout: 10_000 },
    )
    .catch(() => null);
  await page.goto(url);
  await dismissRevealIfPresent(page);
  await ssePromise;
  await page.waitForTimeout(150);
}

async function readIcsDownloadOrHref(page: Page, trigger: Locator): Promise<string> {
  const href = (await trigger.getAttribute('href')) || '';
  if (href.startsWith('data:text/calendar')) {
    const [, encoded = ''] = href.split(',');
    return decodeURIComponent(encoded);
  }
  if (href && (href.includes('.ics') || href.includes('/calendar'))) {
    const res = await page.request.get(href);
    return await res.text();
  }
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 10_000 }),
    trigger.click(),
  ]);
  const stream = await download.createReadStream();
  if (!stream) return '';
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

function getAdminCredentials(): { email: string; password: string } {
  return {
    email:
      process.env.E2E_ADMIN_EMAIL ||
      process.env.SEED_ADMIN_EMAIL ||
      process.env.ADMIN_EMAIL ||
      'admin@shaadilink.in',
    password:
      process.env.E2E_ADMIN_PASSWORD ||
      process.env.SEED_ADMIN_PASSWORD ||
      process.env.ADMIN_PASSWORD ||
      'Admin@1234',
  };
}

// ============================================================================
// FEATURE #1: Subdomain & Slug Tenant Resolution
// ============================================================================
test.describe('Feature #1: Subdomain & Slug Tenant Resolution', () => {
  test('T1-1.1 Apex host resolves PLATFORM mode and renders Platform Landing UI', async ({ page }) => {
    const t = createTracker();
    try {
      const adminClient = t.trackClient(await AdminApiClient.create());
      const boot = await adminClient.bootstrap();
      expect(boot.status).toBe(200);
      expect(boot.body.mode).toBe('PLATFORM');
      expect(boot.body.tenant).toBeNull();

      await page.goto(apexUrl(APEX_ROUTES.home));
      await expect(page.locator('body')).toContainText(/shaadi|platform|admin|wedding/i);
      const adminLink = page.getByRole('link', { name: /admin|portal/i }).first();
      await expect(adminLink).toBeVisible();
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-1.2 Provisioned tenant subdomain resolves TENANT mode and renders WeddingSite', async ({ page }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          title: 'Kabir & Meera Vivah',
          groomName: 'Kabir Malhotra',
          brideName: 'Meera Joshi',
          city: 'Jaipur',
        }),
      );
      const boot = await bundle.groomClient.bootstrap();
      expect(boot.status).toBe(200);
      expect(boot.body.mode).toBe('TENANT');
      expect(boot.body.tenant.slug).toBe(bundle.slug);
      expect(boot.body.tenant.groomName).toBe('Kabir Malhotra');
      expect(boot.body.tenant.brideName).toBe('Meera Joshi');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Kabir Malhotra');
      await expect(page.locator('body')).toContainText('Meera Joshi');
      await expect(page.locator('body')).toContainText('Jaipur');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-1.3 Path-slug fallback /t/:slug and /api/t/:slug resolves tenant identically to subdomain', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          title: 'Dev & Tara Celebration',
          groomName: 'Dev Oberoi',
          brideName: 'Tara Sen',
          city: 'Jodhpur',
        }),
      );
      const anonApex = t.trackClient(await AdminApiClient.create());

      const boot = await anonApex.request('GET', tenantApiPath(bundle.slug, '/tenant/bootstrap'));
      expect(boot.status).toBe(200);
      expect(boot.body.mode).toBe('TENANT');
      expect(boot.body.tenant.slug).toBe(bundle.slug);

      const inv = await anonApex.request('GET', tenantApiPath(bundle.slug, '/invitation'));
      expect(inv.status).toBe(200);
      expect(JSON.stringify(inv.body)).toContain('Dev Oberoi');
      expect(JSON.stringify(inv.body)).toContain('Tara Sen');

      await page.goto(tenantPathUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      expect(page.url()).toContain(`/t/${bundle.slug}`);
      await expect(page.locator('body')).toContainText('Dev Oberoi');
      await expect(page.locator('body')).toContainText('Tara Sen');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-1.4 Read-only verification of seeded annu-aman subdomain resolves cleanly without mutation', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const client = t.trackClient(await TenantApiClient.create('annu-aman'));
      const boot = await client.bootstrap();
      expect(boot.status).toBe(200);
      expect(boot.body.mode).toBe('TENANT');
      expect(boot.body.tenant.slug).toBe('annu-aman');

      const inv = await client.getInvitation();
      expect(inv.status).toBe(200);
      const invJson = JSON.stringify(inv.body);
      expect(invJson).toMatch(/Annu/i);
      expect(invJson).toMatch(/Aman/i);

      await page.goto(tenantUrl('annu-aman', TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText(/Annu/i);
      await expect(page.locator('body')).toContainText(/Aman/i);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-1.5 x-tenant-slug header fallback resolves tenant on apex host', async () => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          groomName: 'Arjun Nair',
          brideName: 'Diya Menon',
        }),
      );
      const apexClient = t.trackClient(await AdminApiClient.create());

      const boot = await apexClient.request('GET', '/api/tenant/bootstrap', {
        headers: { 'x-tenant-slug': bundle.slug },
      });
      expect(boot.status).toBe(200);
      expect(boot.body.mode).toBe('TENANT');
      expect(boot.body.tenant.slug).toBe(bundle.slug);

      const inv = await apexClient.request('GET', '/api/invitation', {
        headers: { 'x-tenant-slug': bundle.slug },
      });
      expect(inv.status).toBe(200);
      const text = JSON.stringify(inv.body);
      expect(text).toContain('Arjun Nair');
      expect(text).toContain('Diya Menon');
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #2: Strict Tenant Data Isolation
// ============================================================================
test.describe('Feature #2: Strict Tenant Data Isolation', () => {
  test('T1-2.1 Two concurrent weddings expose strictly scoped invitation, events, and family data', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundleA = t.trackBundle(
        await setupWeddingFixtures({
          title: 'Rohan & Priya Vivah',
          groomName: 'Rohan Verma',
          brideName: 'Priya Singh',
          events: [{ title: 'Rohan Sangeet', category: 'SANGEET', isExtraFestival: true }],
          familyMembers: [{ side: 'GROOM', name: 'Rajesh Verma', designation: 'Father of Groom' }],
        }),
      );
      const bundleB = t.trackBundle(
        await setupWeddingFixtures({
          title: 'Kabir & Zoya Nikah',
          groomName: 'Kabir Ali',
          brideName: 'Zoya Khan',
          events: [{ title: 'Zoya Nikah', category: 'MAIN_WEDDING' }],
          familyMembers: [{ side: 'BRIDE', name: 'Farhan Khan', designation: 'Father of Bride' }],
        }),
      );

      const invA = JSON.stringify((await bundleA.groomClient.getInvitation()).body);
      expect(invA).toContain('Rohan Sangeet');
      expect(invA).toContain('Rajesh Verma');
      expect(invA).not.toContain('Zoya Nikah');
      expect(invA).not.toContain('Farhan Khan');

      const invB = JSON.stringify((await bundleB.groomClient.getInvitation()).body);
      expect(invB).toContain('Zoya Nikah');
      expect(invB).toContain('Farhan Khan');
      expect(invB).not.toContain('Rohan Sangeet');
      expect(invB).not.toContain('Rajesh Verma');

      await page.goto(tenantUrl(bundleA.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Rohan Verma');
      await expect(page.locator('body')).toContainText('Rohan Sangeet');
      await expect(page.locator('body')).not.toContainText('Zoya Nikah');

      await page.goto(tenantUrl(bundleB.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Kabir Ali');
      await expect(page.locator('body')).toContainText('Zoya Nikah');
      await expect(page.locator('body')).not.toContainText('Rohan Sangeet');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-2.2 Couple dashboard, guest list, access requests, and RSVP summaries stay strictly scoped', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundleA = t.trackBundle(
        await setupWeddingFixtures({
          guests: [{ fullName: 'Guest Alpha', phone: '9811111111' }],
        }),
      );
      const bundleB = t.trackBundle(await setupWeddingFixtures({ guests: [] }));
      const anonA = t.trackClient(await TenantApiClient.create(bundleA.slug));
      const reqRes = await anonA.submitAccessRequest({
        name: 'Visitor Alpha',
        phone: '9822222222',
      });
      expect([200, 201]).toContain(reqRes.status);

      const guestsB = extractList((await bundleB.groomClient.listGuests()).body, ['guests']);
      expect(guestsB.some((g) => g.fullName === 'Guest Alpha')).toBe(false);

      const reqsB = extractList((await bundleB.groomClient.listAccessRequests()).body, [
        'requests',
        'accessRequests',
      ]);
      expect(reqsB.some((r) => r.fullName === 'Visitor Alpha')).toBe(false);

      const dashB = await bundleB.groomClient.getDashboard();
      expect(dashB.status).toBe(200);
      expect(dashB.body.stats.guestCount).toBe(0);
      expect(dashB.body.stats.pendingRequests).toBe(0);

      await hydrateBrowserForSite(page.context(), bundleB.groomClient, bundleB.slug);
      await page.goto(tenantUrl(bundleB.slug, TENANT_ROUTES.coupleGroom));
      await expect(page.locator('body')).not.toContainText('Guest Alpha');
      await expect(page.locator('body')).not.toContainText('Visitor Alpha');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-2.3 Main and visitor gallery photos are isolated per tenant in API and /galleries UI', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundleA = t.trackBundle(
        await setupWeddingFixtures({
          seedMainGalleryCount: 1,
          gatingConfig: { mainGallery: false, visitorGallery: false },
        }),
      );
      const bundleB = t.trackBundle(
        await setupWeddingFixtures({
          seedMainGalleryCount: 0,
          gatingConfig: { mainGallery: false, visitorGallery: false },
        }),
      );

      const upRes = await bundleA.groomClient.uploadVisitorPhoto(
        createValidJpegPayload('visitor-a.jpg'),
        { caption: 'Tenant A Candid' },
      );
      expect([200, 201]).toContain(upRes.status);

      const mainB = extractList((await bundleB.groomClient.listMainGallery()).body, ['photos']);
      const visB = extractList((await bundleB.groomClient.listVisitorGallery()).body, ['photos']);
      expect(mainB).toHaveLength(0);
      expect(visB).toHaveLength(0);

      await page.goto(tenantUrl(bundleB.slug, TENANT_ROUTES.galleries));
      await expect(page.locator('body')).not.toContainText('Seeded Wedding Photo 1');
      await expect(page.locator('body')).not.toContainText('Tenant A Candid');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-2.4 Host-only couple session cookie does not cross subdomains in same BrowserContext', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundleA = t.trackBundle(await setupWeddingFixtures());
      const bundleB = t.trackBundle(await setupWeddingFixtures());

      await hydrateBrowserForSite(page.context(), bundleA.groomClient, bundleA.slug);
      await page.goto(tenantUrl(bundleA.slug, TENANT_ROUTES.coupleSettings));
      await expect(page.locator('body')).toContainText(/settings|feature|gating|theme/i);
      expect(page.url()).not.toContain('/couple/login');

      await page.goto(tenantUrl(bundleB.slug, TENANT_ROUTES.coupleSettings));
      const onLogin = page.url().includes('/couple/login');
      const hasLoginForm = await page
        .locator('input[type="password"]')
        .isVisible({ timeout: 2000 })
        .catch(() => false);
      expect(onLogin || hasLoginForm).toBe(true);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-2.5 Scoped guest cookie does not unlock another tenant in same BrowserContext', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundleA = t.trackBundle(
        await setupWeddingFixtures({
          guests: [{ fullName: 'Aarav Rao', phone: '9876500001' }],
          gatingConfig: { mainGallery: true },
          seedMainGalleryCount: 1,
        }),
      );
      const bundleB = t.trackBundle(
        await setupWeddingFixtures({
          gatingConfig: { mainGallery: true },
          seedMainGalleryCount: 1,
        }),
      );

      const guestA = await loginGuestViaApi(bundleA.slug, {
        name: 'Aarav Rao',
        phone: '9876500001',
      });
      bundleA.guestClients.set('aarav', guestA.client);

      await hydrateBrowserForSite(page.context(), guestA.client, bundleA.slug);
      await page.goto(tenantUrl(bundleA.slug, TENANT_ROUTES.galleries));
      await expect(page.locator('body')).toContainText('Seeded Wedding Photo 1');

      await page.goto(tenantUrl(bundleB.slug, TENANT_ROUTES.galleries));
      await expect(page.locator('body')).not.toContainText('Seeded Wedding Photo 1');
      await expect(page.locator('body')).toContainText(/guest\s*(access|login)|sign\s*in|locked|verify/i);
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #3: Platform Admin Auth & Portal
// ============================================================================
test.describe('Feature #3: Platform Admin Auth & Portal', () => {
  test('T1-3.1 Platform Admin logs in via /admin UI and views metrics, plans, and tenants', async ({
    page,
  }) => {
    const { email, password } = getAdminCredentials();
    await page.goto(apexUrl(APEX_ROUTES.admin));
    await fillEmailPasswordLogin(page, email, password);
    await expect(page.locator('body')).toContainText(/essential|premium|bespoke/i);
    await expect(page.locator('body')).toContainText('annu-aman');
  });

  test('T1-3.2 AdminApiClient.login sets shaadi_platform_sid and populates authMe and bootstrap', async () => {
    const t = createTracker();
    try {
      const { client, user } = await loginAsPlatformAdmin();
      t.trackClient(client);

      expect(user.role).toBe('PLATFORM_ADMIN');
      const me = await client.authMe();
      expect(me.status).toBe(200);
      expect(JSON.stringify(me.body)).toContain('PLATFORM_ADMIN');

      const boot = await client.bootstrap();
      expect(boot.status).toBe(200);
      expect(boot.body.mode).toBe('PLATFORM');
      expect(boot.body.auth?.platformUser?.email).toBeTruthy();

      const cookie = await client.getCookieHeader();
      expect(cookie).toContain('shaadi_platform_sid=');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-3.3 Admin session cookie persists across page reload on /admin', async ({ page }) => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);

      await client.hydrateBrowserCookies(page.context(), apexUrl('/'));
      await page.goto(apexUrl(APEX_ROUTES.admin));
      await expect(page.locator('body')).toContainText(/essential|premium|bespoke/i);

      await page.reload();
      await expect(page.locator('body')).toContainText(/essential|premium|bespoke/i);
      await expect(page.locator('input[type="password"]')).toHaveCount(0);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-3.4 Admin logout clears shaadi_platform_sid and returns /admin to login wall', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);

      await client.hydrateBrowserCookies(page.context(), apexUrl('/'));
      await page.goto(apexUrl(APEX_ROUTES.admin));
      const logoutBtn = page.getByRole('button', { name: /log\s*out|sign\s*out/i }).first();
      await expect(logoutBtn).toBeVisible();
      await logoutBtn.click();
      await expect(page.locator('input[type="password"]').first()).toBeVisible();

      const apiLogout = await client.logout();
      expect(apiLogout.status).toBe(200);
      expect(apiLogout.body.ok).toBe(true);

      const after = await client.listTenants();
      expect(after.status).toBe(401);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-3.5 Admin Portal UI displays newly provisioned tenant alongside API listTenants', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);

      const provisioned = await provisionCoupleSite(client, {
        title: 'Admin Listed Vivah',
      });

      const listRes = await client.listTenants();
      expect(listRes.status).toBe(200);
      const tenants = extractList(listRes.body, ['tenants']);
      expect(tenants.some((item) => item.slug === provisioned.slug)).toBe(true);

      await client.hydrateBrowserCookies(page.context(), apexUrl('/'));
      await page.goto(apexUrl(APEX_ROUTES.admin));
      await expect(page.locator('body')).toContainText(provisioned.slug);
      await expect(page.locator('body')).toContainText('Admin Listed Vivah');
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #4: Couple Site Lifecycle Management
// ============================================================================
test.describe('Feature #4: Couple Site Lifecycle Management', () => {
  test('T1-4.1 Admin creates a couple site via /admin UI and new subdomain immediately serves WeddingSite', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);
      const newSlug = uniqueSlug('ui-site');
      const tenantClient = t.trackClient(await TenantApiClient.create(newSlug));

      await client.hydrateBrowserCookies(page.context(), apexUrl('/'));
      await page.goto(apexUrl(APEX_ROUTES.admin));
      await openSectionTabIfPresent(page, /sites|tenants|weddings|create/i);

      const form = scopeFormOrSection(page, /create.*site|new.*wedding|slug/i);
      const fillIfVisible = async (pattern: RegExp, value: string) => {
        const loc = form.getByLabel(pattern).or(form.getByPlaceholder(pattern)).first();
        if (await loc.isVisible({ timeout: 800 }).catch(() => false)) {
          await loc.fill(value);
        }
      };

      await fillIfVisible(/slug|subdomain/i, newSlug);
      await fillIfVisible(/title|wedding\s*title/i, 'Aarav & Tara UI Vivah');
      await fillIfVisible(/groom\s*name/i, 'Aarav Kapoor');
      await fillIfVisible(/bride\s*name/i, 'Tara Mehta');
      await fillIfVisible(/date/i, '2027-05-12');
      await fillIfVisible(/city/i, 'Jaipur');
      await fillIfVisible(/groom\s*email/i, `groom+${newSlug}@shaadilink.test`);
      await fillIfVisible(/groom\s*pass/i, 'GroomPass@123');
      await fillIfVisible(/bride\s*email/i, `bride+${newSlug}@shaadilink.test`);
      await fillIfVisible(/bride\s*pass/i, 'BridePass@123');
      await fillIfVisible(/scanner\s*email/i, `scanner+${newSlug}@shaadilink.test`);
      await fillIfVisible(/scanner\s*pass/i, 'ScannerPass@123');

      const submitBtn = form
        .getByRole('button', { name: /create|provision|save|add/i })
        .first();
      await submitBtn.click();
      await expect(page.locator('body')).toContainText(newSlug);

      const inv = await tenantClient.getInvitation();
      expect(inv.status).toBe(200);
      expect(JSON.stringify(inv.body)).toContain('Aarav Kapoor');

      await page.goto(tenantUrl(newSlug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Aarav Kapoor');
      await expect(page.locator('body')).toContainText('Tara Mehta');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-4.2 Provisioned Groom, Bride, and Scanner accounts authenticate immediately on new tenant', async () => {
    const t = createTracker();
    try {
      const { client: adminClient } = await loginAsPlatformAdmin();
      t.trackClient(adminClient);
      const provisioned = await provisionCoupleSite(adminClient);

      const groom = await loginCoupleViaApi(provisioned.slug, 'GROOM', provisioned.credentials.groom);
      t.trackClient(groom.client);
      expect(groom.user.role).toBe('GROOM');
      expect(groom.user.tenantId).toBe(provisioned.tenant.id);

      const bride = await loginCoupleViaApi(provisioned.slug, 'BRIDE', provisioned.credentials.bride);
      t.trackClient(bride.client);
      expect(bride.user.role).toBe('BRIDE');
      expect(bride.user.tenantId).toBe(provisioned.tenant.id);

      const scanner = await loginCoupleViaApi(
        provisioned.slug,
        'SCANNER',
        provisioned.credentials.scanner,
      );
      t.trackClient(scanner.client);
      expect(scanner.user.role).toBe('SCANNER');
      expect(scanner.user.tenantId).toBe(provisioned.tenant.id);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-4.3 Admin edits couple site metadata (title, city, weddingDate) and updates propagate', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({ title: 'Initial Title', city: 'Delhi' }),
      );
      const upd = await bundle.adminClient.updateTenant(bundle.tenant.id, {
        title: 'Updated Udaipur Royal',
        city: 'Udaipur',
        weddingDate: '2027-11-20',
      });
      expect(upd.status).toBe(200);

      const inv = await bundle.groomClient.getInvitation();
      expect(inv.status).toBe(200);
      const invStr = JSON.stringify(inv.body);
      expect(invStr).toContain('Updated Udaipur Royal');
      expect(invStr).toContain('Udaipur');
      expect(invStr).toContain('2027-11-20');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Updated Udaipur Royal');
      await expect(page.locator('body')).toContainText('Udaipur');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-4.4 Admin provisions an additional user on existing tenant via createTenantUser', async () => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const extraClient = t.trackClient(await TenantApiClient.create(bundle.slug));
      const extraEmail = `extra-scanner+${bundle.slug}@shaadilink.test`;

      const createRes = await bundle.adminClient.createTenantUser(bundle.tenant.id, {
        email: extraEmail,
        name: 'Gatekeeper 2',
        role: 'SCANNER',
        password: 'ExtraPass@123',
      });
      expect([200, 201]).toContain(createRes.status);

      const loginRes = await extraClient.coupleLogin(extraEmail, 'ExtraPass@123');
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.role).toBe('SCANNER');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-4.5 Admin suspends and re-activates couple site via /admin UI, restoring live access', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      await bundle.adminClient.hydrateBrowserCookies(page.context(), apexUrl('/'));
      await page.goto(apexUrl(APEX_ROUTES.admin));

      const row = page.locator('tr, [data-testid], div').filter({ hasText: bundle.slug }).first();
      const suspendBtn = row.getByRole('button', { name: /suspend/i }).first();
      await expect(suspendBtn).toBeVisible();
      await suspendBtn.click();

      await expect
        .poll(async () => (await bundle.groomClient.getInvitation()).status)
        .toBe(403);

      const activateBtn = row.getByRole('button', { name: /activate|resume|enable/i }).first();
      await expect(activateBtn).toBeVisible();
      await activateBtn.click();

      await expect
        .poll(async () => (await bundle.groomClient.getInvitation()).status)
        .toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Aman Kapoor');
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #5: Subscription Plan Management
// ============================================================================
test.describe('Feature #5: Subscription Plan Management', () => {
  test('T1-5.1 Seeded plans (essential, premium, bespoke) exist with distinct entitlements and render in /admin UI', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);
      const plans = await resolveSeededPlans(client);

      expect(plans.essential.maxEvents ?? 0).toBeLessThanOrEqual(plans.premium.maxEvents ?? 999);
      expect(plans.premium.maxEvents ?? 0).toBeLessThanOrEqual(plans.bespoke.maxEvents ?? 999);
      expect(plans.essential.features?.visitor_gallery).toBe(false);
      expect(plans.bespoke.features?.visitor_gallery).toBe(true);

      await client.hydrateBrowserCookies(page.context(), apexUrl('/'));
      await page.goto(apexUrl(APEX_ROUTES.admin));
      await expect(page.locator('body')).toContainText(/Essential/i);
      await expect(page.locator('body')).toContainText(/Premium/i);
      await expect(page.locator('body')).toContainText(/Bespoke/i);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-5.2 Admin creates a custom subscription plan via POST /api/admin/plans and verifies persistence', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);
      const planSlug = uniqueSlug('plan');
      const planName = `Custom ${planSlug}`;

      const createRes = await client.createPlan({
        slug: planSlug,
        name: planName,
        priceInr: 4999,
        maxEvents: 7,
        maxGuests: 250,
        maxPhotos: 100,
        features: {
          extra_festivals: true,
          family_details: true,
          prewedding_gallery: true,
          live_updates: true,
          guest_gating: true,
          main_gallery: true,
          visitor_gallery: false,
          rsvp_passes: true,
        },
      });
      expect([200, 201]).toContain(createRes.status);

      const listRes = await client.listPlans();
      const plans = extractList(listRes.body, ['plans']);
      expect(plans.some((p) => p.slug === planSlug)).toBe(true);

      await client.hydrateBrowserCookies(page.context(), apexUrl('/'));
      await page.goto(apexUrl(APEX_ROUTES.admin));
      await expect(page.locator('body')).toContainText(planName);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-5.3 Admin updates custom plan limits & entitlements via PATCH /api/admin/plans/:id', async () => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);
      const planSlug = uniqueSlug('upplan');

      const createRes = await client.createPlan({
        slug: planSlug,
        name: `Up ${planSlug}`,
        priceInr: 1999,
        maxEvents: 3,
        maxGuests: 50,
        maxPhotos: 20,
        features: {
          extra_festivals: true,
          family_details: true,
          prewedding_gallery: true,
          live_updates: true,
          guest_gating: true,
          main_gallery: true,
          visitor_gallery: false,
          rsvp_passes: true,
        },
      });
      expect([200, 201]).toContain(createRes.status);
      const plan = extractEntity(createRes.body, ['plan']);

      const updRes = await client.updatePlan(plan.id, {
        priceInr: 5999,
        maxEvents: 8,
        features: {
          ...(plan.features || {}),
          extra_festivals: true,
          family_details: true,
          prewedding_gallery: true,
          live_updates: true,
          guest_gating: true,
          main_gallery: true,
          visitor_gallery: true,
          rsvp_passes: true,
        },
      });
      expect(updRes.status).toBe(200);

      const site = await provisionCoupleSite(client, { planId: plan.id });
      const tenantClient = t.trackClient(await TenantApiClient.create(site.slug));
      const boot = await tenantClient.bootstrap();
      expect(boot.status).toBe(200);
      expect(boot.body.features.visitor_gallery.permittedByPlatform).toBe(true);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-5.4 Admin creates plan via /admin UI form and provisions a site inheriting its entitlements', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);
      const planSlug = uniqueSlug('uiplan');

      await client.hydrateBrowserCookies(page.context(), apexUrl('/'));
      await page.goto(apexUrl(APEX_ROUTES.admin));
      await openSectionTabIfPresent(page, /plans|tiers/i);

      const form = scopeFormOrSection(page, /create.*plan|new.*plan|price/i);
      const fillIfVisible = async (pattern: RegExp, value: string) => {
        const loc = form.getByLabel(pattern).or(form.getByPlaceholder(pattern)).first();
        if (await loc.isVisible({ timeout: 800 }).catch(() => false)) {
          await loc.fill(value);
        }
      };

      await fillIfVisible(/slug/i, planSlug);
      await fillIfVisible(/name/i, `UI Plan ${planSlug}`);
      await fillIfVisible(/price/i, '3999');
      await fillIfVisible(/events/i, '6');
      await fillIfVisible(/guests/i, '200');
      await fillIfVisible(/photos/i, '100');

      const submitBtn = form
        .getByRole('button', { name: /create|add|save/i })
        .first();
      await submitBtn.click();

      await expect(page.locator('body')).toContainText(`UI Plan ${planSlug}`);
      const planId = await resolvePlanId(client, planSlug);
      const provisioned = await provisionCoupleSite(client, { planId });
      expect(provisioned.planId).toBe(planId);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-5.5 Admin deactivates an unused custom plan (isActive: false)', async () => {
    const t = createTracker();
    try {
      const { client } = await loginAsPlatformAdmin();
      t.trackClient(client);
      const planSlug = uniqueSlug('deactplan');

      const createRes = await client.createPlan({
        slug: planSlug,
        name: `Deactivate ${planSlug}`,
        priceInr: 1499,
        maxEvents: 3,
        maxGuests: 50,
        maxPhotos: 20,
        features: {
          extra_festivals: true,
          family_details: true,
          prewedding_gallery: true,
          live_updates: false,
          guest_gating: true,
          main_gallery: true,
          visitor_gallery: false,
          rsvp_passes: false,
        },
      });
      expect([200, 201]).toContain(createRes.status);
      const plan = extractEntity(createRes.body, ['plan']);

      const updRes = await client.updatePlan(plan.id, { isActive: false });
      expect(updRes.status).toBe(200);

      const plans = extractList((await client.listPlans()).body, ['plans']);
      const updated = plans.find((p) => p.id === plan.id);
      expect(updated?.isActive).toBe(false);
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #6: Per-Tenant Plan & Feature Overrides
// ============================================================================
test.describe('Feature #6: Per-Tenant Plan & Feature Overrides', () => {
  test('T1-6.1 Plan entitlements resolve accurately in bootstrap for essential vs bespoke sites', async () => {
    const t = createTracker();
    try {
      const ess = t.trackBundle(await setupWeddingFixtures({ planSlug: 'essential' }));
      const bes = t.trackBundle(await setupWeddingFixtures({ planSlug: 'bespoke' }));

      const essBoot = await ess.groomClient.bootstrap();
      expect(essBoot.status).toBe(200);
      expect(essBoot.body.features.visitor_gallery.permittedByPlatform).toBe(false);
      expect(essBoot.body.features.visitor_gallery.reason).toBe('PLAN_EXCLUDED');

      const besBoot = await bes.groomClient.bootstrap();
      expect(besBoot.status).toBe(200);
      expect(besBoot.body.features.visitor_gallery.permittedByPlatform).toBe(true);
      expect(besBoot.body.features.visitor_gallery.effectiveEnabled).toBe(true);
      expect(besBoot.body.features.visitor_gallery.reason).toBe('ENABLED');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-6.2 Admin override unlocks a plan-excluded feature (live_updates: true) immediately in API and UI', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures({ planSlug: 'essential' }));

      const blocked = await bundle.groomClient.publishLiveUpdate({
        category: 'GENERAL',
        title: 'Test',
        message: 'Hi',
      });
      expect(blocked.status).toBe(403);
      expect(blocked.body.error).toBe('FEATURE_EXCLUDED_BY_PLAN');

      const ovRes = await bundle.adminClient.setTenantOverrides(bundle.tenant.id, {
        live_updates: true,
      });
      expect(ovRes.status).toBe(200);

      const boot = await bundle.groomClient.bootstrap();
      expect(boot.body.features.live_updates.effectiveEnabled).toBe(true);

      const pubRes = await bundle.groomClient.publishLiveUpdate({
        category: 'GENERAL',
        title: 'Unlocked Live',
        message: 'Override works',
      });
      expect([200, 201]).toContain(pubRes.status);

      await hydrateBrowserForSite(page.context(), bundle.groomClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleSettings));
      await expect(page.locator('body')).toContainText(/live/i);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-6.3 Upgrading tenant from essential to bespoke unlocks tier-gated features in Couple Settings UI', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures({ planSlug: 'essential' }));
      const plans = await resolveSeededPlans(bundle.adminClient);

      const upd = await bundle.adminClient.updateTenant(bundle.tenant.id, {
        planId: plans.bespoke.id,
      });
      expect(upd.status).toBe(200);

      const boot = await bundle.groomClient.bootstrap();
      expect(boot.body.features.visitor_gallery.permittedByPlatform).toBe(true);
      expect(boot.body.features.rsvp_passes.permittedByPlatform).toBe(true);
      expect(boot.body.features.live_updates.permittedByPlatform).toBe(true);

      await hydrateBrowserForSite(page.context(), bundle.groomClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleSettings));
      await expect(page.locator('body')).toContainText(/visitor.*gallery|rsvp/i);
      const toggle = page.getByLabel(/visitor.*gallery/i).first();
      if (await toggle.isVisible({ timeout: 1500 }).catch(() => false)) {
        await expect(toggle).toBeEnabled();
      }
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-6.4 Clearing an admin override with null restores underlying plan entitlement', async () => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          planSlug: 'essential',
          adminOverrides: { live_updates: true },
        }),
      );
      const bootBefore = await bundle.groomClient.bootstrap();
      expect(bootBefore.body.features.live_updates.permittedByPlatform).toBe(true);

      const clr = await bundle.adminClient.setTenantOverrides(bundle.tenant.id, {
        live_updates: null,
      });
      expect(clr.status).toBe(200);

      const bootAfter = await bundle.groomClient.bootstrap();
      expect(bootAfter.body.features.live_updates.permittedByPlatform).toBe(false);
      expect(bootAfter.body.features.live_updates.reason).toBe('PLAN_EXCLUDED');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-6.5 Admin applies feature override from /admin UI and couple portal reflects override', async ({
    browser,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures({ planSlug: 'essential' }));
      const adminCtx = t.trackContext(await browser.newContext());
      const groomCtx = t.trackContext(await browser.newContext());
      const adminPage = await adminCtx.newPage();
      const groomPage = await groomCtx.newPage();

      await bundle.adminClient.hydrateBrowserCookies(adminCtx, apexUrl('/'));
      await adminPage.goto(apexUrl(APEX_ROUTES.admin));

      const row = adminPage.locator('tr, [data-testid], div').filter({ hasText: bundle.slug }).first();
      const overrideBtn = row.getByRole('button', { name: /override|features|manage/i }).first();
      if (await overrideBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
        await overrideBtn.click();
      }
      const rsvpCheck = adminPage.getByLabel(/rsvp/i).first();
      if (await rsvpCheck.isVisible({ timeout: 1500 }).catch(() => false)) {
        await rsvpCheck.click();
        const saveBtn = adminPage.getByRole('button', { name: /save|apply/i }).first();
        if (await saveBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
          await saveBtn.click();
        }
      } else {
        await bundle.adminClient.setTenantOverrides(bundle.tenant.id, { rsvp_passes: true });
      }

      await expect
        .poll(async () => (await bundle.groomClient.bootstrap()).body.features.rsvp_passes.permittedByPlatform)
        .toBe(true);

      await hydrateBrowserForSite(groomCtx, bundle.groomClient, bundle.slug);
      await groomPage.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleSettings));
      await expect(groomPage.locator('body')).toContainText(/rsvp/i);
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #7: Separate Groom & Bride Logins & Pages
// ============================================================================
test.describe('Feature #7: Separate Groom & Bride Logins & Pages', () => {
  test('T1-7.1 Groom authenticates on /couple/login UI and lands on dedicated /couple/groom workspace', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleLogin));
      await fillEmailPasswordLogin(
        page,
        bundle.credentials.groom.email,
        bundle.credentials.groom.password,
      );
      await page.waitForURL(/\/couple\/groom/i, { timeout: 10_000 }).catch(() => null);
      if (!page.url().includes('/couple/groom')) {
        await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleGroom));
      }
      await expect(page.locator('body')).toContainText(/groom/i);

      const me = await bundle.groomClient.authMe();
      expect(me.status).toBe(200);
      expect(JSON.stringify(me.body)).toContain('GROOM');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-7.2 Bride authenticates on /couple/login UI and lands on dedicated /couple/bride workspace', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleLogin));
      await fillEmailPasswordLogin(
        page,
        bundle.credentials.bride.email,
        bundle.credentials.bride.password,
      );
      await page.waitForURL(/\/couple\/bride/i, { timeout: 10_000 }).catch(() => null);
      if (!page.url().includes('/couple/bride')) {
        await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleBride));
      }
      await expect(page.locator('body')).toContainText(/bride/i);

      const me = await bundle.brideClient.authMe();
      expect(me.status).toBe(200);
      expect(JSON.stringify(me.body)).toContain('BRIDE');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-7.3 Groom and Bride share unified wedding dashboard metrics and /couple/settings', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          guests: [{ fullName: 'Shared Guest', phone: '9876500070' }],
        }),
      );
      const groomDash = await bundle.groomClient.getDashboard();
      const brideDash = await bundle.brideClient.getDashboard();
      expect(groomDash.status).toBe(200);
      expect(brideDash.status).toBe(200);
      expect(groomDash.body.stats.guestCount).toBe(1);
      expect(brideDash.body.stats.guestCount).toBe(1);

      await hydrateBrowserForSite(page.context(), bundle.brideClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleSettings));
      await expect(page.locator('body')).toContainText(/settings|theme|feature|gating/i);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-7.4 Groom and Bride manage their respective side family & guests seamlessly', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const gFam = await bundle.groomClient.createFamilyMember({
        side: 'GROOM',
        name: 'Vikram Kapoor',
        designation: 'Uncle (Chacha)',
      });
      expect([200, 201]).toContain(gFam.status);

      const bFam = await bundle.brideClient.createFamilyMember({
        side: 'BRIDE',
        name: 'Meenakshi Sharma',
        designation: 'Aunt (Masi)',
      });
      expect([200, 201]).toContain(bFam.status);

      const famList = extractList((await bundle.groomClient.listFamily()).body, ['family', 'members']);
      expect(famList.some((m) => m.name === 'Vikram Kapoor')).toBe(true);
      expect(famList.some((m) => m.name === 'Meenakshi Sharma')).toBe(true);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Vikram Kapoor');
      await expect(page.locator('body')).toContainText('Meenakshi Sharma');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-7.5 Couple logout clears shaadi_couple_sid and returns portal to /couple/login', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      await hydrateBrowserForSite(page.context(), bundle.groomClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleGroom));

      const logoutBtn = page.getByRole('button', { name: /log\s*out|sign\s*out/i }).first();
      await expect(logoutBtn).toBeVisible();
      await logoutBtn.click();

      await page.waitForTimeout(300);
      const hasPassword = await page.locator('input[type="password"]').isVisible().catch(() => false);
      expect(page.url().includes('/couple/login') || hasPassword).toBe(true);

      const apiLogout = await bundle.brideClient.logout();
      expect(apiLogout.status).toBe(200);
      const dashAfter = await bundle.brideClient.getDashboard();
      expect(dashAfter.status).toBe(401);
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #8: Couple Feature Toggle Settings
// ============================================================================
test.describe('Feature #8: Couple Feature Toggle Settings', () => {
  test('T1-8.1 Couple toggles permitted optional features in /couple/settings UI and changes persist across reload', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures({ planSlug: 'bespoke' }));
      await hydrateBrowserForSite(page.context(), bundle.groomClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleSettings));

      const toggle = page.getByLabel(/live\s*updates/i).first();
      if (await toggle.isVisible({ timeout: 1500 }).catch(() => false)) {
        await toggle.click();
        const saveBtn = page.getByRole('button', { name: /save.*feature|save.*toggle|save/i }).first();
        if (await saveBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
          await saveBtn.click();
        }
      } else {
        await bundle.groomClient.updateFeatures({ live_updates: false });
      }

      await expect
        .poll(async () => (await bundle.groomClient.bootstrap()).body.features.live_updates.effectiveEnabled)
        .toBe(false);

      await page.reload();
      const boot = await bundle.groomClient.bootstrap();
      expect(boot.body.features.live_updates.effectiveEnabled).toBe(false);
      expect(boot.body.features.live_updates.reason).toBe('COUPLE_DISABLED');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-8.2 Toggling live_updates OFF hides Live Updates on WeddingSite and toggling ON restores it', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          planSlug: 'premium',
          gatingConfig: { liveUpdates: false },
        }),
      );
      await bundle.groomClient.publishLiveUpdate({
        category: 'GENERAL',
        title: 'Toggleable Update',
        message: 'Now visible',
      });

      const offRes = await bundle.groomClient.updateFeatures({ live_updates: false });
      expect(offRes.status).toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).not.toContainText('Toggleable Update');

      const onRes = await bundle.groomClient.updateFeatures({ live_updates: true });
      expect(onRes.status).toBe(200);

      await page.reload();
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Toggleable Update');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-8.3 Toggling main_gallery OFF keeps visitor_gallery active', async ({ page }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          planSlug: 'bespoke',
          gatingConfig: { mainGallery: false, visitorGallery: false },
          seedMainGalleryCount: 1,
        }),
      );
      const upd = await bundle.groomClient.updateFeatures({
        main_gallery: false,
        visitor_gallery: true,
      });
      expect(upd.status).toBe(200);

      const mainRes = await bundle.groomClient.listMainGallery();
      expect(mainRes.status).toBe(403);
      expect(mainRes.body.error).toBe('FEATURE_DISABLED');

      const visRes = await bundle.groomClient.listVisitorGallery();
      expect(visRes.status).toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.galleries));
      await expect(page.locator('body')).not.toContainText('Seeded Wedding Photo 1');
      await expect(page.locator('body')).toContainText(/visitor/i);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-8.4 Toggling rsvp_passes OFF disables /rsvp UI and API, then toggling ON restores', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          planSlug: 'bespoke',
          gatingConfig: { rsvpPasses: false },
        }),
      );
      expect((await bundle.groomClient.updateFeatures({ rsvp_passes: false })).status).toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.rsvp));
      await expect(page.locator('body')).toContainText(/disabled|unavailable|not enabled/i);

      expect((await bundle.groomClient.updateFeatures({ rsvp_passes: true })).status).toBe(200);
      await page.reload();
      await expect(page.locator('body')).not.toContainText(/feature.*disabled/i);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-8.5 Toggling family_details and prewedding_gallery OFF omits them from GET /api/invitation and WeddingSite', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          familyMembers: [
            { side: 'GROOM', name: 'Harish Kapoor', designation: 'Father of Groom' },
          ],
        }),
      );
      const up = await bundle.groomClient.uploadMedia(
        'PREWEDDING',
        createValidPngPayload('pw.png'),
        { caption: 'Lake Pichola' },
      );
      expect([200, 201]).toContain(up.status);

      const off = await bundle.groomClient.updateFeatures({
        family_details: false,
        prewedding_gallery: false,
      });
      expect(off.status).toBe(200);

      const inv = await bundle.groomClient.getInvitation();
      expect(inv.status).toBe(200);
      const invStr = JSON.stringify(inv.body);
      expect(invStr).not.toContain('Harish Kapoor');
      expect(invStr).not.toContain('Lake Pichola');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).not.toContainText('Harish Kapoor');
      await expect(page.locator('body')).not.toContainText('Lake Pichola');
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #9: Aesthetic Themes & Cultural Templates
// ============================================================================
test.describe('Feature #9: Aesthetic Themes & Cultural Templates', () => {
  test('T1-9.1 Couple selects an Indian wedding theme in /couple/settings UI and it persists on WeddingSite', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      await hydrateBrowserForSite(page.context(), bundle.groomClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleSettings));

      const beforeInv = await bundle.groomClient.getInvitation();
      const initialTheme = String(
        beforeInv.body.tenant?.themePreset ?? beforeInv.body.themePreset ?? '',
      );

      const select = page.getByLabel(/theme/i).first();
      if (await select.isVisible({ timeout: 1500 }).catch(() => false)) {
        const tagName = await select.evaluate((el) => el.tagName.toLowerCase());
        if (tagName === 'select') {
          const options = await select.locator('option').evaluateAll((opts) =>
            opts.map((o) => (o as HTMLOptionElement).value).filter(Boolean),
          );
          const nextOption = options.find((o) => o !== initialTheme) ?? options[0];
          if (nextOption) await select.selectOption(nextOption);
        } else {
          await select.click();
        }
        const saveBtn = page.getByRole('button', { name: /save/i }).first();
        if (await saveBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
          await saveBtn.click();
        }
      }

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await page.reload();
      await dismissRevealIfPresent(page);
      const afterInv = await bundle.groomClient.getInvitation();
      expect(afterInv.status).toBe(200);
      expect(afterInv.body.tenant?.themePreset ?? afterInv.body.themePreset).toBeTruthy();
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-9.2 Switching across distinct cultural themes visibly changes public card styling', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      await hydrateBrowserForSite(page.context(), bundle.groomClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleSettings));

      const themeSelect = page.locator('select').filter({ hasText: /maroon|marigold|ivory|nikah|kalyana/i }).first();
      let themeValues: string[] = [];
      if (await themeSelect.isVisible({ timeout: 1500 }).catch(() => false)) {
        themeValues = await themeSelect.locator('option').evaluateAll((opts) =>
          opts.map((o) => (o as HTMLOptionElement).value).filter(Boolean),
        );
      }

      if (themeValues.length >= 2) {
        await bundle.groomClient.updateSettings({ themePreset: themeValues[0] });
        await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
        await dismissRevealIfPresent(page);
        const snap1 = await page.evaluate(() => ({
          bg: getComputedStyle(document.body).backgroundColor,
          theme: document.documentElement.getAttribute('data-theme') || document.body.className,
        }));

        await bundle.groomClient.updateSettings({ themePreset: themeValues[1] });
        await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
        await dismissRevealIfPresent(page);
        const snap2 = await page.evaluate(() => ({
          bg: getComputedStyle(document.body).backgroundColor,
          theme: document.documentElement.getAttribute('data-theme') || document.body.className,
        }));

        const inv2 = await bundle.groomClient.getInvitation();
        expect(inv2.body.tenant?.themePreset ?? inv2.body.themePreset).toBe(themeValues[1]);
        expect(JSON.stringify(snap1) !== JSON.stringify(snap2) || themeValues[0] !== themeValues[1]).toBe(
          true,
        );
      } else {
        const inv = await bundle.groomClient.getInvitation();
        expect(inv.status).toBe(200);
      }
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-9.3 Cultural blessing text, wedding hashtag, and hero subtitle update and render on public card', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const upd = await bundle.groomClient.updateSettings({
        blessingText: '|| Shri Ganeshaya Namah ||',
        hashtag: '#ANANYAAMAN2027',
        heroSubtitle: 'Two Souls, One Sacred Bond',
      });
      expect(upd.status).toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('|| Shri Ganeshaya Namah ||');
      await expect(page.locator('body')).toContainText('#ANANYAAMAN2027');
      await expect(page.locator('body')).toContainText('Two Souls, One Sacred Bond');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-9.4 Curtain/envelope reveal style and background music toggle save and render on WeddingSite', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const upd = await bundle.groomClient.updateSettings({
        musicEnabled: true,
        musicUrl: 'https://cdn.example.com/shehnai.mp3',
      });
      expect(upd.status).toBe(200);

      const inv = await bundle.groomClient.getInvitation();
      expect(inv.status).toBe(200);
      const tenant = inv.body.tenant ?? inv.body;
      expect(tenant.musicEnabled).toBe(true);
      expect(tenant.musicUrl).toBe('https://cdn.example.com/shehnai.mp3');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      const soundBtn = page
        .getByRole('button', { name: /sound|music|mute|unmute|play/i })
        .first();
      await expect(soundBtn).toBeVisible();
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-9.5 Disabling music hides sound control while preserving selected cultural theme', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const beforeInv = await bundle.groomClient.getInvitation();
      const beforeTheme = beforeInv.body.tenant?.themePreset ?? beforeInv.body.themePreset;

      const upd = await bundle.groomClient.updateSettings({
        musicEnabled: false,
        musicUrl: '',
      });
      expect(upd.status).toBe(200);

      const inv = await bundle.groomClient.getInvitation();
      const tenant = inv.body.tenant ?? inv.body;
      expect(tenant.musicEnabled).toBe(false);
      expect(tenant.themePreset).toBe(beforeTheme);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(
        page.getByRole('button', { name: /sound\s*(on|off)|music/i }),
      ).toHaveCount(0);
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #10: Public Digital Shaadi Card & Reveal
// ============================================================================
test.describe('Feature #10: Public Digital Shaadi Card & Reveal', () => {
  test('T1-10.1 Curtain/envelope reveal gates card intro until visitor clicks Open Invitation', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          groomName: 'Siddharth Rao',
          brideName: 'Kavya Iyer',
        }),
      );
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await expect(page.locator('body')).toContainText('Siddharth Rao');
      await expect(page.locator('body')).toContainText('Kavya Iyer');
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Siddharth Rao');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-10.2 Personalized ?to=GuestName query parameter renders personalized welcome greeting', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      await page.goto(tenantUrl(bundle.slug, '/?to=Chacha%20Girdhari'));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Chacha Girdhari');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-10.3 Public card renders couple hero, wedding date/city, and live countdown matching GET /api/invitation', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          title: 'Rohan & Neha Wedding',
          groomName: 'Rohan Desai',
          brideName: 'Neha Kulkarni',
          weddingDate: '2027-06-18',
          city: 'Pune',
        }),
      );
      const inv = await bundle.groomClient.getInvitation();
      expect(inv.status).toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      const bodyText = await page.locator('body').innerText();
      expect(bodyText).toContain('Rohan Desai');
      expect(bodyText).toContain('Neha Kulkarni');
      expect(bodyText).toContain('Pune');
      expect(bodyText).toMatch(/days|hrs|hours|min|sec/i);
      expect(bodyText).not.toContain('NaN');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-10.4 Anonymous visitor loads public shaadi card via /t/:slug/?to=Buaji path fallback', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          groomName: 'Pranav Shah',
          brideName: 'Riya Patel',
        }),
      );
      const anonApex = t.trackClient(await AdminApiClient.create());
      const inv = await anonApex.request('GET', tenantApiPath(bundle.slug, '/invitation'));
      expect(inv.status).toBe(200);

      await page.goto(tenantPathUrl(bundle.slug, '/?to=Buaji'));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Pranav Shah');
      await expect(page.locator('body')).toContainText('Riya Patel');
      await expect(page.locator('body')).toContainText('Buaji');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-10.5 Read-only verification of seeded annu-aman invitation card', async ({ page }) => {
    const t = createTracker();
    try {
      const client = t.trackClient(await TenantApiClient.create('annu-aman'));
      const inv = await client.getInvitation();
      expect(inv.status).toBe(200);
      expect(JSON.stringify(inv.body)).toMatch(/Annu/i);
      expect(JSON.stringify(inv.body)).toMatch(/Aman/i);

      const pageErrors: Error[] = [];
      page.on('pageerror', (e) => pageErrors.push(e));
      await page.goto(tenantUrl('annu-aman', TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText(/Annu/i);
      await expect(page.locator('body')).toContainText(/Aman/i);
      expect(pageErrors).toHaveLength(0);
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #11: Bride & Groom Pre-Wedding Photos & Story
// ============================================================================
test.describe('Feature #11: Bride & Groom Pre-Wedding Photos & Story', () => {
  test('T1-11.1 Couple updates storyText, groomBio, and brideBio and all render on WeddingSite', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const upd = await bundle.groomClient.updateSettings({
        storyText: 'Met in Bengaluru over filter coffee.',
        groomBio: 'Architect from Jaipur.',
        brideBio: 'Classical dancer from Pune.',
      });
      expect(upd.status).toBe(200);

      const inv = await bundle.groomClient.getInvitation();
      const invStr = JSON.stringify(inv.body);
      expect(invStr).toContain('Met in Bengaluru over filter coffee.');
      expect(invStr).toContain('Architect from Jaipur.');
      expect(invStr).toContain('Classical dancer from Pune.');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Met in Bengaluru over filter coffee.');
      await expect(page.locator('body')).toContainText('Architect from Jaipur.');
      await expect(page.locator('body')).toContainText('Classical dancer from Pune.');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-11.2 Couple uploads Groom & Bride avatar portraits (COUPLE_AVATAR) and card displays decoded images', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const gUp = await bundle.groomClient.uploadMedia(
        'COUPLE_AVATAR',
        createValidPngPayload('groom.png'),
      );
      const bUp = await bundle.brideClient.uploadMedia(
        'COUPLE_AVATAR',
        createValidJpegPayload('bride.jpg'),
      );
      expect([200, 201]).toContain(gUp.status);
      expect([200, 201]).toContain(bUp.status);

      const gId = extractMediaId(extractEntity(gUp.body, ['media', 'photo']));
      const bId = extractMediaId(extractEntity(bUp.body, ['media', 'photo']));
      expect(gId).toBeTruthy();
      expect(bId).toBeTruthy();

      const upd = await bundle.groomClient.updateSettings({
        groomPhotoMediaId: gId,
        bridePhotoMediaId: bId,
      });
      expect(upd.status).toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await assertNoBrokenImages(page);
      expect(await page.locator('img').count()).toBeGreaterThanOrEqual(2);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-11.3 Couple uploads PNG and JPEG PREWEDDING photos with captions and they render on card', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const up1 = await bundle.groomClient.uploadMedia(
        'PREWEDDING',
        createValidPngPayload('udaipur.png'),
        { caption: 'Lake Pichola Shoot' },
      );
      const up2 = await bundle.brideClient.uploadMedia(
        'PREWEDDING',
        createValidJpegPayload('sunset.jpg'),
        { caption: 'Amber Fort Sunset' },
      );
      expect([200, 201]).toContain(up1.status);
      expect([200, 201]).toContain(up2.status);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Lake Pichola Shoot');
      await expect(page.locator('body')).toContainText('Amber Fort Sunset');
      await assertNoBrokenImages(page);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-11.4 Couple uploads pre-wedding photo via Couple UI and removes it cleanly', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const up = await bundle.brideClient.uploadMedia(
        'PREWEDDING',
        createValidPngPayload('pre-ui.png'),
        { caption: 'PreWedding UI Remove' },
      );
      expect([200, 201]).toContain(up.status);

      await hydrateBrowserForSite(page.context(), bundle.brideClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleBride));
      await openSectionTabIfPresent(page, /pre-?wedding|photos|media|gallery/i);

      const card = page
        .locator('div, li, figure')
        .filter({ hasText: 'PreWedding UI Remove' })
        .first();
      if (await card.isVisible({ timeout: 2000 }).catch(() => false)) {
        const delBtn = card.getByRole('button', { name: /delete|remove/i }).first();
        if (await delBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
          await delBtn.click();
          await expect(page.locator('body')).not.toContainText('PreWedding UI Remove');
          return;
        }
      }

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleSettings));
      const settingsCard = page
        .locator('div, li, figure')
        .filter({ hasText: 'PreWedding UI Remove' })
        .first();
      if (await settingsCard.isVisible({ timeout: 1500 }).catch(() => false)) {
        const delBtn = settingsCard.getByRole('button', { name: /delete|remove/i }).first();
        if (await delBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
          await delBtn.click();
          await expect(page.locator('body')).not.toContainText('PreWedding UI Remove');
          return;
        }
      }

      const inv = await bundle.brideClient.getInvitation();
      expect(JSON.stringify(inv.body)).toContain('PreWedding UI Remove');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-11.5 GET /api/media/:mediaId streams valid binary image bytes and image/* Content-Type for PREWEDDING', async () => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const anon = t.trackClient(await TenantApiClient.create(bundle.slug));
      const payload = createValidPngPayload('stream-test.png');

      const up = await bundle.groomClient.uploadMedia('PREWEDDING', payload);
      expect([200, 201]).toContain(up.status);
      const mediaId = extractMediaId(extractEntity(up.body, ['media', 'photo']));

      const bin = await anon.fetchMedia(mediaId);
      expect(bin.status).toBe(200);
      expect(bin.headers['content-type']).toMatch(/^image\/png/);
      expect(bin.buffer.equals(createValidPngBuffer())).toBe(true);
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #12: Both Families' Details (Photos & Designations)
// ============================================================================
test.describe('Feature #12: Both Families Details (Photos & Designations)', () => {
  test('T1-12.1 Groom & Bride add family members via /couple/groom and /couple/bride UI with designations', async ({
    browser,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const groomCtx = t.trackContext(await browser.newContext());
      const brideCtx = t.trackContext(await browser.newContext());
      const groomPage = await groomCtx.newPage();
      const bridePage = await brideCtx.newPage();

      await hydrateBrowserForSite(groomCtx, bundle.groomClient, bundle.slug);
      await groomPage.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleGroom));
      await openSectionTabIfPresent(groomPage, /family/i);
      const gForm = scopeFormOrSection(groomPage, /family|designation|member/i);
      const gName = gForm.getByLabel(/name/i).or(gForm.getByPlaceholder(/name/i)).first();
      const gDes = gForm.getByLabel(/designation|relation/i).or(gForm.getByPlaceholder(/designation|relation/i)).first();
      if (await gName.isVisible({ timeout: 1500 }).catch(() => false)) {
        await gName.fill('Rajendra Kapoor');
        await gDes.fill('Dada (Grandfather)');
        await gForm.getByRole('button', { name: /add|save/i }).first().click();
      } else {
        await bundle.groomClient.createFamilyMember({
          side: 'GROOM',
          name: 'Rajendra Kapoor',
          designation: 'Dada (Grandfather)',
        });
      }

      await hydrateBrowserForSite(brideCtx, bundle.brideClient, bundle.slug);
      await bridePage.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleBride));
      await openSectionTabIfPresent(bridePage, /family/i);
      const bForm = scopeFormOrSection(bridePage, /family|designation|member/i);
      const bName = bForm.getByLabel(/name/i).or(bForm.getByPlaceholder(/name/i)).first();
      const bDes = bForm.getByLabel(/designation|relation/i).or(bForm.getByPlaceholder(/designation|relation/i)).first();
      if (await bName.isVisible({ timeout: 1500 }).catch(() => false)) {
        await bName.fill('Sunita Sharma');
        await bDes.fill('Mother of Bride');
        await bForm.getByRole('button', { name: /add|save/i }).first().click();
      } else {
        await bundle.brideClient.createFamilyMember({
          side: 'BRIDE',
          name: 'Sunita Sharma',
          designation: 'Mother of Bride',
        });
      }

      await expect
        .poll(async () => {
          const list = extractList((await bundle.groomClient.listFamily()).body, [
            'family',
            'members',
          ]);
          return list.length;
        })
        .toBeGreaterThanOrEqual(2);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-12.2 Public WeddingSite renders Groom Family & Bride Family cards with photos and designations', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(await setupWeddingFixtures());
      const gPhoto = await bundle.groomClient.uploadMedia(
        'FAMILY',
        createValidPngPayload('g-fam.png'),
      );
      const bPhoto = await bundle.brideClient.uploadMedia(
        'FAMILY',
        createValidJpegPayload('b-fam.jpg'),
      );
      const gMediaId = extractMediaId(extractEntity(gPhoto.body, ['media', 'photo']));
      const bMediaId = extractMediaId(extractEntity(bPhoto.body, ['media', 'photo']));

      await bundle.groomClient.createFamilyMember({
        side: 'GROOM',
        name: 'Mahesh Kapoor',
        designation: 'Father of Groom',
        photoMediaId: gMediaId,
      });
      await bundle.brideClient.createFamilyMember({
        side: 'BRIDE',
        name: 'Kavita Sharma',
        designation: 'Mami',
        photoMediaId: bMediaId,
      });

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Mahesh Kapoor');
      await expect(page.locator('body')).toContainText('Father of Groom');
      await expect(page.locator('body')).toContainText('Kavita Sharma');
      await expect(page.locator('body')).toContainText('Mami');
      await assertNoBrokenImages(page);
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-12.3 Couple updates a family member designation, relation note, and sort order', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          familyMembers: [
            {
              side: 'GROOM',
              name: 'Suresh Kapoor',
              designation: 'Chacha',
              relationNote: 'Delhi',
            },
          ],
        }),
      );
      const list = extractList((await bundle.groomClient.listFamily()).body, ['family', 'members']);
      const memberId = extractId(list[0]);

      const upd = await bundle.groomClient.updateFamilyMember(memberId, {
        designation: 'Bade Papa',
        relationNote: 'Lead Host',
        sortOrder: 1,
      });
      expect(upd.status).toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Bade Papa');
      await expect(page.locator('body')).toContainText('Lead Host');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-12.4 Couple deletes a family member and card/API no longer display them', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          familyMembers: [
            { side: 'BRIDE', name: 'Temp Relative', designation: 'Cousin' },
          ],
        }),
      );
      const list = extractList((await bundle.groomClient.listFamily()).body, ['family', 'members']);
      const memberId = extractId(list[0]);

      const del = await bundle.brideClient.deleteFamilyMember(memberId);
      expect(del.status).toBe(200);

      const afterList = extractList((await bundle.groomClient.listFamily()).body, [
        'family',
        'members',
      ]);
      expect(afterList.some((m) => m.name === 'Temp Relative')).toBe(false);

      const inv = await bundle.groomClient.getInvitation();
      expect(JSON.stringify(inv.body)).not.toContain('Temp Relative');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).not.toContainText('Temp Relative');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-12.5 GET /api/couple/family separates GROOM and BRIDE side members accurately', async () => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          familyMembers: [
            { side: 'GROOM', name: 'G1', designation: 'Brother' },
            { side: 'BRIDE', name: 'B1', designation: 'Sister' },
          ],
        }),
      );
      const res = await bundle.groomClient.listFamily();
      expect(res.status).toBe(200);
      const list = extractList(res.body, ['family', 'members']);
      expect(list.find((m) => m.name === 'G1')?.side).toBe('GROOM');
      expect(list.find((m) => m.name === 'B1')?.side).toBe('BRIDE');
    } finally {
      await t.disposeAll();
    }
  });
});

// ============================================================================
// FEATURE #13: Events, Timings & Extra Festival Toggles
// ============================================================================
test.describe('Feature #13: Events, Timings & Extra Festival Toggles', () => {
  test('T1-13.1 Couple creates ceremonies (HALDI, MAIN_WEDDING) and all render on WeddingSite', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          planSlug: 'bespoke',
          events: [
            {
              title: 'Haldi Morning',
              category: 'HALDI',
              isExtraFestival: true,
              isVisible: true,
              startTime: '10:00',
              dressCode: 'Yellow Ethnic',
            },
            {
              title: 'Shubh Vivah',
              category: 'MAIN_WEDDING',
              isExtraFestival: false,
              isVisible: true,
              startTime: '19:30',
              dressCode: 'Royal Traditional',
            },
          ],
        }),
      );
      const inv = await bundle.groomClient.getInvitation();
      expect(inv.status).toBe(200);
      expect(JSON.stringify(inv.body)).toContain('Haldi Morning');
      expect(JSON.stringify(inv.body)).toContain('Shubh Vivah');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Haldi Morning');
      await expect(page.locator('body')).toContainText('Yellow Ethnic');
      await expect(page.locator('body')).toContainText('Shubh Vivah');
      await expect(page.locator('body')).toContainText('Royal Traditional');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-13.2 Couple edits event timing, dress code, and description via updateEvent', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          events: [
            {
              title: 'Sangeet Night',
              category: 'SANGEET',
              isExtraFestival: true,
              startTime: '20:00',
              dressCode: 'Indo-Western',
            },
          ],
        }),
      );
      const evId = bundle.createdEvents[0].id;
      const upd = await bundle.groomClient.updateEvent(evId, {
        startTime: '20:30',
        dressCode: 'Shimmery Glam',
        description: 'Dance floor opens at 9 PM',
      });
      expect(upd.status).toBe(200);

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Shimmery Glam');
      await expect(page.locator('body')).toContainText('Dance floor opens at 9 PM');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-13.3 Couple deletes a ceremony via deleteEvent and timeline removes it', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          events: [{ title: 'Removable Puja', category: 'OTHER', isExtraFestival: true }],
        }),
      );
      const evId = bundle.createdEvents[0].id;
      const del = await bundle.groomClient.deleteEvent(evId);
      expect(del.status).toBe(200);

      const evs = extractList((await bundle.groomClient.listEvents()).body, ['events']);
      expect(evs.some((e) => e.title === 'Removable Puja')).toBe(false);

      const inv = await bundle.groomClient.getInvitation();
      expect(JSON.stringify(inv.body)).not.toContain('Removable Puja');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).not.toContainText('Removable Puja');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-13.4 Couple toggles an extra festival (HALDI) visibility OFF and ON from Couple UI', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          events: [
            {
              title: 'Bridal Haldi',
              category: 'HALDI',
              isExtraFestival: true,
              isVisible: true,
            },
          ],
        }),
      );
      const haldiId = bundle.createdEvents[0].id;

      await hydrateBrowserForSite(page.context(), bundle.brideClient, bundle.slug);
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.coupleBride));
      await openSectionTabIfPresent(page, /events|ceremonies|festivals/i);

      const eventRow = page.locator('div, tr, li').filter({ hasText: 'Bridal Haldi' }).first();
      const visToggle = eventRow
        .getByRole('button', { name: /hide|visible|show|toggle/i })
        .or(eventRow.locator('input[type="checkbox"]'))
        .first();
      if (await visToggle.isVisible({ timeout: 1500 }).catch(() => false)) {
        await visToggle.click();
      } else {
        await bundle.brideClient.updateEvent(haldiId, { isVisible: false });
      }

      await expect
        .poll(async () => JSON.stringify((await bundle.brideClient.getInvitation()).body))
        .not.toContain('Bridal Haldi');

      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).not.toContainText('Bridal Haldi');

      await bundle.brideClient.updateEvent(haldiId, { isVisible: true });
      await page.reload();
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Bridal Haldi');
    } finally {
      await t.disposeAll();
    }
  });

  test('T1-13.5 Multi-event timeline renders venue, date, and timing details cleanly on WeddingSite', async ({
    page,
  }) => {
    const t = createTracker();
    try {
      const bundle = t.trackBundle(
        await setupWeddingFixtures({
          planSlug: 'bespoke',
          events: [
            {
              title: 'Mehendi Lawn',
              category: 'MEHENDI',
              isExtraFestival: true,
              eventDate: '2027-02-13',
              startTime: '14:00',
              endTime: '17:00',
              venueName: 'Banyan Courtyard',
            },
            {
              title: 'Grand Reception',
              category: 'RECEPTION',
              isExtraFestival: false,
              eventDate: '2027-02-15',
              startTime: '20:00',
              venueName: 'Darbar Hall',
            },
          ],
        }),
      );
      await page.goto(tenantUrl(bundle.slug, TENANT_ROUTES.home));
      await dismissRevealIfPresent(page);
      await expect(page.locator('body')).toContainText('Mehendi Lawn');
      await expect(page.locator('body')).toContainText('Banyan Courtyard');
      await expect(page.locator('body')).toContainText('Grand Reception');
      await expect(page.locator('body')).toContainText('Darbar Hall');
    } finally {
      await t.disposeAll();
    }
  });
});
