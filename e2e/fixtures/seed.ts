import crypto from 'node:crypto';
import type { APIRequestContext, BrowserContext } from '@playwright/test';
import {
  AdminApiClient,
  TenantApiClient,
  hydrateBrowserSession,
  type FeatureKey,
  type GatingConfig,
} from './api.js';
import { createValidPngPayload } from './media.js';
import { TENANT_ROUTES, tenantUrl } from './urls.js';

export { hydrateBrowserSession };
export type { FeatureKey, GatingConfig };

const RESERVED_SLUGS = new Set(['www', 'admin', 'api', 'app', 'static', 'assets']);

export interface PlanDto {
  id: string;
  slug: string;
  name: string;
  priceInr?: number;
  maxEvents?: number;
  maxGuests?: number;
  maxPhotos?: number;
  features?: Record<string, boolean>;
  isActive?: boolean;
}

export interface ProvisionCoupleInput {
  slug?: string;
  title?: string;
  groomName?: string;
  brideName?: string;
  weddingDate?: string;
  city?: string;
  planSlug?: 'essential' | 'premium' | 'bespoke' | string;
  planId?: string;
  status?: 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
  groomEmail?: string;
  groomPassword?: string;
  brideEmail?: string;
  bridePassword?: string;
  scannerEmail?: string;
  scannerPassword?: string;
  adminOverrides?: Partial<Record<FeatureKey, boolean | null>>;
}

export interface ProvisionedCoupleSite {
  tenant: {
    id: string;
    slug: string;
    title: string;
    groomName: string;
    brideName: string;
    planId: string;
    status: string;
    [key: string]: unknown;
  };
  slug: string;
  planId: string;
  urls: {
    home: string;
    guestAccess: string;
    galleries: string;
    rsvp: string;
    coupleLogin: string;
    groomPortal: string;
    bridePortal: string;
    coupleSettings: string;
    scanner: string;
  };
  credentials: {
    groom: { email: string; password: string };
    bride: { email: string; password: string };
    scanner: { email: string; password: string };
  };
}

export interface SetupWeddingOptions extends ProvisionCoupleInput {
  featureToggles?: Partial<Record<FeatureKey, boolean>>;
  gatingConfig?: Partial<GatingConfig>;
  themePreset?: string;
  events?: Array<{
    title: string;
    category: 'MAIN_WEDDING' | 'HALDI' | 'MEHENDI' | 'SANGEET' | 'RECEPTION' | 'OTHER';
    isExtraFestival?: boolean;
    isVisible?: boolean;
    eventDate?: string;
    startTime?: string;
    endTime?: string;
    venueName?: string;
    venueAddress?: string;
    mapUrl?: string;
    latitude?: number;
    longitude?: number;
    dressCode?: string;
    description?: string;
  }>;
  familyMembers?: Array<{
    side: 'GROOM' | 'BRIDE';
    name: string;
    designation: string;
    relationNote?: string;
  }>;
  guests?: Array<{
    fullName: string;
    phone: string;
    side?: 'GROOM' | 'BRIDE' | 'BOTH';
    maxPartySize?: number;
  }>;
  seedMainGalleryCount?: number;
}

export interface WeddingFixtureBundle extends ProvisionedCoupleSite {
  adminClient: AdminApiClient;
  groomClient: TenantApiClient;
  brideClient: TenantApiClient;
  scannerClient: TenantApiClient;
  guestClients: Map<string, TenantApiClient>;
  adminRequest: APIRequestContext;
  groomRequest: APIRequestContext;
  brideRequest: APIRequestContext;
  scannerRequest: APIRequestContext;
  guestRequests: Map<string, APIRequestContext>;
  createdEvents: Array<{ id: string; title: string; category: string }>;
  createdGuests: Array<{ id: string; fullName: string; phone: string }>;
  createdMainMediaIds: string[];
  cleanup: () => Promise<void>;
}

function asAdminClient(admin: AdminApiClient | APIRequestContext): AdminApiClient {
  return admin instanceof AdminApiClient ? admin : AdminApiClient.fromContext(admin);
}

/**
 * Generates a collision-free lowercase `[a-z0-9-]` subdomain slug (<= 45 chars),
 * avoiding reserved platform slugs (`www`, `admin`, `api`, `app`, `static`, `assets`).
 */
export function uniqueSlug(prefix = 'shaadi'): string {
  const cleaned = prefix
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 18);
  const safePrefix = !cleaned || RESERVED_SLUGS.has(cleaned) ? 'shaadi' : cleaned;
  const workerIdx = process.env.TEST_PARALLEL_INDEX || '0';
  const ts = Date.now().toString(36).slice(-5);
  const rand = crypto.randomBytes(3).toString('hex');
  return `${safePrefix}-${workerIdx}-${ts}-${rand}`.slice(0, 45).replace(/-+$/g, '');
}

/**
 * Logs in as Platform Admin via opaque-box HTTP (`POST /api/auth/platform/login`).
 */
export async function loginAsPlatformAdmin(
  existing?: AdminApiClient,
): Promise<{ client: AdminApiClient; request: APIRequestContext; user: any }> {
  const client = existing ?? (await AdminApiClient.create());
  const email =
    process.env.E2E_ADMIN_EMAIL ||
    process.env.SEED_ADMIN_EMAIL ||
    process.env.ADMIN_EMAIL ||
    'admin@shaadilink.in';
  const password =
    process.env.E2E_ADMIN_PASSWORD ||
    process.env.SEED_ADMIN_PASSWORD ||
    process.env.ADMIN_PASSWORD ||
    'Admin@1234';

  const res = await client.login(email, password);
  if (!res.ok) {
    if (!existing) await client.dispose();
    throw new Error(
      `Platform admin login failed for ${email}: HTTP ${res.status} — ${res.rawText}`,
    );
  }
  const user = res.body?.user ?? res.body;
  return { client, request: client.rawContext, user };
}

export async function loginPlatformAdmin(): Promise<AdminApiClient> {
  const { client } = await loginAsPlatformAdmin();
  return client;
}

function extractPlans(body: any): PlanDto[] {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.plans)) return body.plans;
  return [];
}

export async function resolveSeededPlans(
  admin: AdminApiClient | APIRequestContext,
): Promise<{ essential: PlanDto; premium: PlanDto; bespoke: PlanDto; all: PlanDto[] }> {
  const client = asAdminClient(admin);
  const res = await client.listPlans();
  if (!res.ok) {
    throw new Error(`Failed to list plans: HTTP ${res.status} — ${res.rawText}`);
  }
  const plans = extractPlans(res.body);
  const findBySlugOrName = (target: string): PlanDto => {
    const lower = target.toLowerCase();
    const match = plans.find(
      (p) => p.slug?.toLowerCase() === lower || p.name?.toLowerCase() === lower,
    );
    if (!match) {
      throw new Error(
        `Seeded plan '${target}' not found in /api/admin/plans. Found: ${plans
          .map((p) => p.slug || p.name)
          .join(', ')}`,
      );
    }
    return match;
  };
  return {
    essential: findBySlugOrName('essential'),
    premium: findBySlugOrName('premium'),
    bespoke: findBySlugOrName('bespoke'),
    all: plans,
  };
}

export async function resolvePlanId(
  admin: AdminApiClient | APIRequestContext,
  planSlug: string,
): Promise<string> {
  const client = asAdminClient(admin);
  const res = await client.listPlans();
  if (!res.ok) {
    throw new Error(`Failed to list plans: HTTP ${res.status} — ${res.rawText}`);
  }
  const plans = extractPlans(res.body);
  const lower = planSlug.toLowerCase();
  const match = plans.find(
    (p) => p.slug?.toLowerCase() === lower || p.name?.toLowerCase() === lower,
  );
  if (!match) {
    throw new Error(
      `Plan '${planSlug}' not found via GET /api/admin/plans. Available: ${plans
        .map((p) => `${p.slug}(${p.id})`)
        .join(', ')}`,
    );
  }
  return match.id;
}

export async function provisionCoupleSite(
  admin: AdminApiClient | APIRequestContext,
  input: ProvisionCoupleInput = {},
): Promise<ProvisionedCoupleSite> {
  const client = asAdminClient(admin);
  const slug = input.slug || uniqueSlug('shaadi');
  const planId = input.planId || (await resolvePlanId(client, input.planSlug || 'premium'));

  const groomEmail = input.groomEmail || `groom+${slug}@shaadilink.test`;
  const groomPassword = input.groomPassword || 'GroomPass@123';
  const brideEmail = input.brideEmail || `bride+${slug}@shaadilink.test`;
  const bridePassword = input.bridePassword || 'BridePass@123';
  const scannerEmail = input.scannerEmail || `scanner+${slug}@shaadilink.test`;
  const scannerPassword = input.scannerPassword || 'ScannerPass@123';

  const payload: Record<string, unknown> = {
    slug,
    title: input.title || `Shaadi ${slug}`,
    groomName: input.groomName || 'Aman Kapoor',
    brideName: input.brideName || 'Annu Sharma',
    weddingDate: input.weddingDate || '2027-02-14',
    city: input.city || 'Udaipur',
    planId,
    groomEmail,
    groomPassword,
    brideEmail,
    bridePassword,
    scannerEmail,
    scannerPassword,
  };
  if (input.status) payload.status = input.status;

  const createRes = await client.createTenant(payload);
  if (!createRes.ok) {
    throw new Error(
      `POST /api/admin/tenants failed for '${slug}': HTTP ${createRes.status} — ${createRes.rawText}`,
    );
  }

  let tenant = createRes.body?.tenant ?? createRes.body;

  if (input.adminOverrides && Object.keys(input.adminOverrides).length > 0) {
    const overrideRes = await client.setTenantOverrides(tenant.id, input.adminOverrides);
    if (!overrideRes.ok) {
      throw new Error(
        `PATCH /api/admin/tenants/${tenant.id}/overrides failed: HTTP ${overrideRes.status} — ${overrideRes.rawText}`,
      );
    }
    if (overrideRes.body?.tenant) {
      tenant = overrideRes.body.tenant;
    }
  }

  return {
    tenant,
    slug,
    planId,
    urls: {
      home: tenantUrl(slug, TENANT_ROUTES.home),
      guestAccess: tenantUrl(slug, TENANT_ROUTES.guestAccess),
      galleries: tenantUrl(slug, TENANT_ROUTES.galleries),
      rsvp: tenantUrl(slug, TENANT_ROUTES.rsvp),
      coupleLogin: tenantUrl(slug, TENANT_ROUTES.coupleLogin),
      groomPortal: tenantUrl(slug, TENANT_ROUTES.coupleGroom),
      bridePortal: tenantUrl(slug, TENANT_ROUTES.coupleBride),
      coupleSettings: tenantUrl(slug, TENANT_ROUTES.coupleSettings),
      scanner: tenantUrl(slug, TENANT_ROUTES.scanner),
    },
    credentials: {
      groom: { email: groomEmail, password: groomPassword },
      bride: { email: brideEmail, password: bridePassword },
      scanner: { email: scannerEmail, password: scannerPassword },
    },
  };
}

export const provisionTenantViaAdmin = provisionCoupleSite;

export async function loginCoupleViaApi(
  slug: string,
  role: 'GROOM' | 'BRIDE' | 'SCANNER',
  credentials: { email: string; password: string },
): Promise<{ client: TenantApiClient; request: APIRequestContext; user: any }> {
  const client = await TenantApiClient.create(slug);
  const res = await client.coupleLogin(credentials.email, credentials.password);
  if (!res.ok) {
    await client.dispose();
    throw new Error(
      `Couple (${role}) login failed on '${slug}' for ${credentials.email}: HTTP ${res.status} — ${res.rawText}`,
    );
  }
  const user = res.body?.user ?? res.body;
  return { client, request: client.rawContext, user };
}

export async function loginGuestViaApi(
  slug: string,
  guest: { name: string; phone: string },
): Promise<{ client: TenantApiClient; request: APIRequestContext; guest: any }> {
  const client = await TenantApiClient.create(slug);
  const res = await client.guestLogin(guest.name, guest.phone);
  if (!res.ok) {
    await client.dispose();
    throw new Error(
      `Guest login failed on '${slug}' for ${guest.name}: HTTP ${res.status} — ${res.rawText}`,
    );
  }
  const loggedGuest = res.body?.guest ?? res.body;
  return { client, request: client.rawContext, guest: loggedGuest };
}

export async function setupWeddingFixtures(
  options: SetupWeddingOptions = {},
): Promise<WeddingFixtureBundle> {
  let adminClient: AdminApiClient | undefined;
  let groomClient: TenantApiClient | undefined;
  let brideClient: TenantApiClient | undefined;
  let scannerClient: TenantApiClient | undefined;

  const guestClients = new Map<string, TenantApiClient>();
  const guestRequests = new Map<string, APIRequestContext>();
  const createdEvents: Array<{ id: string; title: string; category: string }> = [];
  const createdGuests: Array<{ id: string; fullName: string; phone: string }> = [];
  const createdMainMediaIds: string[] = [];

  const cleanup = async () => {
    const disposals: Array<Promise<void>> = [];
    if (adminClient) disposals.push(adminClient.dispose());
    if (groomClient) disposals.push(groomClient.dispose());
    if (brideClient) disposals.push(brideClient.dispose());
    if (scannerClient) disposals.push(scannerClient.dispose());
    for (const gc of guestClients.values()) {
      disposals.push(gc.dispose());
    }
    await Promise.allSettled(disposals);
  };

  try {
    const adminLogin = await loginAsPlatformAdmin();
    adminClient = adminLogin.client;
    const provisioned = await provisionCoupleSite(adminClient, options);
    const { slug, credentials } = provisioned;

    const groomLogin = await loginCoupleViaApi(slug, 'GROOM', credentials.groom);
    groomClient = groomLogin.client;
    const brideLogin = await loginCoupleViaApi(slug, 'BRIDE', credentials.bride);
    brideClient = brideLogin.client;
    const scannerLogin = await loginCoupleViaApi(slug, 'SCANNER', credentials.scanner);
    scannerClient = scannerLogin.client;
    if (options.featureToggles && Object.keys(options.featureToggles).length > 0) {
      const featRes = await groomClient.updateFeatures(options.featureToggles);
      if (!featRes.ok) {
        throw new Error(
          `PATCH /api/couple/features failed on '${slug}': HTTP ${featRes.status} — ${featRes.rawText}`,
        );
      }
    }

    if (options.gatingConfig && Object.keys(options.gatingConfig).length > 0) {
      const gateRes = await groomClient.updateGating(options.gatingConfig);
      if (!gateRes.ok) {
        throw new Error(
          `PATCH /api/couple/gating failed on '${slug}': HTTP ${gateRes.status} — ${gateRes.rawText}`,
        );
      }
    }

    if (options.themePreset) {
      const themeRes = await groomClient.updateSettings({ themePreset: options.themePreset });
      if (!themeRes.ok) {
        throw new Error(
          `PATCH /api/couple/settings failed on '${slug}': HTTP ${themeRes.status} — ${themeRes.rawText}`,
        );
      }
    }

    if (options.events) {
      for (const ev of options.events) {
        const evRes = await groomClient.createEvent({
          title: ev.title,
          category: ev.category,
          isExtraFestival: ev.isExtraFestival ?? false,
          isVisible: ev.isVisible ?? true,
          eventDate: ev.eventDate ?? '2027-02-14',
          startTime: ev.startTime ?? '18:00',
          endTime: ev.endTime,
          venueName: ev.venueName ?? 'City Palace Courtyard',
          venueAddress: ev.venueAddress ?? 'Old City, Udaipur',
          mapUrl: ev.mapUrl,
          latitude: ev.latitude,
          longitude: ev.longitude,
          dressCode: ev.dressCode,
          description: ev.description,
        });
        if (!evRes.ok) {
          throw new Error(
            `POST /api/couple/events failed on '${slug}': HTTP ${evRes.status} — ${evRes.rawText}`,
          );
        }
        const created = evRes.body?.event ?? evRes.body;
        createdEvents.push({
          id: created.id,
          title: created.title ?? ev.title,
          category: created.category ?? ev.category,
        });
      }
    }

    if (options.familyMembers) {
      for (const member of options.familyMembers) {
        const famClient = member.side === 'BRIDE' ? brideClient : groomClient;
        const famRes = await famClient.createFamilyMember(member);
        if (!famRes.ok) {
          throw new Error(
            `POST /api/couple/family failed on '${slug}': HTTP ${famRes.status} — ${famRes.rawText}`,
          );
        }
      }
    }

    if (options.guests) {
      for (const g of options.guests) {
        const guestRes = await groomClient.createGuest(g);
        if (!guestRes.ok) {
          throw new Error(
            `POST /api/couple/guests failed on '${slug}': HTTP ${guestRes.status} — ${guestRes.rawText}`,
          );
        }
        const created = guestRes.body?.guest ?? guestRes.body;
        createdGuests.push({
          id: created.id,
          fullName: created.fullName ?? g.fullName,
          phone: created.phoneRaw ?? g.phone,
        });
      }
    }

    if (options.seedMainGalleryCount && options.seedMainGalleryCount > 0) {
      for (let i = 0; i < options.seedMainGalleryCount; i++) {
        const photoRes = await groomClient.uploadMainPhoto(
          createValidPngPayload(`main-${i + 1}.png`),
          { caption: `Seeded Wedding Photo ${i + 1}` },
        );
        if (!photoRes.ok) {
          throw new Error(
            `POST /api/galleries/main/photos failed on '${slug}': HTTP ${photoRes.status} — ${photoRes.rawText}`,
          );
        }
        const photo = photoRes.body?.photo ?? photoRes.body?.media ?? photoRes.body;
        if (photo?.id) createdMainMediaIds.push(photo.id);
      }
    }

    return {
      ...provisioned,
      adminClient,
      groomClient,
      brideClient,
      scannerClient,
      guestClients,
      adminRequest: adminClient.rawContext,
      groomRequest: groomClient.rawContext,
      brideRequest: brideClient.rawContext,
      scannerRequest: scannerClient.rawContext,
      guestRequests,
      createdEvents,
      createdGuests,
      createdMainMediaIds,
      cleanup,
    };
  } catch (err) {
    await cleanup();
    throw err;
  }
}

export async function hydrateBrowserForSite(
  browserContext: BrowserContext,
  client: TenantApiClient | AdminApiClient | APIRequestContext,
  slug: string,
): Promise<void> {
  await hydrateBrowserSession(browserContext, client, tenantUrl(slug, '/'));
}
