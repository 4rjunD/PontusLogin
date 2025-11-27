/**
 * Validation Tests
 */

import {
  validateEmail,
  isValidIP,
  sanitizeUserAgent,
  isHoneypotClean,
} from '../auth/lib/utils/validation';

describe('Validation Utils', () => {
  describe('validateEmail', () => {
    it('should validate correct email addresses', () => {
      const result = validateEmail('user@example.com');
      expect(result.valid).toBe(true);
      expect(result.email).toBe('user@example.com');
    });

    it('should lowercase and trim emails', () => {
      const result = validateEmail('  USER@EXAMPLE.COM  ');
      expect(result.valid).toBe(true);
      expect(result.email).toBe('user@example.com');
    });

    it('should reject invalid emails', () => {
      expect(validateEmail('invalid').valid).toBe(false);
      expect(validateEmail('no@domain').valid).toBe(false);
      expect(validateEmail('@example.com').valid).toBe(false);
      expect(validateEmail('user@').valid).toBe(false);
    });

    it('should reject emails that are too long', () => {
      const longEmail = 'a'.repeat(250) + '@example.com';
      expect(validateEmail(longEmail).valid).toBe(false);
    });
  });

  describe('isValidIP', () => {
    it('should validate IPv4 addresses', () => {
      expect(isValidIP('192.168.1.1')).toBe(true);
      expect(isValidIP('10.0.0.1')).toBe(true);
      expect(isValidIP('8.8.8.8')).toBe(true);
    });

    it('should reject invalid IPv4 addresses', () => {
      expect(isValidIP('256.1.1.1')).toBe(false);
      expect(isValidIP('1.1.1')).toBe(false);
      expect(isValidIP('not.an.ip.address')).toBe(false);
    });
  });

  describe('sanitizeUserAgent', () => {
    it('should remove control characters', () => {
      const ua = 'Mozilla/5.0\x00\x01\x1F';
      const sanitized = sanitizeUserAgent(ua);
      expect(sanitized).toBe('Mozilla/5.0');
    });

    it('should limit length to 500 characters', () => {
      const longUA = 'a'.repeat(1000);
      const sanitized = sanitizeUserAgent(longUA);
      expect(sanitized.length).toBe(500);
    });
  });

  describe('isHoneypotClean', () => {
    it('should return true for empty values', () => {
      expect(isHoneypotClean('')).toBe(true);
      expect(isHoneypotClean(null)).toBe(true);
      expect(isHoneypotClean(undefined)).toBe(true);
    });

    it('should return false for filled values', () => {
      expect(isHoneypotClean('spam')).toBe(false);
      expect(isHoneypotClean('http://spam.com')).toBe(false);
    });
  });
});

