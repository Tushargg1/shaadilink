import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

function isRepoRoot(candidate: string): boolean {
  return (
    fs.existsSync(path.join(candidate, 'package.json')) &&
    fs.existsSync(path.join(candidate, 'e2e', 'playwright.config.ts'))
  );
}

function resolveRepoRoot(): string {
  if (typeof __dirname !== 'undefined') {
    const fromConfig = path.resolve(__dirname, '..');
    if (isRepoRoot(fromConfig)) return fromConfig;
  }
  const stack = new Error().stack || '';
  for (const rawLine of stack.split('\n')) {
    const match = rawLine.match(
      /(file:\/\/\/.+?playwright\.config\.[tj]s)|((?:[a-zA-Z]:[\\/]|\/).+?playwright\.config\.[tj]s)/,
    );
    if (!match) continue;
    try {
      const target = match[1] ? fileURLToPath(match[1]) : match[2];
      const candidate = path.resolve(path.dirname(target), '..');
      if (isRepoRoot(candidate)) return candidate;
    } catch {
      // ignore malformed stack frames
    }
  }
  const cwd = process.cwd();
  if (isRepoRoot(cwd)) return cwd;
  const parent = path.resolve(cwd, '..');
  if (isRepoRoot(parent)) return parent;
  return cwd;
}

const repoRoot = resolveRepoRoot();

// Stabilize port, domain, admin seed credentials, and isolated temp DATA_DIR across main + worker evaluations
const rawE2ePort = (process.env.E2E_PORT || process.env.PORT || '').trim();
const parsedE2ePort = Number(rawE2ePort);
const e2ePort =
  rawE2ePort && Number.isInteger(parsedE2ePort) && parsedE2ePort >= 1 && parsedE2ePort <= 65535
    ? String(parsedE2ePort)
    : '4173';
process.env.E2E_PORT = e2ePort;

const e2eBaseDomain = process.env.APP_BASE_DOMAIN || 'wedding.com';
process.env.APP_BASE_DOMAIN = e2eBaseDomain;

const e2eAdminEmail =
  process.env.E2E_ADMIN_EMAIL || process.env.SEED_ADMIN_EMAIL || 'admin@shaadilink.in';
const e2eAdminPassword =
  process.env.E2E_ADMIN_PASSWORD || process.env.SEED_ADMIN_PASSWORD || 'Admin@1234';
process.env.E2E_ADMIN_EMAIL = e2eAdminEmail;
process.env.E2E_ADMIN_PASSWORD = e2eAdminPassword;

const e2eDataDir =
  process.env.E2E_DATA_DIR ||
  path.join(os.tmpdir(), `shaadilink-e2e-${process.pid}-${Date.now()}`);
process.env.E2E_DATA_DIR = e2eDataDir;
fs.mkdirSync(e2eDataDir, { recursive: true });

export default defineConfig({
  testDir: '.',
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(repoRoot, 'playwright-report'), open: 'never' }],
  ],
  outputDir: path.join(repoRoot, 'test-results'),
  use: {
    baseURL: `http://localhost:${e2ePort}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run start',
    cwd: repoRoot,
    url: `http://127.0.0.1:${e2ePort}/api/health`,
    timeout: 60_000,
    reuseExistingServer: process.env.E2E_REUSE_SERVER === '1',
    stdout: 'pipe',
    stderr: 'pipe',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: e2ePort,
      DATA_DIR: e2eDataDir,
      TRUST_PROXY: 'true',
      COOKIE_SECURE: 'false',
      APP_BASE_DOMAIN: e2eBaseDomain,
      SEED_ADMIN_EMAIL: e2eAdminEmail,
      SEED_ADMIN_PASSWORD: e2eAdminPassword,
      SESSION_SECRET:
        process.env.SESSION_SECRET || 'shaadilink-e2e-test-secret-do-not-use-in-prod',
    },
  },
});
