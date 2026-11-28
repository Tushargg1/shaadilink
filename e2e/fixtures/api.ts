import http from 'node:http';
import {
  request,
  type APIRequestContext,
  type APIResponse,
  type BrowserContext,
} from '@playwright/test';
import type { UploadFilePayload } from './media.js';
import {
  E2E_PORT,
  apiBaseUrl,
  apexHeaders,
  apexUrl,
  tenantHeaders,
  tenantUrl,
} from './urls.js';

export type FeatureKey =
  | 'extra_festivals'
  | 'family_details'
  | 'prewedding_gallery'
  | 'live_updates'
  | 'guest_gating'
  | 'main_gallery'
  | 'visitor_gallery'
  | 'rsvp_passes';

export interface GatingConfig {
  invitationCard: boolean;
  liveUpdates: boolean;
  mainGallery: boolean;
  visitorGallery: boolean;
  visitorUpload: boolean;
  rsvpPasses: boolean;
}

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface ApiResult<T = any> {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  body: T;
  rawText: string;
  response: APIResponse;
}

export interface BinaryResult {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  buffer: Buffer;
  response: APIResponse;
}

export interface SseEvent {
  id?: string;
  event?: string;
  data: string;
}

export interface SseStreamResult {
  status: number;
  ok: boolean;
  headers: Record<string, string | string[] | undefined>;
  rawText: string;
  events: SseEvent[];
}

export interface ApiRequestOptions {
  data?: unknown;
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean>;
  multipart?: Record<string, string | number | boolean | UploadFilePayload>;
  timeout?: number;
}

async function toApiResult<T = any>(response: APIResponse): Promise<ApiResult<T>> {
  const rawText = await response.text();
  let body: unknown = null;
  if (rawText.trim().length > 0) {
    try {
      body = JSON.parse(rawText);
    } catch {
      body = rawText;
    }
  }
  return {
    status: response.status(),
    ok: response.ok(),
    headers: response.headers(),
    body: body as T,
    rawText,
    response,
  };
}

function withSyncedForwardedHost(
  headers?: Record<string, string>,
): Record<string, string> | undefined {
  if (!headers) return undefined;
  const keys = Object.keys(headers);
  const hostKey = keys.find((k) => k.toLowerCase() === 'host');
  if (!hostKey) return headers;
  const hasForwardedHost = keys.some((k) => k.toLowerCase() === 'x-forwarded-host');
  if (hasForwardedHost) return headers;
  return {
    ...headers,
    'X-Forwarded-Host': headers[hostKey],
  };
}

function mergeRequestHeaders(
  baseHeaders: Record<string, string>,
  cookieHeader: string,
  overrideHeaders?: Record<string, string>,
): Record<string, string> {
  const merged = new Map<string, { key: string; value: string }>();
  for (const [k, v] of Object.entries(baseHeaders)) {
    merged.set(k.toLowerCase(), { key: k, value: v });
  }
  merged.set('cookie', { key: 'Cookie', value: cookieHeader });
  const syncedOverride = withSyncedForwardedHost(overrideHeaders);
  if (syncedOverride) {
    for (const [k, v] of Object.entries(syncedOverride)) {
      merged.set(k.toLowerCase(), { key: k, value: v });
    }
  }
  const result: Record<string, string> = {};
  for (const { key, value } of merged.values()) {
    result[key] = value;
  }
  return result;
}

async function dispatchRequest(
  ctx: APIRequestContext,
  method: HttpMethod,
  urlPath: string,
  options?: ApiRequestOptions,
): Promise<APIResponse> {
  const reqOpts: Parameters<APIRequestContext['fetch']>[1] = {
    method,
    headers: withSyncedForwardedHost(options?.headers),
    params: options?.params,
    timeout: options?.timeout,
  };
  if (options?.multipart !== undefined) {
    reqOpts.multipart = options.multipart;
  } else if (options?.data !== undefined) {
    reqOpts.data = options.data;
  }
  return ctx.fetch(urlPath, reqOpts);
}

function parseSseFrames(raw: string, completeOnly = false): SseEvent[] {
  const normalized = raw.replace(/\r\n/g, '\n');
  const parts = normalized.split('\n\n');
  const blocks = completeOnly ? parts.slice(0, -1) : parts;
  const events: SseEvent[] = [];
  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    const lines = trimmed.split('\n');
    let id: string | undefined;
    let event: string | undefined;
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith(':')) continue;
      const sep = line.indexOf(':');
      const field = sep === -1 ? line : line.slice(0, sep);
      const val = sep === -1 ? '' : line.slice(sep + 1).replace(/^ /, '');
      if (field === 'id') id = val;
      else if (field === 'event') event = val;
      else if (field === 'data') dataLines.push(val);
    }
    if (dataLines.length > 0 || event !== undefined || id !== undefined) {
      events.push({ id, event, data: dataLines.join('\n') });
    }
  }
  return events;
}

export async function hydrateBrowserSession(
  browserContext: BrowserContext,
  source: AdminApiClient | TenantApiClient | APIRequestContext,
  targetOriginUrl: string,
): Promise<void> {
  const apiCtx =
    source instanceof AdminApiClient || source instanceof TenantApiClient
      ? source.rawContext
      : source;
  const state = await apiCtx.storageState();
  if (!state.cookies || state.cookies.length === 0) return;

  const origin = `${new URL(targetOriginUrl).origin}/`;
  await browserContext.addCookies(
    state.cookies.map((c) => ({
      name: c.name,
      value: c.value,
      url: origin,
      httpOnly: c.httpOnly,
      secure: c.secure,
      sameSite: c.sameSite,
      expires: c.expires,
    })),
  );
}

export class AdminApiClient {
  private readonly context: APIRequestContext;
  private readonly baseHeaders: Record<string, string>;

  private constructor(context: APIRequestContext, baseHeaders: Record<string, string>) {
    this.context = context;
    this.baseHeaders = baseHeaders;
  }

  static async create(extraHeaders?: Record<string, string>): Promise<AdminApiClient> {
    const headers = apexHeaders(extraHeaders);
    const ctx = await request.newContext({
      baseURL: apiBaseUrl(),
      extraHTTPHeaders: headers,
    });
    return new AdminApiClient(ctx, headers);
  }

  static fromContext(
    context: APIRequestContext,
    extraHeaders?: Record<string, string>,
  ): AdminApiClient {
    return new AdminApiClient(context, apexHeaders(extraHeaders));
  }

  get rawContext(): APIRequestContext {
    return this.context;
  }

  async dispose(): Promise<void> {
    await this.context.dispose();
  }

  async getCookieHeader(): Promise<string> {
    const state = await this.context.storageState();
    return state.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  }

  async hydrateBrowserCookies(
    browserContext: BrowserContext,
    originUrl = apexUrl('/'),
  ): Promise<void> {
    const resolvedOrigin =
      originUrl.startsWith('http://') || originUrl.startsWith('https://')
        ? originUrl
        : apexUrl(originUrl);
    await hydrateBrowserSession(browserContext, this.context, resolvedOrigin);
  }

  async request<T = any>(
    method: HttpMethod,
    urlPath: string,
    options?: ApiRequestOptions,
  ): Promise<ApiResult<T>> {
    const res = await dispatchRequest(this.context, method, urlPath, options);
    return toApiResult<T>(res);
  }

  async requestWithRawCookie<T = any>(
    method: HttpMethod,
    urlPath: string,
    cookieHeader: string,
    options?: ApiRequestOptions,
  ): Promise<ApiResult<T>> {
    const ephemeral = await request.newContext({
      baseURL: apiBaseUrl(),
      extraHTTPHeaders: mergeRequestHeaders(this.baseHeaders, cookieHeader, options?.headers),
    });
    try {
      const res = await dispatchRequest(ephemeral, method, urlPath, {
        ...options,
        headers: undefined,
      });
      return await toApiResult<T>(res);
    } finally {
      await ephemeral.dispose();
    }
  }

  health(): Promise<ApiResult<{ ok: boolean }>> {
    return this.request('GET', '/api/health');
  }

  bootstrap(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/tenant/bootstrap');
  }

  authMe(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/auth/me');
  }

  login(email: string, password: string): Promise<ApiResult<any>> {
    return this.request('POST', '/api/auth/platform/login', {
      data: { email, password },
    });
  }

  logout(): Promise<ApiResult<any>> {
    return this.request('POST', '/api/auth/logout');
  }

  listPlans(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/admin/plans');
  }

  createPlan(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/admin/plans', { data: body });
  }

  updatePlan(id: string, body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('PATCH', `/api/admin/plans/${id}`, { data: body });
  }

  listTenants(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/admin/tenants');
  }

  createTenant(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/admin/tenants', { data: body });
  }

  updateTenant(id: string, body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('PATCH', `/api/admin/tenants/${id}`, { data: body });
  }

  setTenantOverrides(
    id: string,
    overrides: Partial<Record<FeatureKey, boolean | null>>,
  ): Promise<ApiResult<any>> {
    return this.request('PATCH', `/api/admin/tenants/${id}/overrides`, {
      data: { overrides },
    });
  }

  createTenantUser(id: string, body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', `/api/admin/tenants/${id}/users`, { data: body });
  }
}

export class TenantApiClient {
  readonly slug: string;
  private readonly context: APIRequestContext;
  private readonly baseHeaders: Record<string, string>;

  private constructor(
    slug: string,
    context: APIRequestContext,
    baseHeaders: Record<string, string>,
  ) {
    this.slug = slug;
    this.context = context;
    this.baseHeaders = baseHeaders;
  }

  static async create(
    slug: string,
    extraHeaders?: Record<string, string>,
  ): Promise<TenantApiClient> {
    const headers = tenantHeaders(slug, extraHeaders);
    const ctx = await request.newContext({
      baseURL: apiBaseUrl(),
      extraHTTPHeaders: headers,
    });
    return new TenantApiClient(slug, ctx, headers);
  }

  static fromContext(
    slug: string,
    context: APIRequestContext,
    extraHeaders?: Record<string, string>,
  ): TenantApiClient {
    return new TenantApiClient(slug, context, tenantHeaders(slug, extraHeaders));
  }

  get rawContext(): APIRequestContext {
    return this.context;
  }

  async dispose(): Promise<void> {
    await this.context.dispose();
  }

  async getCookieHeader(): Promise<string> {
    const state = await this.context.storageState();
    return state.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  }

  async hydrateBrowserCookies(
    browserContext: BrowserContext,
    slugOrOriginUrl?: string,
  ): Promise<void> {
    let originUrl: string;
    if (!slugOrOriginUrl) {
      originUrl = tenantUrl(this.slug, '/');
    } else if (
      slugOrOriginUrl.startsWith('http://') ||
      slugOrOriginUrl.startsWith('https://')
    ) {
      originUrl = slugOrOriginUrl;
    } else {
      originUrl = tenantUrl(slugOrOriginUrl, '/');
    }
    await hydrateBrowserSession(browserContext, this.context, originUrl);
  }

  async request<T = any>(
    method: HttpMethod,
    urlPath: string,
    options?: ApiRequestOptions,
  ): Promise<ApiResult<T>> {
    const res = await dispatchRequest(this.context, method, urlPath, options);
    return toApiResult<T>(res);
  }

  async requestWithRawCookie<T = any>(
    method: HttpMethod,
    urlPath: string,
    cookieHeader: string,
    options?: ApiRequestOptions,
  ): Promise<ApiResult<T>> {
    const ephemeral = await request.newContext({
      baseURL: apiBaseUrl(),
      extraHTTPHeaders: mergeRequestHeaders(this.baseHeaders, cookieHeader, options?.headers),
    });
    try {
      const res = await dispatchRequest(ephemeral, method, urlPath, {
        ...options,
        headers: undefined,
      });
      return await toApiResult<T>(res);
    } finally {
      await ephemeral.dispose();
    }
  }

  bootstrap(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/tenant/bootstrap');
  }

  authMe(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/auth/me');
  }

  coupleLogin(email: string, password: string): Promise<ApiResult<any>> {
    return this.request('POST', '/api/auth/couple/login', {
      data: { email, password },
    });
  }

  logout(): Promise<ApiResult<any>> {
    return this.request('POST', '/api/auth/logout');
  }

  getDashboard(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/couple/dashboard');
  }

  updateSettings(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('PATCH', '/api/couple/settings', { data: body });
  }

  updateFeatures(toggles: Partial<Record<FeatureKey, boolean>>): Promise<ApiResult<any>> {
    return this.request('PATCH', '/api/couple/features', { data: { toggles } });
  }

  updateGating(gatingConfig: Partial<GatingConfig>): Promise<ApiResult<any>> {
    return this.request('PATCH', '/api/couple/gating', { data: gatingConfig });
  }

  listEvents(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/couple/events');
  }

  createEvent(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/couple/events', { data: body });
  }

  updateEvent(id: string, body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('PATCH', `/api/couple/events/${id}`, { data: body });
  }

  deleteEvent(id: string): Promise<ApiResult<any>> {
    return this.request('DELETE', `/api/couple/events/${id}`);
  }

  listFamily(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/couple/family');
  }

  createFamilyMember(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/couple/family', { data: body });
  }

  updateFamilyMember(id: string, body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('PATCH', `/api/couple/family/${id}`, { data: body });
  }

  deleteFamilyMember(id: string): Promise<ApiResult<any>> {
    return this.request('DELETE', `/api/couple/family/${id}`);
  }

  listGuests(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/couple/guests');
  }

  createGuest(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/couple/guests', { data: body });
  }

  bulkImportGuests(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/couple/guests/bulk', { data: body });
  }

  deleteGuest(id: string): Promise<ApiResult<any>> {
    return this.request('DELETE', `/api/couple/guests/${id}`);
  }

  listAccessRequests(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/couple/access-requests');
  }

  approveAccessRequest(
    id: string,
    body?: Record<string, unknown>,
  ): Promise<ApiResult<any>> {
    return this.request('POST', `/api/couple/access-requests/${id}/approve`, {
      data: body ?? {},
    });
  }

  rejectAccessRequest(id: string): Promise<ApiResult<any>> {
    return this.request('POST', `/api/couple/access-requests/${id}/reject`);
  }

  getRsvpSummary(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/couple/rsvps');
  }

  getInvitation(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/invitation');
  }

  guestLogin(name: string, phone: string): Promise<ApiResult<any>> {
    return this.request('POST', '/api/guest/login', { data: { name, phone } });
  }

  guestLogout(): Promise<ApiResult<any>> {
    return this.request('POST', '/api/guest/logout');
  }

  submitAccessRequest(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/guest/access-requests', { data: body });
  }

  listLiveUpdates(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/live-updates');
  }

  publishLiveUpdate(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/live-updates', { data: body });
  }

  async openLiveStream(
    lastEventId?: string,
    options?: { waitMs?: number; maxEvents?: number },
  ): Promise<SseStreamResult> {
    const cookieHeader = await this.getCookieHeader();
    const waitMs = options?.waitMs ?? 600;
    const maxEvents = options?.maxEvents ?? 10;

    return new Promise<SseStreamResult>((resolve, reject) => {
      const headers: Record<string, string> = {
        ...this.baseHeaders,
        Accept: 'text/event-stream',
      };
      if (cookieHeader) headers.Cookie = cookieHeader;
      if (lastEventId) headers['Last-Event-ID'] = lastEventId;

      let settled = false;
      let timer: NodeJS.Timeout | undefined;

      const req = http.request(
        {
          hostname: '127.0.0.1',
          port: E2E_PORT,
          path: '/api/live-updates/stream',
          method: 'GET',
          headers,
        },
        (res) => {
          const chunks: Buffer[] = [];

          const finish = () => {
            if (settled) return;
            settled = true;
            if (timer) clearTimeout(timer);
            const rawText = Buffer.concat(chunks).toString('utf8');
            res.destroy();
            req.destroy();
            const status = res.statusCode ?? 0;
            resolve({
              status,
              ok: status >= 200 && status < 300,
              headers: res.headers,
              rawText,
              events: parseSseFrames(rawText),
            });
          };

          timer = setTimeout(finish, waitMs);

          res.on('data', (chunk: Buffer) => {
            chunks.push(chunk);
            const parsed = parseSseFrames(Buffer.concat(chunks).toString('utf8'), true);
            if (parsed.length >= maxEvents) {
              finish();
            }
          });
          res.on('end', finish);
          res.on('error', (err) => {
            if (!settled) {
              settled = true;
              if (timer) clearTimeout(timer);
              reject(err);
            }
          });
        },
      );

      req.on('error', (err) => {
        if (!settled) {
          settled = true;
          if (timer) clearTimeout(timer);
          reject(err);
        }
      });
      req.end();
    });
  }

  uploadMedia(
    bucket: string,
    filePayload: UploadFilePayload,
    extra?: Record<string, string>,
  ): Promise<ApiResult<any>> {
    return this.request('POST', '/api/media/upload', {
      multipart: {
        bucket,
        ...(extra || {}),
        file: filePayload,
      },
    });
  }

  async fetchMedia(mediaId: string): Promise<BinaryResult> {
    const res = await this.context.get(`/api/media/${mediaId}`);
    return {
      status: res.status(),
      ok: res.ok(),
      headers: res.headers(),
      buffer: await res.body(),
      response: res,
    };
  }

  listMainGallery(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/galleries/main/photos');
  }

  uploadMainPhoto(
    filePayload: UploadFilePayload,
    extra?: Record<string, string>,
  ): Promise<ApiResult<any>> {
    return this.request('POST', '/api/galleries/main/photos', {
      multipart: {
        ...(extra || {}),
        file: filePayload,
      },
    });
  }

  deleteMainPhoto(id: string): Promise<ApiResult<any>> {
    return this.request('DELETE', `/api/galleries/main/photos/${id}`);
  }

  listVisitorGallery(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/galleries/visitor/photos');
  }

  uploadVisitorPhoto(
    filePayload: UploadFilePayload,
    extra?: Record<string, string>,
  ): Promise<ApiResult<any>> {
    return this.request('POST', '/api/galleries/visitor/photos', {
      multipart: {
        ...(extra || {}),
        file: filePayload,
      },
    });
  }

  deleteVisitorPhoto(id: string): Promise<ApiResult<any>> {
    return this.request('DELETE', `/api/galleries/visitor/photos/${id}`);
  }

  getMyRsvp(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/rsvp/mine');
  }

  submitRsvp(body: Record<string, unknown>): Promise<ApiResult<any>> {
    return this.request('POST', '/api/rsvp', { data: body });
  }

  getMyPasses(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/passes/mine');
  }

  scanPass(codeOrToken: string): Promise<ApiResult<any>> {
    return this.request('POST', '/api/scanner/scan', { data: { codeOrToken } });
  }

  getScannerStats(): Promise<ApiResult<any>> {
    return this.request('GET', '/api/scanner/stats');
  }
}
