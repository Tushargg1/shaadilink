function parseE2ePort(): number {
  const raw = (process.env.E2E_PORT || process.env.PORT || '').trim();
  if (!raw) return 4173;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && Number.isInteger(parsed) && parsed >= 1 && parsed <= 65535
    ? parsed
    : 4173;
}

export const E2E_PORT: number = parseE2ePort();
export const BASE_DOMAIN: string = process.env.APP_BASE_DOMAIN || 'wedding.com';

export const APEX_ROUTES = {
  home: '/',
  admin: '/admin',
} as const;

export const TENANT_ROUTES = {
  home: '/',
  guestAccess: '/guest-access',
  galleries: '/galleries',
  rsvp: '/rsvp',
  coupleLogin: '/couple/login',
  coupleGroom: '/couple/groom',
  coupleBride: '/couple/bride',
  coupleSettings: '/couple/settings',
  scanner: '/scanner',
} as const;

export function getPort(): number {
  return E2E_PORT;
}

function normalizePath(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  if (pathname.startsWith('?')) return `/${pathname}`;
  return pathname.startsWith('/') ? pathname.replace(/^\/+/, '/') : `/${pathname}`;
}

/**
 * Browser URL for the platform apex (`/` landing page, `/admin` portal).
 * Uses `http://localhost:<port>` consistently so Chromium's host-only cookies
 * (`shaadi_platform_sid`) share the same origin across apex navigations.
 */
export function apexUrl(pathname = '/'): string {
  return `http://localhost:${E2E_PORT}${normalizePath(pathname)}`;
}

/**
 * Browser URL for a couple tenant subdomain (`http://<slug>.localhost:<port>/...`).
 * Chromium resolves `*.localhost` natively to loopback without `/etc/hosts`.
 * Do NOT pass `<slug>.localhost` to Node `fetch` or Playwright `APIRequestContext` on Windows.
 */
export function tenantUrl(slug: string, pathname = '/'): string {
  return `http://${slug}.localhost:${E2E_PORT}${normalizePath(pathname)}`;
}

/**
 * Browser URL for the path-slug fallback (`/t/<slug>/...`) on apex localhost.
 */
export function tenantPathUrl(slug: string, pathname = '/'): string {
  const norm = normalizePath(pathname);
  return norm === '/'
    ? `http://localhost:${E2E_PORT}/t/${slug}`
    : `http://localhost:${E2E_PORT}/t/${slug}${norm}`;
}

export const pathTenantUrl = tenantPathUrl;

/**
 * Base URL for Playwright `APIRequestContext` (`http://127.0.0.1:<port>`).
 * Avoids Windows `ENOTFOUND` on `*.localhost` and `::1` mismatch on `localhost`.
 */
export function apiBaseUrl(): string {
  return `http://127.0.0.1:${E2E_PORT}`;
}

function mergeHostHeaders(
  defaultHost: string,
  extra?: Record<string, string>,
): Record<string, string> {
  if (!extra) {
    return {
      Host: defaultHost,
      'X-Forwarded-Host': defaultHost,
    };
  }

  let resolvedHost = defaultHost;
  let resolvedForwardedHost: string | undefined;
  const rest: Record<string, string> = {};

  for (const [key, value] of Object.entries(extra)) {
    const lower = key.toLowerCase();
    if (lower === 'host') {
      resolvedHost = value;
    } else if (lower === 'x-forwarded-host') {
      resolvedForwardedHost = value;
    } else {
      rest[key] = value;
    }
  }

  return {
    Host: resolvedHost,
    'X-Forwarded-Host': resolvedForwardedHost ?? resolvedHost,
    ...rest,
  };
}

/**
 * Headers for Playwright `APIRequestContext` targeting a specific tenant subdomain.
 * Sends both `Host` and `X-Forwarded-Host` as `<slug>.localhost:<port>`.
 * IMPORTANT: Always use a dedicated `APIRequestContext` per actor/tenant because
 * Playwright keys `APIRequestContext` cookies by URL hostname (`127.0.0.1`), not `Host`.
 */
export function tenantHeaders(
  slug: string,
  extra?: Record<string, string>,
): Record<string, string> {
  return mergeHostHeaders(`${slug}.localhost:${E2E_PORT}`, extra);
}

/**
 * Headers for Playwright `APIRequestContext` targeting the platform apex.
 */
export function apexHeaders(extra?: Record<string, string>): Record<string, string> {
  return mergeHostHeaders(`localhost:${E2E_PORT}`, extra);
}

/**
 * Path-prefix API helper (`/api/t/<slug>/...`) for fallback routing tests.
 */
export function tenantApiPath(slug: string, apiPath: string): string {
  const norm = normalizePath(apiPath);
  return `/api/t/${slug}${norm === '/' ? '' : norm}`;
}
