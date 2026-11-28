import { describe, expect, it } from 'vitest';
import {
  formatPhoneDisplay,
  isReservedSlug,
  isValidName,
  isValidPhone,
  isValidTenantSlug,
  normalizeName,
  normalizePhone,
  normalizeSlug,
  PhoneValidationError,
  tryNormalizePhone,
} from '../../shared/normalize.js';

describe('shared/normalize', () => {
  describe('normalizePhone', () => {
    it('normalizes 10-digit, +91, and leading-0 Indian phone formats', () => {
      expect(normalizePhone('9876543210')).toBe('9876543210');
      expect(normalizePhone('+91 98765-43210')).toBe('9876543210');
      expect(normalizePhone('91 98765 43210')).toBe('9876543210');
      expect(normalizePhone('09876543210')).toBe('9876543210');
      expect(normalizePhone('(0) 98765-43210')).toBe('9876543210');
      expect(normalizePhone('  +91-9123456789  ')).toBe('9123456789');
    });

    it('rejects too-short, non-Indian prefixed, and empty/alpha inputs', () => {
      expect(() => normalizePhone('98765')).toThrow(PhoneValidationError);
      expect(() => normalizePhone('19876543210')).toThrow(PhoneValidationError);
      expect(() => normalizePhone('449876543210')).toThrow(PhoneValidationError);
      expect(() => normalizePhone('9198765432109')).toThrow(PhoneValidationError);
      expect(() => normalizePhone('')).toThrow(PhoneValidationError);
      expect(() => normalizePhone('abc-def-ghij')).toThrow(PhoneValidationError);
    });

    it('provides non-throwing tryNormalizePhone, isValidPhone, and formatPhoneDisplay', () => {
      expect(tryNormalizePhone('+91 98765 43210')).toBe('9876543210');
      expect(tryNormalizePhone('12345')).toBeNull();
      expect(isValidPhone('09876543210')).toBe(true);
      expect(isValidPhone('12345')).toBe(false);
      expect(formatPhoneDisplay('9876543210')).toBe('+91 98765 43210');
    });
  });

  describe('normalizeName', () => {
    it('trims, collapses whitespace, applies NFKC, and lowercases', () => {
      expect(normalizeName('  Ananya   Sharma  ')).toBe('ananya sharma');
      expect(normalizeName('Vikram\t\nSingh')).toBe('vikram singh');
      expect(normalizeName('   ')).toBe('');
      expect(isValidName('  A  ')).toBe(true);
      expect(isValidName('   ')).toBe(false);
      expect(isValidName('A', 2)).toBe(false);
    });
  });

  describe('slug helpers', () => {
    it('validates valid slugs and blocks reserved slugs and malformed formats', () => {
      expect(normalizeSlug('  Annu-Aman  ')).toBe('annu-aman');
      expect(isValidTenantSlug('annu-aman')).toBe(true);
      expect(isValidTenantSlug('rohan2026')).toBe(true);
      expect(isReservedSlug('Admin')).toBe(true);
      expect(isValidTenantSlug('www')).toBe(false);
      expect(isValidTenantSlug('admin')).toBe(false);
      expect(isValidTenantSlug('api')).toBe(false);
      expect(isValidTenantSlug('app')).toBe(false);
      expect(isValidTenantSlug('static')).toBe(false);
      expect(isValidTenantSlug('assets')).toBe(false);
      expect(isValidTenantSlug('-bad')).toBe(false);
      expect(isValidTenantSlug('bad-')).toBe(false);
      expect(isValidTenantSlug('a.b')).toBe(false);
      expect(isValidTenantSlug('a')).toBe(false);
    });
  });
});
