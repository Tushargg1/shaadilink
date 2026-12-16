import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import cookieParser from 'cookie-parser';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { getConfig } from './config.js';
import { closeDb, getDb } from './db/client.js';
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

function injectOgMetadata(
  htmlTemplate: string,
  tenantCtx: TenantContext | null,
): string {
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

  const safeTitle = escapeHtmlText(titleText);
  const metaBlock = [
    `<meta property="og:title" content="${escapeHtmlAttr(ogTitle)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(ogDesc)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(ogSiteName)}" />`,
  ].join('\n    ');

  let out = htmlTemplate;
  if (/<title>[\s\S]*?<\/title>/i.test(out)) {
    out = out.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${safeTitle}</title>`);
  } else {
    out = out.replace(/<\/head>/i, () => `  <title>${safeTitle}</title>\n  </head>`);
  }

  out = out.replace(/<meta\s+property=["']og:[^"']+["'][^>]*>\s*/gi, '');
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
    res.json({
      ok: true,
      db: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  const cfg = getConfig();
  fs.mkdirSync(cfg.UPLOAD_DIR, { recursive: true });
  const uploadStaticOpts = {
    setHeaders: (res: Response) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
    },
  };
  app.use('/uploads', express.static(cfg.UPLOAD_DIR, uploadStaticOpts));
  app.use('/api/uploads', express.static(cfg.UPLOAD_DIR, uploadStaticOpts));

  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir, { index: false }));
  }

  app.use(resolveTenant(db));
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
    const html = injectOgMetadata(template, req.tenantCtx);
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
  const cfg = getConfig();
  const db = getDb();
  seedDatabase(db);
  const app = createApp({ db });

  const server = app.listen(cfg.PORT, () => {
    console.log(
      `ShaadiLink server listening on http://127.0.0.1:${cfg.PORT} (domain: ${cfg.APP_BASE_DOMAIN})`,
    );
  });

  const shutdown = () => {
    server.close(() => {
      closeDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
