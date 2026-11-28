export class PhoneValidationError extends Error {
  readonly code = 'INVALID_PHONE';

  constructor(message = 'Phone number must normalize to 10 digits') {
    super(message);
    this.name = 'PhoneValidationError';
  }
}

export const RESERVED_SLUGS = new Set([
  'www',
  'admin',
  'api',
  'app',
  'static',
  'assets',
]);

export const TENANT_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])$/;

export function normalizePhone(raw: string): string {
  if (typeof raw !== 'string') {
    throw new PhoneValidationError('Phone number must be a string');
  }
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length !== 10) {
    throw new PhoneValidationError('Phone number must normalize to 10 digits');
  }
  return digits;
}

export function tryNormalizePhone(raw: string): string | null {
  try {
    return normalizePhone(raw);
  } catch {
    return null;
  }
}

export function isValidPhone(raw: string): boolean {
  return tryNormalizePhone(raw) !== null;
}

export function formatPhoneDisplay(normalized10: string): string {
  const clean = tryNormalizePhone(normalized10);
  if (!clean) {
    return normalized10;
  }
  return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
}

export function normalizeName(raw: string): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isValidName(raw: string, minLength = 1): boolean {
  return normalizeName(raw).length >= minLength;
}

export function normalizeSlug(raw: string): string {
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.trim().toLowerCase();
}

export function isReservedSlug(raw: string): boolean {
  return RESERVED_SLUGS.has(normalizeSlug(raw));
}

export function isValidTenantSlug(raw: string): boolean {
  const slug = normalizeSlug(raw);
  return TENANT_SLUG_REGEX.test(slug) && !RESERVED_SLUGS.has(slug);
}
