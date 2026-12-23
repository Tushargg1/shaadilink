#!/usr/bin/env node
/**
 * Keep-Alive Bot for Render backend & database.
 * Pings `/api/health` every 9 minutes (under Render's 15-minute sleep threshold)
 * so both the web service and database stay warm.
 *
 * Usage:
 *   KEEP_ALIVE_URLS="https://your-service.onrender.com/api/health" npm run bot:keepalive
 *   node scripts/keep-alive-bot.mjs --once --url=https://your-service.onrender.com
 */

const args = process.argv.slice(2);
const runOnce = args.includes('--once');
const cliUrls = args
  .filter((a) => a.startsWith('--url='))
  .map((a) => a.slice('--url='.length));
const cliIntervalArg = args.find((a) => a.startsWith('--interval='));

const intervalMs = Math.max(
  30_000,
  Number(
    cliIntervalArg
      ? cliIntervalArg.slice('--interval='.length)
      : process.env.PING_INTERVAL_MS || 9 * 60 * 1000,
  ),
);

function normalizeHealthUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.pathname === '' || u.pathname === '/') {
      u.pathname = '/api/health';
    }
    return u.toString();
  } catch {
    return null;
  }
}

const rawEnvUrls = [
  process.env.KEEP_ALIVE_URLS || '',
  process.env.RENDER_BACKEND_URL || '',
  process.env.RENDER_EXTERNAL_URL || '',
  process.env.DB_HEALTH_URL || '',
]
  .join(',')
  .split(/[\s,]+/)
  .filter(Boolean);

const targets = Array.from(
  new Set(
    [...cliUrls, ...rawEnvUrls]
      .map(normalizeHealthUrl)
      .filter(Boolean),
  ),
);

if (targets.length === 0) {
  const fallback = normalizeHealthUrl('https://shaadilink-iota.vercel.app/api/health');
  if (fallback) targets.push(fallback);
}

async function pingTarget(url, attempt = 1) {
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 65_000);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'ShaadiLink-KeepAlive-Bot/1.0',
        'Cache-Control': 'no-cache',
      },
      signal: controller.signal,
    });
    const text = await res.text();
    const ms = Date.now() - started;
    let dbOk = '';
    try {
      const json = JSON.parse(text);
      if (json && typeof json === 'object') {
        dbOk = json.db ? ` db=${json.db}` : '';
      }
    } catch {
      // non-JSON health endpoint
    }
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} (${ms}ms)${dbOk}`);
    }
    console.log(`[${new Date().toISOString()}] OK ${res.status} ${url} (${ms}ms)${dbOk}`);
    return true;
  } catch (err) {
    const ms = Date.now() - started;
    console.warn(
      `[${new Date().toISOString()}] WARN attempt=${attempt} ${url} (${ms}ms): ${err?.message || err}`,
    );
    if (attempt < 2) {
      await new Promise((r) => setTimeout(r, 5_000));
      return pingTarget(url, attempt + 1);
    }
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function runCycle() {
  let allOk = true;
  for (const url of targets) {
    const ok = await pingTarget(url);
    if (!ok) allOk = false;
  }
  return allOk;
}

console.log(
  `[keep-alive-bot] Targets (${targets.length}): ${targets.join(', ')}${runOnce ? ' [once]' : ` [every ${Math.round(intervalMs / 1000)}s]`}`,
);

if (runOnce) {
  try {
    const ok = await runCycle();
    process.exitCode = ok ? 0 : 1;
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  }
} else {
  void runCycle();
  const timer = setInterval(() => {
    void runCycle();
  }, intervalMs);
  const stop = () => {
    clearInterval(timer);
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
