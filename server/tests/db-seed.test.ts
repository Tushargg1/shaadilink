import { afterEach, describe, expect, it } from 'vitest';
import { seedDatabase } from '../src/db/seed.js';
import { createTempTestEnv, type TempTestEnv } from './testHelpers.js';

const ALL_EXPECTED_TABLES = [
  'access_requests',
  'entrance_passes',
  'events',
  'family_members',
  'guests',
  'live_updates',
  'media_assets',
  'rate_limits',
  'revoked_tokens',
  'rsvps',
  'sessions',
  'subscription_plans',
  'template_overrides',
  'tenant_storage_configs',
  'tenants',
  'users',
];

describe('database schema & seed', () => {
  let env: TempTestEnv | null = null;

  afterEach(() => {
    env?.cleanup();
    env = null;
  });

  it('initializes all 12 tables with WAL and foreign_keys ON', () => {
    env = createTempTestEnv(false);
    const { db } = env;

    const fk = db.prepare('PRAGMA foreign_keys').get() as {
      foreign_keys: number;
    };
    expect(fk.foreign_keys).toBe(1);

    const jm = db.prepare('PRAGMA journal_mode').get() as {
      journal_mode: string;
    };
    expect(jm.journal_mode.toLowerCase()).toBe('wal');

    const tables = db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
      )
      .all() as Array<{ name: string }>;

    expect(tables.map((t) => t.name)).toEqual(ALL_EXPECTED_TABLES);
  });

  it('seeds plans, platform admin, and annu-aman idempotently', () => {
    env = createTempTestEnv(true);
    const { db } = env;

    // Run seed a second time to verify idempotency
    seedDatabase(db);

    const count = (table: string): number => {
      const row = db
        .prepare(`SELECT COUNT(*) AS cnt FROM ${table}`)
        .get() as { cnt: number };
      return row.cnt;
    };

    expect(count('subscription_plans')).toBe(2);
    expect(count('users')).toBe(5);
    expect(count('tenants')).toBe(1);
    expect(count('events')).toBe(4);
    expect(count('family_members')).toBe(4);
    expect(count('guests')).toBe(2);

    const normal = db
      .prepare(`SELECT features_json FROM subscription_plans WHERE id = 'plan_normal'`)
      .get() as { features_json: string };
    const normalFeatures = JSON.parse(normal.features_json) as Record<
      string,
      boolean
    >;
    expect(normalFeatures.prewedding_gallery).toBe(false);
    expect(normalFeatures.live_updates).toBe(false);
    expect(normalFeatures.visitor_gallery).toBe(false);
    expect(normalFeatures.main_gallery).toBe(false);
    expect(normalFeatures.rsvp_passes).toBe(false);

    const allFeat = db
      .prepare(`SELECT features_json FROM subscription_plans WHERE id = 'plan_all_features'`)
      .get() as { features_json: string };
    const allFeatObj = JSON.parse(allFeat.features_json) as Record<string, boolean>;
    expect(allFeatObj.live_updates).toBe(true);
    expect(allFeatObj.rsvp_passes).toBe(true);
  });

  it('enforces case-insensitive email uniqueness and tenant guest uniqueness', () => {
    env = createTempTestEnv(true);
    const { db } = env;
    const now = new Date().toISOString();

    expect(() =>
      db
        .prepare(
          `INSERT INTO users (id, tenant_id, email, name, role, password_hash, is_active, created_at)
           VALUES ('dup_admin', NULL, 'ADMIN@SHAADILINK.IN', 'Dup', 'PLATFORM_ADMIN', 'salt:hash', 1, ?)`,
        )
        .run(now),
    ).toThrow();

    expect(() =>
      db
        .prepare(
          `INSERT INTO guests (id, tenant_id, full_name, normalized_name, phone_raw, normalized_phone, side, max_party_size, status, source, created_at)
           VALUES ('dup_guest', 'tenant_annu_aman', 'Vikram Singh', 'vikram singh', '9876543210', '9876543210', 'GROOM', 2, 'APPROVED', 'COUPLE_LIST', ?)`,
        )
        .run(now),
    ).toThrow();
  });
});
