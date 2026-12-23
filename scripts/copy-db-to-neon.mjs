#!/usr/bin/env node
/**
 * Copies the ShaadiLink SQLite database (plus optional live Vercel snapshot)
 * into Neon PostgreSQL.
 *
 * Requires:
 *   DATABASE_URL   (Neon Postgres connection string, read from env or .env.local)
 *   SYNC_LIVE=1    (optional: also pulls live tenants/overrides/storage from Vercel Admin API)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const { Client } = pg;

function loadEnvLocal() {
  const envPath = path.resolve('.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

const PG_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS subscription_plans (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  price_inr INTEGER NOT NULL CHECK (price_inr >= 0),
  max_events INTEGER NOT NULL CHECK (max_events >= 1),
  max_guests INTEGER NOT NULL CHECK (max_guests >= 1),
  max_photos INTEGER NOT NULL CHECK (max_photos >= 1),
  features_json TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  groom_name TEXT NOT NULL,
  bride_name TEXT NOT NULL,
  wedding_date TEXT NOT NULL DEFAULT '',
  wedding_time TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  venue_name TEXT NOT NULL DEFAULT '',
  venue_address TEXT NOT NULL DEFAULT '',
  map_url TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  hero_image_url TEXT NOT NULL DEFAULT '',
  groom_image_url TEXT NOT NULL DEFAULT '',
  bride_image_url TEXT NOT NULL DEFAULT '',
  theme_preset TEXT NOT NULL DEFAULT 'ROYAL_MAROON',
  reveal_style TEXT NOT NULL DEFAULT 'NONE',
  music_enabled INTEGER NOT NULL DEFAULT 0,
  music_url TEXT,
  hashtag TEXT NOT NULL DEFAULT '',
  blessing_text TEXT NOT NULL DEFAULT '',
  hero_subtitle TEXT NOT NULL DEFAULT '',
  story_text TEXT NOT NULL DEFAULT '',
  groom_bio TEXT NOT NULL DEFAULT '',
  groom_photo_media_id TEXT,
  bride_bio TEXT NOT NULL DEFAULT '',
  bride_photo_media_id TEXT,
  plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
  plan_purchased INTEGER NOT NULL DEFAULT 0,
  plan_price_inr INTEGER NOT NULL DEFAULT 999,
  plan_purchased_at TEXT,
  requested_slug TEXT,
  custom_domain TEXT,
  couple_paused INTEGER NOT NULL DEFAULT 0,
  go_live_at TEXT,
  expires_at TEXT,
  admin_feature_overrides_json TEXT NOT NULL DEFAULT '{}',
  couple_feature_toggles_json TEXT NOT NULL DEFAULT '{}',
  gating_config_json TEXT NOT NULL DEFAULT '{"invitationCard":false,"liveUpdates":true,"preweddingGallery":true,"mainGallery":true,"visitorGallery":true,"visitorUpload":true,"rsvpPasses":true}',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  phone_raw TEXT NOT NULL DEFAULT '',
  normalized_phone TEXT NOT NULL DEFAULT '',
  side TEXT NOT NULL DEFAULT 'BOTH',
  max_party_size INTEGER NOT NULL DEFAULT 4,
  status TEXT NOT NULL DEFAULT 'APPROVED',
  source TEXT NOT NULL DEFAULT 'COUPLE_LIST',
  referred_by_guest_id TEXT,
  referred_by_name TEXT NOT NULL DEFAULT '',
  referred_by_phone TEXT NOT NULL DEFAULT '',
  revoked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  scope TEXT NOT NULL,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  guest_id TEXT REFERENCES guests(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS access_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  phone_raw TEXT NOT NULL DEFAULT '',
  normalized_phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  side_hint TEXT NOT NULL DEFAULT 'BOTH',
  status TEXT NOT NULL DEFAULT 'PENDING',
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  is_extra_festival INTEGER NOT NULL DEFAULT 0,
  is_visible INTEGER NOT NULL DEFAULT 1,
  event_date TEXT NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  venue_name TEXT NOT NULL,
  venue_address TEXT NOT NULL DEFAULT '',
  map_url TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  dress_code TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS media_assets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  storage_url TEXT NOT NULL DEFAULT '',
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  caption TEXT NOT NULL DEFAULT '',
  event_tag TEXT NOT NULL DEFAULT '',
  uploaded_by_role TEXT NOT NULL,
  uploaded_by_guest_id TEXT REFERENCES guests(id) ON DELETE SET NULL,
  uploaded_by_name TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT 'APPROVED',
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS family_members (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  side TEXT NOT NULL,
  name TEXT NOT NULL,
  designation TEXT NOT NULL DEFAULT '',
  relation_note TEXT NOT NULL DEFAULT '',
  photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS live_updates (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_pinned INTEGER NOT NULL DEFAULT 0,
  published_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  published_by_role TEXT NOT NULL DEFAULT '',
  published_by_name TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rsvps (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  attending_status TEXT NOT NULL,
  party_size INTEGER NOT NULL,
  meal_preference TEXT NOT NULL DEFAULT 'VEG',
  attendee_names_json TEXT NOT NULL DEFAULT '[]',
  dietary_notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, guest_id)
);

CREATE TABLE IF NOT EXISTS entrance_passes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  rsvp_id TEXT NOT NULL REFERENCES rsvps(id) ON DELETE CASCADE,
  guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  pass_code TEXT NOT NULL,
  pass_token TEXT NOT NULL UNIQUE,
  member_index INTEGER NOT NULL,
  holder_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'VALID',
  checked_in_at TEXT,
  checked_in_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  UNIQUE (tenant_id, pass_code)
);

CREATE TABLE IF NOT EXISTS template_overrides (
  slug TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  category_override TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
  jti TEXT PRIMARY KEY,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS tenant_storage_configs (
  tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'PLATFORM_DEFAULT',
  account_email TEXT NOT NULL DEFAULT '',
  storage_link TEXT NOT NULL DEFAULT '',
  bucket_or_cloud TEXT NOT NULL DEFAULT '',
  encrypted_token TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
`;

const TABLE_ORDER = [
  'subscription_plans',
  'tenants',
  'users',
  'guests',
  'sessions',
  'access_requests',
  'events',
  'media_assets',
  'family_members',
  'live_updates',
  'rsvps',
  'entrance_passes',
  'template_overrides',
  'revoked_tokens',
  'rate_limits',
  'tenant_storage_configs',
];

async function upsertRow(pgClient, table, pkCol, row) {
  const cols = Object.keys(row);
  if (cols.length === 0) return;
  const quotedCols = cols.map((c) => `"${c}"`).join(', ');
  const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
  const values = cols.map((c) => row[c] === undefined ? null : row[c]);
  const updates = cols
    .filter((c) => c !== pkCol)
    .map((c) => `"${c}" = EXCLUDED."${c}"`)
    .join(', ');
  const sql = updates
    ? `INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders}) ON CONFLICT ("${pkCol}") DO UPDATE SET ${updates}`
    : `INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders}) ON CONFLICT ("${pkCol}") DO NOTHING`;
  await pgClient.query(sql, values);
}

const PK_MAP = {
  subscription_plans: 'id',
  tenants: 'id',
  users: 'id',
  guests: 'id',
  sessions: 'id',
  access_requests: 'id',
  events: 'id',
  media_assets: 'id',
  family_members: 'id',
  live_updates: 'id',
  rsvps: 'id',
  entrance_passes: 'id',
  template_overrides: 'slug',
  revoked_tokens: 'jti',
  rate_limits: 'bucket_key',
  tenant_storage_configs: 'tenant_id',
};

async function syncFromLiveProduction(pgClient) {
  const baseUrl = (process.env.LIVE_SOURCE_URL || 'https://shaadilink-iota.vercel.app').replace(/\/+$/, '');
  const adminEmail = process.env.ADMIN_EMAIL || 'tushar7323@gmail.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'Tushar@123';

  const loginRes = await fetch(`${baseUrl}/api/auth/platform/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  });
  if (!loginRes.ok) {
    console.warn(`[sync-live] Skipping live sync: login failed (${loginRes.status})`);
    return;
  }
  const cookie = (loginRes.headers.get('set-cookie') || '').split(';')[0];
  const headers = { Cookie: cookie };

  const [plansRes, tenantsRes, tplsRes] = await Promise.all([
    fetch(`${baseUrl}/api/admin/plans`, { headers }).then((r) => r.json()),
    fetch(`${baseUrl}/api/admin/tenants`, { headers }).then((r) => r.json()),
    fetch(`${baseUrl}/api/admin/templates`, { headers }).then((r) => r.json()),
  ]);

  for (const p of plansRes.plans || []) {
    await upsertRow(pgClient, 'subscription_plans', 'id', p);
  }

  for (const t of tenantsRes.tenants || []) {
    const {
      plan_name,
      plan_slug,
      plan_base_price_inr,
      storage_provider,
      storage_account_email,
      storage_link,
      storage_bucket,
      storage_notes,
      storage_has_token,
      ...tenantCols
    } = t;
    await upsertRow(pgClient, 'tenants', 'id', tenantCols);

    if (storage_provider || storage_account_email || storage_link) {
      await upsertRow(pgClient, 'tenant_storage_configs', 'tenant_id', {
        tenant_id: t.id,
        provider: storage_provider || 'PLATFORM_DEFAULT',
        account_email: storage_account_email || '',
        storage_link: storage_link || '',
        bucket_or_cloud: storage_bucket || '',
        encrypted_token: '',
        notes: storage_notes || '',
        updated_at: new Date().toISOString(),
      });
    }

    // Ensure couple accounts exist for migrated live test sites
    if (t.id !== 'tenant_annu_aman') {
      const now = new Date().toISOString();
      const pw = hashPassword('Couple@1234');
      await upsertRow(pgClient, 'users', 'id', {
        id: `user_${t.slug}_groom`,
        tenant_id: t.id,
        email: `groom@${t.slug}.in`,
        name: t.groom_name,
        role: 'GROOM',
        password_hash: pw,
        is_active: 1,
        created_at: now,
      });
      await upsertRow(pgClient, 'users', 'id', {
        id: `user_${t.slug}_bride`,
        tenant_id: t.id,
        email: `bride@${t.slug}.in`,
        name: t.bride_name,
        role: 'BRIDE',
        password_hash: pw,
        is_active: 1,
        created_at: now,
      });
    }
  }

  const statuses = tplsRes.statuses || {};
  const categories = tplsRes.categories || {};
  const allSlugs = new Set([...Object.keys(statuses), ...Object.keys(categories)]);
  const now = new Date().toISOString();
  for (const slug of allSlugs) {
    await upsertRow(pgClient, 'template_overrides', 'slug', {
      slug,
      status: statuses[slug] || 'ACTIVE',
      category_override: categories[slug] || null,
      updated_at: now,
    });
  }

  console.log(
    `[sync-live] Synced ${(plansRes.plans || []).length} plans, ${(tenantsRes.tenants || []).length} tenants, ${allSlugs.size} template overrides from ${baseUrl}`,
  );
}

loadEnvLocal();
const databaseUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('Missing DATABASE_URL environment variable.');
  process.exit(1);
}

const sqlitePath = path.resolve(process.env.SQLITE_DB_PATH || 'data/shaadi.db');
const pgClient = new Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
});

try {
  await pgClient.connect();
  await pgClient.query(PG_SCHEMA_SQL);
  console.log('[neon] Schema verified/created (16 tables).');

  if (fs.existsSync(sqlitePath)) {
    const sqlite = new DatabaseSync(sqlitePath, { open: true, readOnly: true });
    for (const table of TABLE_ORDER) {
      const exists = sqlite
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
        .get(table);
      if (!exists) continue;
      const rows = sqlite.prepare(`SELECT * FROM "${table}"`).all();
      for (const row of rows) {
        await upsertRow(pgClient, table, PK_MAP[table], row);
      }
      if (rows.length > 0) {
        console.log(`[sqlite -> neon] Copied ${rows.length} rows into ${table}`);
      }
    }
    sqlite.close();
  }

  if (process.env.SYNC_LIVE !== '0') {
    await syncFromLiveProduction(pgClient);
  }

  console.log('\n[neon] Final row counts:');
  for (const table of TABLE_ORDER) {
    const r = await pgClient.query(`SELECT COUNT(*)::int AS cnt FROM "${table}"`);
    console.log(`  ${table}: ${r.rows[0].cnt}`);
  }
} finally {
  await pgClient.end();
}
