import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import cookieParser from 'cookie-parser';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { getConfig } from './config.js';
import { closeDb, getDb } from './db/client.js';
import {
  closeNeonPool,
  getNeonMediaBlob,
  isNeonSyncEnabled,
  pingNeon,
  pullDbFromNeonIfNewer,
  pushDbToNeon,
} from './db/neonSync.js';
import { seedDatabase } from './db/seed.js';
import { attachAuth } from './middleware/auth.js';
import { resolveTenant, type TenantContext } from './middleware/tenant.js';
import { createAuthRouter } from './routes/auth.js';
import { createTenantRouter } from './routes/tenant.js';
import { createAdminRouter } from './routes/admin.js';
import { createCoupleRouter } from './routes/couple.js';
import { createGuestRouter } from './routes/guest.js';
import { createPublicRouter } from './routes/public.js';

const FALLBACK_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>ShaadiLink</title>
    <meta property="og:title" content="ShaadiLink" />
    <meta property="og:description" content="Multi-tenant Indian digital wedding invitation platform" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="ShaadiLink" />
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveClientDistDir(): string {
  const fromCwd = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(fromCwd)) {
    return fromCwd;
  }
  const fromModule = path.resolve(import.meta.dirname, '..', '..', 'client');
  if (fs.existsSync(fromModule)) {
    return fromModule;
  }
  return fromCwd;
}

function resolveRequestOrigin(req: Request): string {
  const protoRaw = req.headers['x-forwarded-proto'];
  const proto =
    (typeof protoRaw === 'string' ? protoRaw.split(',')[0]?.trim() : undefined) ||
    req.protocol ||
    'https';
  const hostRaw = req.headers['x-forwarded-host'] || req.headers['host'] || 'shaadilink-iota.vercel.app';
  const host = (Array.isArray(hostRaw) ? hostRaw[0] : hostRaw).split(',')[0]?.trim() || 'shaadilink-iota.vercel.app';
  return `${proto}://${host}`;
}

function injectOgMetadata(
  htmlTemplate: string,
  tenantCtx: TenantContext | null,
  req: Request,
): string {
  const origin = resolveRequestOrigin(req);
  const titleText = tenantCtx
    ? `${tenantCtx.tenant.title} | ShaadiLink`
    : 'ShaadiLink — Digital Indian Wedding Invitations';
  const ogTitle = tenantCtx
    ? tenantCtx.tenant.title
    : 'ShaadiLink — Digital Indian Wedding Invitations';
  const ogDesc = tenantCtx
    ? [
        `${tenantCtx.tenant.groomName} & ${tenantCtx.tenant.brideName}`,
        tenantCtx.tenant.weddingDate,
        tenantCtx.tenant.city,
        tenantCtx.tenant.heroSubtitle,
      ]
        .filter((part) => Boolean(part && part.trim()))
        .join(' • ')
    : 'Create and share customizable multi-tenant Indian digital wedding invitations, live updates, galleries, and QR entrance passes.';
  const ogSiteName = tenantCtx ? tenantCtx.tenant.title : 'ShaadiLink';

  const rawHero = tenantCtx?.tenant.heroImageUrl?.trim() || '';
  const rawImage = rawHero || '/theme-previews/tirupati-balaji-2.webp';
  const ogImage = rawImage.startsWith('http://') || rawImage.startsWith('https://')
    ? rawImage
    : `${origin}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`;
  const ogUrl = `${origin}${req.originalUrl || req.url || '/'}`;

  const safeTitle = escapeHtmlText(titleText);
  const metaBlock = [
    `<meta property="og:title" content="${escapeHtmlAttr(ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(ogDesc)}" />`,
    `<meta property="og:image" content="${escapeHtmlAttr(ogImage)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(ogUrl)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(ogSiteName)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtmlAttr(ogTitle)}" />`,
    `<meta name="twitter:description" content="${escapeHtmlAttr(ogDesc)}" />`,
    `<meta name="twitter:image" content="${escapeHtmlAttr(ogImage)}" />`,
  ].join('\n    ');

  let out = htmlTemplate;
  if (/<title>[\s\S]*?<\/title>/i.test(out)) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`);
  } else {
    out = out.replace(/<\/head>/i, () => `  <title>${safeTitle}</title>\n  </head>`);
  }

  out = out.replace(/<meta\s+(?:property|name)=["'](?:og|twitter):[^"']+["'][^>]*>\s*/gi, '');
  out = out.replace(/<\/head>/i, () => `    ${metaBlock}\n  </head>`);
  return out;
}

export interface CreateAppOptions {
  db?: DatabaseSync;
  clientDistDir?: string;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const db = options.db ?? getDb();
  const clientDistDir = options.clientDistDir ?? resolveClientDistDir();
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => {
    db.prepare('SELECT 1 AS ok').get();
    const tenantRow = db
      .prepare('SELECT COUNT(*) AS count FROM tenants')
      .get() as { count: number };
    res.json({
      ok: true,
      db: 'ok',
      persistence: isNeonSyncEnabled() ? 'neon-postgres' : 'local-sqlite',
      tenants: tenantRow.count,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir, { index: false }));
  }

  app.use(resolveTenant(db));

  const cfg = getConfig();
  fs.mkdirSync(cfg.UPLOAD_DIR, { recursive: true });
  const uploadStaticOpts = {
    setHeaders: (res: Response) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
    },
  };
  const tenantUploadGuard: express.RequestHandler = (req, res, next) => {
    const match = req.path.match(/^\/tenants\/([^/]+)\//);
    if (match && req.tenantCtx && match[1] !== req.tenantCtx.tenant.id) {
      res.status(403).json({ error: 'CROSS_TENANT_MEDIA_FORBIDDEN' });
      return;
    }
    next();
  };
  app.use('/uploads', tenantUploadGuard, express.static(cfg.UPLOAD_DIR, uploadStaticOpts));
  app.use('/api/uploads', tenantUploadGuard, express.static(cfg.UPLOAD_DIR, uploadStaticOpts));

  // Persistent media served from Neon Postgres (for PLATFORM_DEFAULT uploads)
  app.get('/api/media/*', async (req, res) => {
    if (!isNeonSyncEnabled()) {
      res.status(404).json({ error: 'MEDIA_NOT_FOUND' });
      return;
    }
    const rawKey = ((req.params as Record<string, string>)[0] || '').replace(/^\/+/, '');
    const match = rawKey.match(/^tenants\/([^/]+)\/([^/]+)$/);
    if (!match) {
      res.status(400).json({ error: 'INVALID_MEDIA_KEY' });
      return;
    }
    const [, keyTenantId] = match;
    if (req.tenantCtx && keyTenantId !== req.tenantCtx.tenant.id) {
      res.status(403).json({ error: 'CROSS_TENANT_MEDIA_FORBIDDEN' });
      return;
    }
    try {
      const blob = await getNeonMediaBlob(rawKey);
      if (!blob) {
        res.status(404).json({ error: 'MEDIA_NOT_FOUND' });
        return;
      }
      if (req.headers['if-none-match'] === `"${blob.etag}"`) {
        res.status(304).end();
        return;
      }
      res.setHeader('Content-Type', blob.contentType);
      res.setHeader('ETag', `"${blob.etag}"`);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
      res.send(blob.data);
    } catch (err) {
      console.error('[media] neon fetch failed:', err);
      res.status(500).json({ error: 'MEDIA_FETCH_FAILED' });
    }
  });

  // Write-through snapshot sync to Neon Postgres on mutating API calls
  const STATELESS_AUTH_RE = /^\/(?:t\/[^/]+\/)?auth\/(?:platform|couple|guest)\/login$/;
  if (isNeonSyncEnabled()) {
    app.use('/api', (req, res, next) => {
      const method = req.method.toUpperCase();
      const isMutation =
        method === 'POST' ||
        method === 'PUT' ||
        method === 'PATCH' ||
        method === 'DELETE';
      if (!isMutation || STATELESS_AUTH_RE.test(req.path)) {
        next();
        return;
      }
      const origEnd = res.end.bind(res);
      let pushed = false;
      res.end = function wrappedEnd(...args: unknown[]) {
        if (!pushed && res.statusCode < 400) {
          pushed = true;
          pushDbToNeon(db)
            .catch((err) => console.error('[neonSync] write-through failed:', err))
            .finally(() => origEnd(...(args as Parameters<typeof origEnd>)));
          return res;
        }
        return origEnd(...(args as Parameters<typeof origEnd>));
      } as typeof res.end;
      next();
    });
  }

  app.use(attachAuth(db));

  const sseClients = new Map<string, Set<Response>>();

  app.use('/api', createTenantRouter(db));
  app.use('/api', createAuthRouter(db));
  app.use('/api/admin', createAdminRouter(db));
  app.use('/api/couple', createCoupleRouter(db, sseClients));
  app.use('/api', createGuestRouter(db, sseClients));
  app.use('/api/public', createPublicRouter(db));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API_NOT_FOUND' });
  });

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const indexPath = path.join(clientDistDir, 'index.html');
    const template = fs.existsSync(indexPath)
      ? fs.readFileSync(indexPath, 'utf8')
      : FALLBACK_HTML;
    const html = injectOgMetadata(template, req.tenantCtx, req);
    res.status(200).type('html').send(html);
  });

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const maybeErr = err as { type?: string; status?: number; code?: string; message?: string };
    if (maybeErr?.code === 'INVALID_FILE_TYPE') {
      res.status(400).json({ error: 'INVALID_FILE_TYPE', message: maybeErr.message });
      return;
    }
    if (maybeErr?.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'FILE_TOO_LARGE', message: 'Image must be 10 MB or smaller.' });
      return;
    }
    if (maybeErr?.type === 'entity.parse.failed' || maybeErr?.status === 400) {
      res.status(400).json({ error: 'INVALID_JSON' });
      return;
    }
    const isApi = req.path === '/api' || req.path.startsWith('/api/');
    if (isApi) {
      res.status(500).json({ error: 'INTERNAL_SERVER_ERROR' });
      return;
    }
    res.status(500).type('text').send('Internal Server Error');
  });

  return app;
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
const isMain =
  entryPath !== '' && pathToFileURL(entryPath).href === import.meta.url;

if (isMain) {
  (async () => {
    const cfg = getConfig();
    if (isNeonSyncEnabled()) {
      const restored = await pullDbFromNeonIfNewer();
      console.log(
        restored
          ? '[neonSync] Restored latest database snapshot from Neon Postgres.'
          : '[neonSync] Connected to Neon Postgres (no remote snapshot yet; will seed and persist).',
      );
    }

    const db = getDb();
    seedDatabase(db);
    if (isNeonSyncEnabled()) {
      await pushDbToNeon(db);
    }
    const app = createApp({ db });

    const server = app.listen(cfg.PORT, () => {
      console.log(
        `ShaadiLink server listening on http://127.0.0.1:${cfg.PORT} (domain: ${cfg.APP_BASE_DOMAIN}, persistence: ${isNeonSyncEnabled() ? 'neon-postgres' : 'local-sqlite'})`,
      );
    });

    const keepAliveTarget =
      process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || '';
    const keepAliveEnabled =
      process.env.KEEP_ALIVE_ENABLED === 'true' || Boolean(keepAliveTarget);
    const keepAliveMs = Math.max(
      60_000,
      Number(process.env.KEEP_ALIVE_INTERVAL_MS || 9 * 60 * 1000),
    );

    let keepAliveTimer: NodeJS.Timeout | null = null;
    if (keepAliveEnabled) {
      const pingUrl = keepAliveTarget
        ? `${keepAliveTarget.replace(/\/+$/, '')}/api/health`
        : `http://127.0.0.1:${cfg.PORT}/api/health`;
      keepAliveTimer = setInterval(async () => {
        try {
          db.prepare('SELECT 1 AS ok').get();
          if (isNeonSyncEnabled()) {
            await pingNeon();
          }
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 30_000);
          await fetch(pingUrl, { signal: ctrl.signal }).finally(() =>
            clearTimeout(t),
          );
        } catch (err) {
          console.warn('[keep-alive] heartbeat ping failed:', err);
        }
      }, keepAliveMs);
      keepAliveTimer.unref();
      console.log(`[keep-alive] DB & backend heartbeat active every ${Math.round(keepAliveMs / 1000)}s -> ${pingUrl}`);
    }

    const shutdown = () => {
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      server.close(async () => {
        if (isNeonSyncEnabled()) {
          await pushDbToNeon(db);
          await closeNeonPool();
        }
        closeDb();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })().catch((err) => {
    console.error('[server] fatal startup error:', err);
    process.exit(1);
  });
}
