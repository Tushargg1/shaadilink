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

export function safeHref(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/uploads/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function buildWhatsAppInviteUrl(opts: {
  phoneRaw: string;
  guestName: string;
  weddingTitle: string;
  siteUrl: string;
}): string {
  const digits = opts.phoneRaw.replace(/\D/g, '');
  const waPhone = digits.length === 10 ? `91${digits}` : digits;
  const text = `Namaste ${opts.guestName}! You are warmly invited to *${opts.weddingTitle}*.\n\nOpen your invitation & RSVP here:\n${opts.siteUrl}\n\nLog in using:\nName: ${opts.guestName}\nPhone: ${opts.phoneRaw}`;
  return waPhone
    ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
}

export function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>,
): void {
  const escapeCell = (v: string | number | null | undefined) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function getUrlParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(key);
}

export function setUrlParams(
  updates: Record<string, string | null | undefined>,
): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  let changed = false;
  for (const [key, val] of Object.entries(updates)) {
    const prev = url.searchParams.get(key);
    if (val === null || val === undefined || val === '') {
      if (prev !== null) {
        url.searchParams.delete(key);
        changed = true;
      }
    } else if (prev !== val) {
      url.searchParams.set(key, val);
      changed = true;
    }
  }
  if (changed) {
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }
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
