import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const { Client } = pg;

function loadEnvLocal() {
  const p = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();
const pgUrl = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!pgUrl) {
  console.error('Missing DATABASE_URL_UNPOOLED / DATABASE_URL');
  process.exit(1);
}

const TABLES_IN_ORDER = [
  'subscription_plans',
  'tenants',
  'users',
  'guests',
  'events',
  'family_members',
  'live_updates',
  'rsvps',
  'entrance_passes',
  'media_assets',
  'access_requests',
  'template_overrides',
  'tenant_storage_configs',
];

async function main() {
  const tmpDbPath = path.join(os.tmpdir(), `shaadi-neon-seed-${Date.now()}.db`);
  // Import compiled schema applier from dist/
  const { applySchema } = await import('../dist/server/src/db/schema.js');

  const sqlite = new DatabaseSync(tmpDbPath);
  sqlite.exec('PRAGMA journal_mode = DELETE; PRAGMA foreign_keys = OFF;');
  applySchema(sqlite);

  const client = new Client({
    connectionString: pgUrl,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  for (const table of TABLES_IN_ORDER) {
    const colInfo = sqlite.prepare(`PRAGMA table_info(${table})`).all();
    const validCols = new Set(colInfo.map((c) => c.name));
    const pgRes = await client.query(`SELECT * FROM ${table}`);
    if (pgRes.rows.length === 0) continue;

    let copied = 0;
    for (const row of pgRes.rows) {
      const cols = Object.keys(row).filter((c) => validCols.has(c));
      if (cols.length === 0) continue;
      const placeholders = cols.map(() => '?').join(', ');
      const stmt = sqlite.prepare(
        `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
      );
      const vals = cols.map((c) => {
        const v = row[c];
        if (v === null || v === undefined) return null;
        if (typeof v === 'boolean') return v ? 1 : 0;
        if (v instanceof Date) return v.toISOString();
        return v;
      });
      stmt.run(...vals);
      copied += 1;
    }
    console.log(`[neon -> snapshot] ${table}: ${copied} rows`);
  }

  sqlite.exec('PRAGMA foreign_keys = ON;');
  sqlite.close();

  const buf = fs.readFileSync(tmpDbPath);
  const etag = crypto.createHash('sha256').update(buf).digest('hex');

  await client.query(`
    CREATE TABLE IF NOT EXISTS shaadilink_db_snapshots (
      snapshot_key TEXT PRIMARY KEY,
      data BYTEA NOT NULL,
      byte_size INTEGER NOT NULL,
      etag TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS shaadilink_media_blobs (
      storage_key TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL,
      content_type TEXT NOT NULL,
      data BYTEA NOT NULL,
      byte_size INTEGER NOT NULL,
      etag TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_shaadilink_media_tenant
      ON shaadilink_media_blobs(tenant_id);
  `);

  await client.query(
    `INSERT INTO shaadilink_db_snapshots (snapshot_key, data, byte_size, etag, updated_at)
     VALUES ('primary', $1, $2, $3, NOW())
     ON CONFLICT (snapshot_key) DO UPDATE SET
       data = EXCLUDED.data,
       byte_size = EXCLUDED.byte_size,
       etag = EXCLUDED.etag,
       updated_at = NOW()`,
    [buf, buf.length, etag],
  );

  console.log(`[done] Uploaded primary snapshot to Neon Postgres (${buf.length} bytes, etag=${etag.slice(0, 12)}...)`);
  await client.end();
  fs.rmSync(tmpDbPath, { force: true });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
