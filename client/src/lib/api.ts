export class ApiClientError extends Error {
  readonly status: number;
  readonly error: string;
  readonly details?: unknown;

  constructor(
    status: number,
    error: string,
    message?: string,
    details?: unknown,
  ) {
    super(message || error);
    this.name = 'ApiClientError';
    this.status = status;
    this.error = error;
    this.details = details;
  }
}

export function getPathTenantSlug(pathname?: string): string | null {
  const path =
    pathname ??
    (typeof window !== 'undefined' ? window.location.pathname : '/');
  const match = path.match(/^\/t\/([^/]+)(?:\/|$)/);
  if (!match) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]).trim().toLowerCase();
  } catch {
    return match[1].trim().toLowerCase();
  }
}

export function toApiPath(apiPath: string, pathname?: string): string {
  const slug = getPathTenantSlug(pathname);
  if (
    slug &&
    apiPath.startsWith('/api/') &&
    !apiPath.startsWith('/api/t/')
  ) {
    return `/api/t/${encodeURIComponent(slug)}${apiPath.slice(4)}`;
  }
  return apiPath;
}

export function toTenantHref(subPath: string, pathname?: string): string {
  const slug = getPathTenantSlug(pathname);
  const normalized = subPath.startsWith('/') ? subPath : `/${subPath}`;
  if (!slug) {
    return normalized;
  }
  if (normalized === '/') {
    return `/t/${encodeURIComponent(slug)}`;
  }
  return `/t/${encodeURIComponent(slug)}${normalized}`;
}

export async function apiFetch<T>(
  apiPath: string,
  init: RequestInit = {},
): Promise<T> {
  const url = toApiPath(apiPath);
  const headers = new Headers(init.headers);
  if (
    init.body !== undefined &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers,
  });

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errCode =
      typeof data?.error === 'string' ? data.error : `HTTP_${res.status}`;
    const errMsg =
      typeof data?.message === 'string' ? data.message : errCode;
    throw new ApiClientError(res.status, errCode, errMsg, data);
  }

  return data as T;
}
