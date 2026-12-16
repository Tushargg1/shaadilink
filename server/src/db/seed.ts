import type { DatabaseSync } from 'node:sqlite';
import { normalizeName, normalizePhone } from '../../../shared/normalize.js';
import { DEFAULT_GATING_CONFIG, type PlanFeatureSet } from '../../../shared/types.js';
import { withTransaction } from './client.js';
import { hashPassword } from '../middleware/auth.js';

const NORMAL_SITE_FEATURES: PlanFeatureSet = {
  extra_festivals: false,
  family_details: false,
  prewedding_gallery: false,
  live_updates: false,
  guest_gating: false,
  main_gallery: false,
  visitor_gallery: false,
  rsvp_passes: false,
};

const ALL_TRUE_FEATURES: PlanFeatureSet = {
  extra_festivals: true,
  family_details: true,
  prewedding_gallery: true,
  live_updates: true,
  guest_gating: true,
  main_gallery: true,
  visitor_gallery: true,
  rsvp_passes: true,
};

export function seedDatabase(db: DatabaseSync): void {
  const now = new Date().toISOString();

  withTransaction(db, () => {
    const upsertPlan = db.prepare(`
      INSERT INTO subscription_plans (
        id, slug, name, price_inr, max_events, max_guests, max_photos, features_json, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        slug = excluded.slug,
        name = excluded.name,
        price_inr = excluded.price_inr,
        max_events = excluded.max_events,
        max_guests = excluded.max_guests,
        max_photos = excluded.max_photos,
        features_json = excluded.features_json,
        is_active = 1
    `);

    upsertPlan.run(
      'plan_normal',
      'normal',
      'Normal Site (1 Month Max)',
      999,
      3,
      1,
      1,
      JSON.stringify(NORMAL_SITE_FEATURES),
      1,
      now,
    );
    upsertPlan.run(
      'plan_all_features',
      'all-features',
      'All Features (Never-Ending Link)',
      3999,
      25,
      2500,
      2000,
      JSON.stringify(ALL_TRUE_FEATURES),
      1,
      now,
    );

    // Migrate any legacy 3-tier plans to the 2-package model
    db.prepare(`UPDATE tenants SET plan_id = 'plan_normal' WHERE plan_id = 'plan_essential'`).run();
    db.prepare(`UPDATE tenants SET plan_id = 'plan_all_features' WHERE plan_id IN ('plan_premium', 'plan_bespoke')`).run();
    db.prepare(`DELETE FROM subscription_plans WHERE id NOT IN ('plan_normal', 'plan_all_features')`).run();

    const adminEmail = (
      process.env.SEED_ADMIN_EMAIL || 'admin@shaadilink.in'
    )
      .trim()
      .toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin@1234';

    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (
        id, tenant_id, email, name, role, password_hash, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run(
      'user_platform_admin',
      null,
      adminEmail,
      'ShaadiLink Admin',
      'PLATFORM_ADMIN',
      hashPassword(adminPassword),
      1,
      now,
    );

    // Ensure primary owner admin (tushar7323@gmail.com) is always active with PLATFORM_ADMIN role
    db.prepare(`
      INSERT INTO users (id, tenant_id, email, name, role, password_hash, is_active, created_at)
      VALUES (?, NULL, ?, ?, 'PLATFORM_ADMIN', ?, 1, ?)
      ON CONFLICT(email) DO UPDATE SET
        role = 'PLATFORM_ADMIN',
        tenant_id = NULL,
        password_hash = excluded.password_hash,
        is_active = 1
    `).run(
      'user_tushar_admin',
      'tushar7323@gmail.com',
      'Tushar Admin',
      hashPassword('Tushar@123'),
      now,
    );

    db.prepare(`
      INSERT OR IGNORE INTO tenants (
        id, slug, title, groom_name, bride_name, wedding_date, city,
        theme_preset, reveal_style, music_enabled, music_url,
        hashtag, blessing_text, hero_subtitle, story_text,
        groom_bio, groom_photo_media_id, bride_bio, bride_photo_media_id,
        plan_id, admin_feature_overrides_json, couple_feature_toggles_json,
        gating_config_json, status, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?
      )
    `).run(
      'tenant_annu_aman',
      'annu-aman',
      'Annu & Aman — Shubh Vivah',
      'Aman Verma',
      'Ananya (Annu) Sharma',
      '2026-12-12',
      'Jaipur',
      'ROYAL_MAROON',
      'CURTAIN',
      0,
      null,
      '#AnnuKiAman',
      '|| Vakratunda Mahakaya || With the blessings of our elders and families, we invite you to celebrate our union.',
      'Two Hearts, One Royal Celebration in the Pink City',
      'What began over filter coffee in Bengaluru turned into endless journeys, shared dreams, and now a lifetime together in Jaipur.',
      'Software architect, classical music enthusiast, and forever chai connoisseur.',
      null,
      'Design researcher, Kathak dancer, and curator of every joyful detail of this wedding.',
      null,
      'plan_all_features',
      '{}',
      JSON.stringify(ALL_TRUE_FEATURES),
      JSON.stringify(DEFAULT_GATING_CONFIG),
      'ACTIVE',
      now,
      now,
    );

    const couplePasswordHash = hashPassword('Couple@1234');
    const scannerPasswordHash = hashPassword('Scanner@1234');

    insertUser.run(
      'user_annu_groom',
      'tenant_annu_aman',
      'groom@annu-aman.in',
      'Aman Verma',
      'GROOM',
      couplePasswordHash,
      1,
      now,
    );
    insertUser.run(
      'user_annu_bride',
      'tenant_annu_aman',
      'bride@annu-aman.in',
      'Ananya Sharma',
      'BRIDE',
      couplePasswordHash,
      1,
      now,
    );
    insertUser.run(
      'user_annu_scanner',
      'tenant_annu_aman',
      'scanner@annu-aman.in',
      'Gatekeeper Team',
      'SCANNER',
      scannerPasswordHash,
      1,
      now,
    );

    const insertEvent = db.prepare(`
      INSERT OR IGNORE INTO events (
        id, tenant_id, title, category, is_extra_festival, is_visible,
        event_date, start_time, end_time, venue_name, venue_address,
        map_url, latitude, longitude, dress_code, description, sort_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertEvent.run(
      'event_annu_haldi',
      'tenant_annu_aman',
      'Haldi Ceremony',
      'HALDI',
      1,
      1,
      '2026-12-11',
      '10:00',
      '13:00',
      'Surya Courtyard, Rambagh Palace',
      'Bhawani Singh Road, Jaipur, Rajasthan 302005',
      'https://maps.google.com/?q=26.8982,75.8082',
      26.8982,
      75.8082,
      'Shades of Marigold & Mustard',
      'Morning turmeric blessings with dholak, marigold showers, and traditional folk songs.',
      1,
      now,
    );
    insertEvent.run(
      'event_annu_mehendi',
      'tenant_annu_aman',
      'Mehendi & Henna Afternoon',
      'MEHENDI',
      1,
      1,
      '2026-12-11',
      '15:30',
      '18:30',
      'Bagh Lawn, Rambagh Palace',
      'Bhawani Singh Road, Jaipur, Rajasthan 302005',
      'https://maps.google.com/?q=26.8985,75.8086',
      26.8985,
      75.8086,
      'Emerald Green & Festive Florals',
      'Intricate Rajasthani henna artistry, lac bangle stalls, and high-tea chaat.',
      2,
      now,
    );
    insertEvent.run(
      'event_annu_sangeet',
      'tenant_annu_aman',
      'Sangeet Night',
      'SANGEET',
      1,
      1,
      '2026-12-11',
      '20:00',
      '23:45',
      'Darbar Hall, Jaipur',
      'Bhawani Singh Road, Jaipur, Rajasthan 302005',
      'https://maps.google.com/?q=26.8989,75.8091',
      26.8989,
      75.8091,
      'Royal Indo-Western Glam',
      'Choreographed family performances, Sufi melodies, and midnight dance floor.',
      3,
      now,
    );
    insertEvent.run(
      'event_annu_wedding',
      'tenant_annu_aman',
      'Shubh Vivah (Baraat & Pheras)',
      'MAIN_WEDDING',
      0,
      1,
      '2026-12-12',
      '18:30',
      '23:30',
      'Jaigarh Grand Mandapam',
      'Amer Road, Jaipur, Rajasthan 302002',
      'https://maps.google.com/?q=26.9851,75.8456',
      26.9851,
      75.8456,
      'Traditional Silk & Heritage Couture',
      'Baraat procession at 6:30 PM, Varmala at 7:45 PM, and sacred Pheras under the stars followed by royal feast.',
      4,
      now,
    );

    const insertFamily = db.prepare(`
      INSERT OR IGNORE INTO family_members (
        id, tenant_id, side, name, designation, relation_note, photo_media_id, sort_order, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertFamily.run(
      'family_annu_g1',
      'tenant_annu_aman',
      'GROOM',
      'Rajesh Verma',
      'Father of the Groom',
      'Warmly welcomes all guests to the Verma family celebration',
      null,
      1,
      now,
    );
    insertFamily.run(
      'family_annu_g2',
      'tenant_annu_aman',
      'GROOM',
      'Sunita Verma',
      'Mother of the Groom',
      'Hosts the baraat welcome & blessings',
      null,
      2,
      now,
    );
    insertFamily.run(
      'family_annu_b1',
      'tenant_annu_aman',
      'BRIDE',
      'Mahesh Sharma',
      'Father of the Bride',
      'Looks forward to welcoming you to Jaipur',
      null,
      1,
      now,
    );
    insertFamily.run(
      'family_annu_b2',
      'tenant_annu_aman',
      'BRIDE',
      'Kavita Sharma',
      'Mother of the Bride',
      'Curator of traditions and family hospitality',
      null,
      2,
      now,
    );

    const insertGuest = db.prepare(`
      INSERT OR IGNORE INTO guests (
        id, tenant_id, full_name, normalized_name, phone_raw, normalized_phone,
        side, max_party_size, status, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertGuest.run(
      'guest_annu_1',
      'tenant_annu_aman',
      'Vikram Singh',
      normalizeName('Vikram Singh'),
      '9876543210',
      normalizePhone('9876543210'),
      'GROOM',
      4,
      'APPROVED',
      'COUPLE_LIST',
      now,
    );
    insertGuest.run(
      'guest_annu_2',
      'tenant_annu_aman',
      'Priya Nair',
      normalizeName('Priya Nair'),
      '9123456789',
      normalizePhone('9123456789'),
      'BRIDE',
      2,
      'APPROVED',
      'COUPLE_LIST',
      now,
    );
  });
}
