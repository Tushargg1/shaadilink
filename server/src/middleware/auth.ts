import crypto from 'node:crypto';
import type { CookieOptions, NextFunction, Request, Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import type {
  AuthUserDto,
  GuestDto,
  GuestSide,
  GuestSource,
  GuestStatus,
  SessionRole,
  SessionScope,
  UserRole,
} from '../../../shared/types.js';
import { getConfig } from '../config.js';

const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 } as const;
const KEY_LEN = 64;

export const PLATFORM_COOKIE_NAME = 'shaadi_platform_sid';
export const COUPLE_COOKIE_NAME = 'shaadi_couple_sid';

export function guestCookieName(slug: string): string {
  return `shaadi_guest_sid_${slug}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, KEY_LEN, SCRYPT_PARAMS)
    .toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex || !/^[0-9a-f]+$/i.test(keyHex) || keyHex.length % 2 !== 0) {
    return false;
  }
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, keyBuf.length, SCRYPT_PARAMS);
  return (
    derivedBuf.length === keyBuf.length &&
    crypto.timingSafeEqual(derivedBuf, keyBuf)
  );
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  return {
    rawToken,
    tokenHash: hashSessionToken(rawToken),
  };
}

interface SignedSessionPayload {
  scope: SessionScope;
  tenantId: string | null;
  userId: string | null;
  guestId: string | null;
  role: SessionRole;
  exp: number;
  jti: string;
}

let warnedMissingSecret = false;
let ephemeralProcessSecret: string | null = null;

export function getSessionSigningKey(): string {
  const configured = process.env.SESSION_SECRET || process.env.ADMIN_SECRET;
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    return crypto
      .createHmac('sha256', 'shaadilink-vercel-session-key')
      .update(process.env.BLOB_READ_WRITE_TOKEN)
      .digest('hex');
  }
  if (process.env.NODE_ENV === 'production' && process.env.REQUIRE_SESSION_SECRET === 'true') {
    throw new Error('SESSION_SECRET environment variable must be set in production.');
  }
  if (!ephemeralProcessSecret) {
    ephemeralProcessSecret = crypto.randomBytes(32).toString('hex');
  }
  if (process.env.NODE_ENV === 'production' && !warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn('[auth] SESSION_SECRET is not set; using random per-process signing key.');
  }
  return ephemeralProcessSecret;
}

function signSessionPayload(payload: SignedSessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

function verifySignedSessionToken(rawToken: string): SignedSessionPayload | null {
  const dot = rawToken.indexOf('.');
  if (dot <= 0) return null;
  const body = rawToken.slice(0, dot);
  const sig = rawToken.slice(dot + 1);
  if (!body || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function buildSessionCookieOptions(
  req: Request,
  maxAgeMs?: number,
): CookieOptions {
  const cfg = getConfig();
  const opts: CookieOptions = {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: Boolean(req.secure || cfg.COOKIE_SECURE),
  };
  if (typeof maxAgeMs === 'number') {
    opts.maxAge = maxAgeMs;
  }
  return opts;
}

export interface CreateSessionInput {
  scope: SessionScope;
  tenantId: string | null;
  userId: string | null;
  guestId: string | null;
  role: SessionRole;
  ttlMs?: number;
}

export function createSession(
  db: DatabaseSync,
  input: CreateSessionInput,
): { rawToken: string; expiresAt: string; ttlMs: number } {
  const cfg = getConfig();
  const ttlMs = input.ttlMs ?? cfg.SESSION_TTL_HOURS * 60 * 60 * 1000;
  const now = new Date();
  const expMs = now.getTime() + ttlMs;
  const expiresAt = new Date(expMs).toISOString();
  const rawToken = signSessionPayload({
    scope: input.scope,
    tenantId: input.tenantId,
    userId: input.userId,
    guestId: input.guestId,
    role: input.role,
    exp: expMs,
    jti: crypto.randomBytes(8).toString('hex'),
  });
  const tokenHash = hashSessionToken(rawToken);

  db.prepare(
    `
      INSERT INTO sessions (
        id, token_hash, scope, tenant_id, user_id, guest_id, role, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
  ).run(
    crypto.randomUUID(),
    tokenHash,
    input.scope,
    input.tenantId,
    input.userId,
    input.guestId,
    input.role,
    expiresAt,
    now.toISOString(),
  );

  return { rawToken, expiresAt, ttlMs };
}

export function revokeSessionByToken(
  db: DatabaseSync,
  rawToken: string | undefined,
): void {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  const signed = verifySignedSessionToken(rawToken);
  if (signed?.jti && signed.exp > Date.now()) {
    db.prepare('INSERT OR IGNORE INTO revoked_tokens (jti, expires_at) VALUES (?, ?)').run(
      signed.jti,
      new Date(signed.exp).toISOString(),
    );
  }
}

interface PlatformSessionRow {
  session_id: string;
  expires_at: string;
  id: string;
  tenant_id: string | null;
  email: string;
  name: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

interface CoupleSessionRow {
  session_id: string;
  expires_at: string;
  id: string;
  tenant_id: string;
  email: string;
  name: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}

interface GuestSessionRow {
  session_id: string;
  expires_at: string;
  id: string;
  tenant_id: string;
  full_name: string;
  normalized_name: string;
  phone_raw: string;
  normalized_phone: string;
  side: GuestSide;
  max_party_size: number;
  status: GuestStatus;
  source: GuestSource;
  referred_by_guest_id?: string | null;
  referred_by_name?: string;
  referred_by_phone?: string;
  revoked_at?: string | null;
  created_at: string;
}

export function attachAuth(db: DatabaseSync) {
  const deleteExpiredStmt = db.prepare('DELETE FROM sessions WHERE id = ?');
  const isTokenRevokedStmt = db.prepare('SELECT 1 AS revoked FROM revoked_tokens WHERE jti = ?');

  const verifyUnrevokedSignedToken = (rawToken: string): SignedSessionPayload | null => {
    const signed = verifySignedSessionToken(rawToken);
    if (!signed) return null;
    if (isTokenRevokedStmt.get(signed.jti)) return null;
    return signed;
  };

  const platformStmt = db.prepare(`
    SELECT
      s.id AS session_id,
      s.expires_at AS expires_at,
      u.id AS id,
      u.tenant_id AS tenant_id,
      u.email AS email,
      u.name AS name,
      u.role AS role,
      u.is_active AS is_active,
      u.created_at AS created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
      AND s.scope = 'PLATFORM'
      AND s.tenant_id IS NULL
      AND u.role = 'PLATFORM_ADMIN'
      AND u.tenant_id IS NULL
      AND u.is_active = 1
  `);

  const platformUserFallbackStmt = db.prepare(`
    SELECT id, tenant_id, email, name, role, is_active, created_at
    FROM users
    WHERE id = ? AND role = 'PLATFORM_ADMIN' AND tenant_id IS NULL AND is_active = 1
  `);

  const coupleUserFallbackStmt = db.prepare(`
    SELECT id, tenant_id, email, name, role, is_active, created_at
    FROM users
    WHERE id = ? AND tenant_id = ? AND role IN ('GROOM', 'BRIDE', 'SCANNER') AND is_active = 1
  `);

  const guestFallbackStmt = db.prepare(`
    SELECT id, tenant_id, full_name, normalized_name, phone_raw, normalized_phone,
           side, max_party_size, status, source,
           referred_by_guest_id, referred_by_name, referred_by_phone, revoked_at, created_at
    FROM guests
    WHERE id = ? AND tenant_id = ? AND status = 'APPROVED'
  `);

  const coupleStmt = db.prepare(`
    SELECT
      s.id AS session_id,
      s.expires_at AS expires_at,
      u.id AS id,
      u.tenant_id AS tenant_id,
      u.email AS email,
      u.name AS name,
      u.role AS role,
      u.is_active AS is_active,
      u.created_at AS created_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
      AND s.scope = 'COUPLE'
      AND s.tenant_id = ?
      AND u.tenant_id = ?
      AND u.role IN ('GROOM', 'BRIDE', 'SCANNER')
      AND u.is_active = 1
  `);

  const guestStmt = db.prepare(`
    SELECT
      s.id AS session_id,
      s.expires_at AS expires_at,
      g.id AS id,
      g.tenant_id AS tenant_id,
      g.full_name AS full_name,
      g.normalized_name AS normalized_name,
      g.phone_raw AS phone_raw,
      g.normalized_phone AS normalized_phone,
      g.side AS side,
      g.max_party_size AS max_party_size,
      g.status AS status,
      g.source AS source,
      g.referred_by_guest_id AS referred_by_guest_id,
      g.referred_by_name AS referred_by_name,
      g.referred_by_phone AS referred_by_phone,
      g.revoked_at AS revoked_at,
      g.created_at AS created_at
    FROM sessions s
    JOIN guests g ON g.id = s.guest_id
    WHERE s.token_hash = ?
      AND s.scope = 'GUEST'
      AND s.tenant_id = ?
      AND g.tenant_id = ?
      AND g.status = 'APPROVED'
  `);

  return (req: Request, _res: Response, next: NextFunction): void => {
    req.auth = {
      platformUser: null,
      coupleUser: null,
      guest: null,
    };

    const cookies = (req.cookies ?? {}) as Record<string, string | undefined>;
    const nowIso = new Date().toISOString();

    const platformRaw = cookies[PLATFORM_COOKIE_NAME];
    if (typeof platformRaw === 'string' && platformRaw.length > 0) {
      const row = platformStmt.get(hashSessionToken(platformRaw)) as
        | PlatformSessionRow
        | undefined;
      if (row) {
        if (row.expires_at <= nowIso) {
          deleteExpiredStmt.run(row.session_id);
        } else {
          req.auth.platformUser = {
            id: row.id,
            tenantId: row.tenant_id,
            email: row.email,
            name: row.name,
            role: row.role,
            isActive: row.is_active === 1,
            createdAt: row.created_at,
          };
        }
      } else {
        const signed = verifyUnrevokedSignedToken(platformRaw);
        if (signed && signed.scope === 'PLATFORM' && signed.userId) {
          const u = platformUserFallbackStmt.get(signed.userId) as any;
          if (u) {
            req.auth.platformUser = {
              id: u.id,
              tenantId: u.tenant_id,
              email: u.email,
              name: u.name,
              role: u.role,
              isActive: u.is_active === 1,
              createdAt: u.created_at,
            };
          }
        }
      }
    }

    if (req.tenantCtx) {
      const tenantId = req.tenantCtx.tenant.id;
      const coupleRaw = cookies[COUPLE_COOKIE_NAME];
      if (typeof coupleRaw === 'string' && coupleRaw.length > 0) {
        const row = coupleStmt.get(
          hashSessionToken(coupleRaw),
          tenantId,
          tenantId,
        ) as CoupleSessionRow | undefined;
        if (row) {
          if (row.expires_at <= nowIso) {
            deleteExpiredStmt.run(row.session_id);
          } else {
            req.auth.coupleUser = {
              id: row.id,
              tenantId: row.tenant_id,
              email: row.email,
              name: row.name,
              role: row.role,
              isActive: row.is_active === 1,
              createdAt: row.created_at,
            };
          }
        } else {
          const signed = verifyUnrevokedSignedToken(coupleRaw);
          if (signed && signed.scope === 'COUPLE' && signed.userId && signed.tenantId === tenantId) {
            const u = coupleUserFallbackStmt.get(signed.userId, tenantId) as any;
            if (u) {
              req.auth.coupleUser = {
                id: u.id,
                tenantId: u.tenant_id,
                email: u.email,
                name: u.name,
                role: u.role,
                isActive: u.is_active === 1,
                createdAt: u.created_at,
              };
            }
          }
        }
      }

      const gCookieKey = guestCookieName(req.tenantCtx.tenant.slug);
      const guestRaw = cookies[gCookieKey];
      if (typeof guestRaw === 'string' && guestRaw.length > 0) {
        const row = guestStmt.get(
          hashSessionToken(guestRaw),
          tenantId,
          tenantId,
        ) as GuestSessionRow | undefined;
        if (row) {
          if (row.expires_at <= nowIso) {
            deleteExpiredStmt.run(row.session_id);
          } else {
            req.auth.guest = {
              id: row.id,
              tenantId: row.tenant_id,
              fullName: row.full_name,
              normalizedName: row.normalized_name,
              phoneRaw: row.phone_raw,
              normalizedPhone: row.normalized_phone,
              side: row.side,
              maxPartySize: row.max_party_size,
              status: row.status,
              source: row.source,
              referredByGuestId: row.referred_by_guest_id ?? null,
              referredByName: row.referred_by_name ?? '',
              referredByPhone: row.referred_by_phone ?? '',
              revokedAt: row.revoked_at ?? null,
              createdAt: row.created_at,
            };
          }
        } else {
          const signed = verifyUnrevokedSignedToken(guestRaw);
          if (signed && signed.scope === 'GUEST' && signed.guestId && signed.tenantId === tenantId) {
            const g = guestFallbackStmt.get(signed.guestId, tenantId) as any;
            if (g) {
              req.auth.guest = {
                id: g.id,
                tenantId: g.tenant_id,
                fullName: g.full_name,
                normalizedName: g.normalized_name,
                phoneRaw: g.phone_raw,
                normalizedPhone: g.normalized_phone,
                side: g.side,
                maxPartySize: g.max_party_size,
                status: g.status,
                source: g.source,
                referredByGuestId: g.referred_by_guest_id ?? null,
                referredByName: g.referred_by_name ?? '',
                referredByPhone: g.referred_by_phone ?? '',
                revokedAt: g.revoked_at ?? null,
                createdAt: g.created_at,
              };
            }
          }
        }
      }
    }

    next();
  };
}

export function requireRole(...roles: SessionRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (roles.includes('PLATFORM_ADMIN') && req.auth?.platformUser) {
      next();
      return;
    }

    if (req.tenantCtx) {
      if (req.auth?.coupleUser && roles.includes(req.auth.coupleUser.role)) {
        next();
        return;
      }
      if (req.auth?.guest && roles.includes('GUEST')) {
        next();
        return;
      }
    }

    const isPlatformOnlyRoute =
      roles.length === 1 && roles[0] === 'PLATFORM_ADMIN';

    if (isPlatformOnlyRoute) {
      if (req.auth?.coupleUser || req.auth?.guest) {
        res.status(403).json({ error: 'FORBIDDEN' });
        return;
      }
      res.status(401).json({ error: 'UNAUTHENTICATED' });
      return;
    }

    if (!req.tenantCtx) {
      res.status(404).json({ error: 'TENANT_NOT_FOUND' });
      return;
    }

    if (
      req.auth?.coupleUser ||
      req.auth?.guest ||
      req.auth?.platformUser
    ) {
      res.status(403).json({ error: 'FORBIDDEN' });
      return;
    }

    res.status(401).json({ error: 'UNAUTHENTICATED' });
  };
}

export function mapUserRowToDto(row: {
  id: string;
  tenant_id: string | null;
  email: string;
  name: string;
  role: UserRole;
  is_active: number;
  created_at: string;
}): AuthUserDto {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    name: row.name,
    role: row.role,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
  };
}
