import type { DatabaseSync } from 'node:sqlite';
import { DEFAULT_GATING_CONFIG } from '../../../shared/types.js';

const DEFAULT_GATING_JSON = JSON.stringify(DEFAULT_GATING_CONFIG).replace(/'/g, "''");

export function applySchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      price_inr INTEGER NOT NULL CHECK (price_inr >= 0),
      max_events INTEGER NOT NULL CHECK (max_events >= 1),
      max_guests INTEGER NOT NULL CHECK (max_guests >= 1),
      max_photos INTEGER NOT NULL CHECK (max_photos >= 1),
      features_json TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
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
      latitude REAL,
      longitude REAL,
      hero_image_url TEXT NOT NULL DEFAULT '',
      groom_image_url TEXT NOT NULL DEFAULT '',
      bride_image_url TEXT NOT NULL DEFAULT '',
      theme_preset TEXT NOT NULL DEFAULT 'ROYAL_MAROON',
      reveal_style TEXT NOT NULL DEFAULT 'CURTAIN'
        CHECK (reveal_style IN ('CURTAIN', 'ENVELOPE', 'NONE')),
      music_enabled INTEGER NOT NULL DEFAULT 0 CHECK (music_enabled IN (0, 1)),
      music_url TEXT,
      hashtag TEXT NOT NULL DEFAULT '',
      blessing_text TEXT NOT NULL DEFAULT '',
      hero_subtitle TEXT NOT NULL DEFAULT '',
      story_text TEXT NOT NULL DEFAULT '',
      groom_bio TEXT NOT NULL DEFAULT '',
      groom_photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
      bride_bio TEXT NOT NULL DEFAULT '',
      bride_photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
      plan_id TEXT NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
      plan_purchased INTEGER NOT NULL DEFAULT 0 CHECK (plan_purchased IN (0, 1)),
      plan_price_inr INTEGER NOT NULL DEFAULT 999,
      plan_purchased_at TEXT,
      requested_slug TEXT,
      custom_domain TEXT,
      couple_paused INTEGER NOT NULL DEFAULT 0 CHECK (couple_paused IN (0, 1)),
      admin_feature_overrides_json TEXT NOT NULL DEFAULT '{}',
      couple_feature_toggles_json TEXT NOT NULL DEFAULT '{}',
      gating_config_json TEXT NOT NULL DEFAULT '${DEFAULT_GATING_JSON}',
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tenants_plan_id ON tenants(plan_id);
    CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('PLATFORM_ADMIN', 'GROOM', 'BRIDE', 'SCANNER')),
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL,
      CHECK (
        (role = 'PLATFORM_ADMIN' AND tenant_id IS NULL) OR
        (role IN ('GROOM', 'BRIDE', 'SCANNER') AND tenant_id IS NOT NULL)
      )
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users(LOWER(email));
    CREATE INDEX IF NOT EXISTS idx_users_tenant_role ON users(tenant_id, role);

    CREATE TABLE IF NOT EXISTS guests (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      phone_raw TEXT NOT NULL,
      normalized_phone TEXT NOT NULL,
      side TEXT NOT NULL DEFAULT 'BOTH' CHECK (side IN ('GROOM', 'BRIDE', 'BOTH')),
      max_party_size INTEGER NOT NULL DEFAULT 4 CHECK (max_party_size >= 1),
      status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('APPROVED', 'REVOKED')),
      source TEXT NOT NULL DEFAULT 'COUPLE_LIST' CHECK (source IN ('COUPLE_LIST', 'ACCESS_REQUEST', 'GUEST_REFERRAL')),
      referred_by_guest_id TEXT REFERENCES guests(id) ON DELETE SET NULL,
      referred_by_name TEXT NOT NULL DEFAULT '',
      referred_by_phone TEXT NOT NULL DEFAULT '',
      revoked_at TEXT,
      created_at TEXT NOT NULL,
      UNIQUE (tenant_id, normalized_phone, normalized_name)
    );

    CREATE INDEX IF NOT EXISTS idx_guests_tenant_lookup ON guests(tenant_id, normalized_phone, normalized_name);
    CREATE INDEX IF NOT EXISTS idx_guests_tenant_status ON guests(tenant_id, status);

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      scope TEXT NOT NULL CHECK (scope IN ('PLATFORM', 'COUPLE', 'GUEST')),
      tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
      user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      guest_id TEXT REFERENCES guests(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('PLATFORM_ADMIN', 'GROOM', 'BRIDE', 'SCANNER', 'GUEST')),
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      CHECK (
        (scope = 'PLATFORM' AND tenant_id IS NULL AND user_id IS NOT NULL AND guest_id IS NULL) OR
        (scope = 'COUPLE' AND tenant_id IS NOT NULL AND user_id IS NOT NULL AND guest_id IS NULL) OR
        (scope = 'GUEST' AND tenant_id IS NOT NULL AND guest_id IS NOT NULL AND user_id IS NULL)
      )
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_tenant_id ON sessions(tenant_id);

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('MAIN_WEDDING', 'HALDI', 'MEHENDI', 'SANGEET', 'RECEPTION', 'OTHER')),
      is_extra_festival INTEGER NOT NULL DEFAULT 0 CHECK (is_extra_festival IN (0, 1)),
      is_visible INTEGER NOT NULL DEFAULT 1 CHECK (is_visible IN (0, 1)),
      event_date TEXT NOT NULL DEFAULT '',
      start_time TEXT NOT NULL DEFAULT '',
      end_time TEXT NOT NULL DEFAULT '',
      venue_name TEXT NOT NULL DEFAULT '',
      venue_address TEXT NOT NULL DEFAULT '',
      map_url TEXT NOT NULL DEFAULT '',
      latitude REAL,
      longitude REAL,
      dress_code TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_events_tenant_sort ON events(tenant_id, sort_order, event_date);

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      bucket TEXT NOT NULL CHECK (bucket IN ('PREWEDDING', 'MAIN_GALLERY', 'VISITOR_GALLERY', 'FAMILY', 'COUPLE_AVATAR')),
      storage_key TEXT NOT NULL UNIQUE,
      storage_url TEXT NOT NULL DEFAULT '',
      original_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL CHECK (size_bytes >= 0),
      caption TEXT NOT NULL DEFAULT '',
      event_tag TEXT NOT NULL DEFAULT '',
      uploaded_by_role TEXT NOT NULL CHECK (uploaded_by_role IN ('PLATFORM_ADMIN', 'GROOM', 'BRIDE', 'SCANNER', 'GUEST')),
      uploaded_by_guest_id TEXT REFERENCES guests(id) ON DELETE SET NULL,
      uploaded_by_name TEXT NOT NULL DEFAULT '',
      approval_status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
      reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_media_tenant_bucket ON media_assets(tenant_id, bucket, sort_order, created_at);

    CREATE TABLE IF NOT EXISTS family_members (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      side TEXT NOT NULL CHECK (side IN ('GROOM', 'BRIDE')),
      name TEXT NOT NULL,
      designation TEXT NOT NULL DEFAULT '',
      relation_note TEXT NOT NULL DEFAULT '',
      photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_family_tenant_side ON family_members(tenant_id, side, sort_order);

    CREATE TABLE IF NOT EXISTS live_updates (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      event_id TEXT REFERENCES events(id) ON DELETE SET NULL,
      category TEXT NOT NULL CHECK (category IN ('BARAAT', 'FOOD_DINNER', 'EVENT', 'GENERAL')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_pinned INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0, 1)),
      published_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      published_by_role TEXT NOT NULL CHECK (published_by_role IN ('GROOM', 'BRIDE', 'PLATFORM_ADMIN')),
      published_by_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_live_updates_tenant_created ON live_updates(tenant_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS access_requests (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      phone_raw TEXT NOT NULL,
      normalized_phone TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      side_hint TEXT NOT NULL DEFAULT 'BOTH' CHECK (side_hint IN ('GROOM', 'BRIDE', 'BOTH')),
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
      reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_access_requests_tenant_status ON access_requests(tenant_id, status, created_at DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_access_requests_pending_unique
      ON access_requests(tenant_id, normalized_phone, normalized_name)
      WHERE status = 'PENDING';

    CREATE TABLE IF NOT EXISTS rsvps (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      attending_status TEXT NOT NULL CHECK (attending_status IN ('ATTENDING', 'NOT_ATTENDING')),
      party_size INTEGER NOT NULL CHECK (party_size >= 0),
      meal_preference TEXT NOT NULL DEFAULT 'VEG' CHECK (meal_preference IN ('VEG', 'NON_VEG', 'JAIN', 'MIXED')),
      attendee_names_json TEXT NOT NULL DEFAULT '[]',
      dietary_notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE (tenant_id, guest_id),
      CHECK (
        (attending_status = 'ATTENDING' AND party_size >= 1) OR
        (attending_status = 'NOT_ATTENDING' AND party_size = 0)
      )
    );

    CREATE INDEX IF NOT EXISTS idx_rsvps_tenant_status ON rsvps(tenant_id, attending_status);

    CREATE TABLE IF NOT EXISTS entrance_passes (
      id TEXT PRIMARY KEY,
      tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
      rsvp_id TEXT NOT NULL REFERENCES rsvps(id) ON DELETE CASCADE,
      guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
      pass_code TEXT NOT NULL,
      pass_token TEXT NOT NULL UNIQUE,
      member_index INTEGER NOT NULL CHECK (member_index >= 1),
      holder_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'VALID' CHECK (status IN ('VALID', 'CHECKED_IN', 'VOID')),
      checked_in_at TEXT,
      checked_in_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      UNIQUE (tenant_id, pass_code)
    );

    CREATE INDEX IF NOT EXISTS idx_passes_tenant_rsvp ON entrance_passes(tenant_id, rsvp_id, member_index);
    CREATE INDEX IF NOT EXISTS idx_passes_tenant_guest ON entrance_passes(tenant_id, guest_id);

    CREATE TABLE IF NOT EXISTS template_overrides (
      slug TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DEACTIVATED', 'DELETED')),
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
      window_start INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tenant_storage_configs (
      tenant_id TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
      provider TEXT NOT NULL DEFAULT 'PLATFORM_DEFAULT' CHECK (provider IN ('PLATFORM_DEFAULT', 'VERCEL_BLOB', 'CLOUDINARY', 'SUPABASE_STORAGE')),
      account_email TEXT NOT NULL DEFAULT '',
      storage_link TEXT NOT NULL DEFAULT '',
      bucket_or_cloud TEXT NOT NULL DEFAULT '',
      encrypted_token TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );
  `);

  const tplCols = db.prepare(`PRAGMA table_info(template_overrides)`).all() as Array<{ name: string }>;
  if (!tplCols.some((c) => c.name === 'category_override')) {
    db.exec(`ALTER TABLE template_overrides ADD COLUMN category_override TEXT`);
  }

  // Ensure new columns exist on older SQLite databases
  const cols = db.prepare(`PRAGMA table_info(tenants)`).all() as Array<{ name: string }>;
  const colSet = new Set(cols.map((c) => c.name));
  const extraCols: Array<[string, string]> = [
    ['wedding_time', "TEXT NOT NULL DEFAULT ''"],
    ['venue_name', "TEXT NOT NULL DEFAULT ''"],
    ['venue_address', "TEXT NOT NULL DEFAULT ''"],
    ['map_url', "TEXT NOT NULL DEFAULT ''"],
    ['latitude', 'REAL'],
    ['longitude', 'REAL'],
    ['hero_image_url', "TEXT NOT NULL DEFAULT ''"],
    ['groom_image_url', "TEXT NOT NULL DEFAULT ''"],
    ['bride_image_url', "TEXT NOT NULL DEFAULT ''"],
    ['plan_purchased', 'INTEGER NOT NULL DEFAULT 0'],
    ['plan_price_inr', 'INTEGER NOT NULL DEFAULT 999'],
    ['plan_purchased_at', 'TEXT'],
    ['requested_slug', 'TEXT'],
    ['custom_domain', 'TEXT'],
    ['couple_paused', 'INTEGER NOT NULL DEFAULT 0'],
    ['go_live_at', 'TEXT'],
    ['expires_at', 'TEXT'],
  ];
  for (const [colName, colDef] of extraCols) {
    if (!colSet.has(colName)) {
      db.exec(`ALTER TABLE tenants ADD COLUMN ${colName} ${colDef}`);
    }
  }

  // Ensure approval columns exist on media_assets
  const mediaCols = new Set(
    (db.prepare(`PRAGMA table_info(media_assets)`).all() as Array<{ name: string }>).map((c) => c.name),
  );
  if (!mediaCols.has('approval_status')) {
    db.exec(`ALTER TABLE media_assets ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'APPROVED'`);
  }
  if (!mediaCols.has('reviewed_by_user_id')) {
    db.exec(`ALTER TABLE media_assets ADD COLUMN reviewed_by_user_id TEXT`);
  }
  if (!mediaCols.has('reviewed_at')) {
    db.exec(`ALTER TABLE media_assets ADD COLUMN reviewed_at TEXT`);
  }
  if (!mediaCols.has('storage_url')) {
    db.exec(`ALTER TABLE media_assets ADD COLUMN storage_url TEXT NOT NULL DEFAULT ''`);
  }

  // Ensure new referral/revocation columns & CHECK constraint exist on guests
  const guestDdlRow = db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='guests'`).get() as { sql?: string } | undefined;
  if (guestDdlRow?.sql && !guestDdlRow.sql.includes("'GUEST_REFERRAL'")) {
    const gCols = new Set(
      (db.prepare(`PRAGMA table_info(guests)`).all() as Array<{ name: string }>).map((c) => c.name),
    );
    const refIdExpr = gCols.has('referred_by_guest_id') ? 'referred_by_guest_id' : 'NULL';
    const refNameExpr = gCols.has('referred_by_name') ? 'referred_by_name' : "''";
    const refPhoneExpr = gCols.has('referred_by_phone') ? 'referred_by_phone' : "''";
    const revokedAtExpr = gCols.has('revoked_at') ? 'revoked_at' : 'NULL';
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE guests_new (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        normalized_name TEXT NOT NULL,
        phone_raw TEXT NOT NULL,
        normalized_phone TEXT NOT NULL,
        side TEXT NOT NULL DEFAULT 'BOTH' CHECK (side IN ('GROOM', 'BRIDE', 'BOTH')),
        max_party_size INTEGER NOT NULL DEFAULT 4 CHECK (max_party_size >= 1),
        status TEXT NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('APPROVED', 'REVOKED')),
        source TEXT NOT NULL DEFAULT 'COUPLE_LIST' CHECK (source IN ('COUPLE_LIST', 'ACCESS_REQUEST', 'GUEST_REFERRAL')),
        referred_by_guest_id TEXT REFERENCES guests(id) ON DELETE SET NULL,
        referred_by_name TEXT NOT NULL DEFAULT '',
        referred_by_phone TEXT NOT NULL DEFAULT '',
        revoked_at TEXT,
        created_at TEXT NOT NULL,
        UNIQUE (tenant_id, normalized_phone, normalized_name)
      );
      INSERT INTO guests_new (
        id, tenant_id, full_name, normalized_name, phone_raw, normalized_phone,
        side, max_party_size, status, source,
        referred_by_guest_id, referred_by_name, referred_by_phone, revoked_at, created_at
      )
      SELECT
        id, tenant_id, full_name, normalized_name, phone_raw, normalized_phone,
        side, max_party_size, status, source,
        ${refIdExpr}, ${refNameExpr}, ${refPhoneExpr}, ${revokedAtExpr}, created_at
      FROM guests;
      DROP TABLE guests;
      ALTER TABLE guests_new RENAME TO guests;
      CREATE INDEX IF NOT EXISTS idx_guests_tenant_lookup ON guests(tenant_id, normalized_phone, normalized_name);
      CREATE INDEX IF NOT EXISTS idx_guests_tenant_status ON guests(tenant_id, status);
      PRAGMA foreign_keys = ON;
    `);
  }

  // Migrate legacy CHECK constraints on tenants (theme_preset enum / status without PENDING)
  const ddlRow = db.prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='tenants'`).get() as { sql?: string } | undefined;
  if (ddlRow?.sql && (ddlRow.sql.includes("CHECK (theme_preset IN") || !ddlRow.sql.includes("'PENDING'"))) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE tenants_new (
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
        latitude REAL,
        longitude REAL,
        hero_image_url TEXT NOT NULL DEFAULT '',
        groom_image_url TEXT NOT NULL DEFAULT '',
        bride_image_url TEXT NOT NULL DEFAULT '',
        theme_preset TEXT NOT NULL DEFAULT 'ROYAL_MAROON',
        reveal_style TEXT NOT NULL DEFAULT 'CURTAIN' CHECK (reveal_style IN ('CURTAIN', 'ENVELOPE', 'NONE')),
        music_enabled INTEGER NOT NULL DEFAULT 0 CHECK (music_enabled IN (0, 1)),
        music_url TEXT,
        hashtag TEXT NOT NULL DEFAULT '',
        blessing_text TEXT NOT NULL DEFAULT '',
        hero_subtitle TEXT NOT NULL DEFAULT '',
        story_text TEXT NOT NULL DEFAULT '',
        groom_bio TEXT NOT NULL DEFAULT '',
        groom_photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
        bride_bio TEXT NOT NULL DEFAULT '',
        bride_photo_media_id TEXT REFERENCES media_assets(id) ON DELETE SET NULL,
        plan_id TEXT NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
        admin_feature_overrides_json TEXT NOT NULL DEFAULT '{}',
        couple_feature_toggles_json TEXT NOT NULL DEFAULT '{}',
        gating_config_json TEXT NOT NULL DEFAULT '${DEFAULT_GATING_JSON}',
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO tenants_new (
        id, slug, title, groom_name, bride_name, wedding_date, wedding_time, city,
        venue_name, venue_address, map_url, latitude, longitude, hero_image_url, groom_image_url, bride_image_url,
        theme_preset, reveal_style, music_enabled, music_url, hashtag, blessing_text, hero_subtitle, story_text,
        groom_bio, groom_photo_media_id, bride_bio, bride_photo_media_id, plan_id,
        admin_feature_overrides_json, couple_feature_toggles_json, gating_config_json, status, created_at, updated_at
      )
      SELECT
        id, slug, title, groom_name, bride_name, wedding_date, wedding_time, city,
        venue_name, venue_address, map_url, latitude, longitude, hero_image_url, groom_image_url, bride_image_url,
        theme_preset, reveal_style, music_enabled, music_url, hashtag, blessing_text, hero_subtitle, story_text,
        groom_bio, groom_photo_media_id, bride_bio, bride_photo_media_id, plan_id,
        admin_feature_overrides_json, couple_feature_toggles_json, gating_config_json, status, created_at, updated_at
      FROM tenants;
      DROP TABLE tenants;
      ALTER TABLE tenants_new RENAME TO tenants;
      CREATE INDEX IF NOT EXISTS idx_tenants_plan_id ON tenants(plan_id);
      CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);
      PRAGMA foreign_keys = ON;
    `);
  }
}
