/**
 * Cryptography Tests
 */

import {
  generateSecureToken,
  generateUrlSafeToken,
  sha256,
  timingSafeEqual,
  encrypt,
  decrypt,
  generateRecoveryCodes,
} from '../auth/lib/utils/crypto';

describe('Crypto Utils', () => {
  describe('generateSecureToken', () => {
    it('should generate tokens of correct length', () => {
      const token = generateSecureToken(32);
      expect(token.length).toBe(64); // 32 bytes = 64 hex chars
    });

    it('should generate unique tokens', () => {
      const token1 = generateSecureToken();
      const token2 = generateSecureToken();
      expect(token1).not.toBe(token2);
    });
  });

  describe('generateUrlSafeToken', () => {
    it('should generate URL-safe tokens', () => {
      const token = generateUrlSafeToken(32);
      expect(token.length).toBe(32);
      expect(/^[A-Za-z0-9_-]+$/.test(token)).toBe(true);
    });
  });

  describe('sha256', () => {
    it('should hash strings consistently', () => {
      const hash1 = sha256('test');
      const hash2 = sha256('test');
      expect(hash1).toBe(hash2);
    });

    it('should produce different hashes for different inputs', () => {
      const hash1 = sha256('test1');
      const hash2 = sha256('test2');
      expect(hash1).not.toBe(hash2);
    });
  });

  describe('timingSafeEqual', () => {
    it('should return true for equal strings', () => {
      expect(timingSafeEqual('secret', 'secret')).toBe(true);
    });

    it('should return false for different strings', () => {
      expect(timingSafeEqual('secret1', 'secret2')).toBe(false);
    });

    it('should return false for different length strings', () => {
      expect(timingSafeEqual('short', 'longer')).toBe(false);
    });
  });

  describe('encrypt/decrypt', () => {
    const key = 'test-encryption-key-32-chars!!';

    it('should encrypt and decrypt successfully', () => {
      const plaintext = 'sensitive data';
      const encrypted = encrypt(plaintext, key);
      const decrypted = decrypt(encrypted, key);
      expect(decrypted).toBe(plaintext);
    });

    it('should produce different ciphertext for same plaintext', () => {
      const plaintext = 'test';
      const encrypted1 = encrypt(plaintext, key);
      const encrypted2 = encrypt(plaintext, key);
      expect(encrypted1).not.toBe(encrypted2);
    });

    it('should fail to decrypt with wrong key', () => {
      const plaintext = 'test';
      const encrypted = encrypt(plaintext, key);
      expect(() => decrypt(encrypted, 'wrong-key')).toThrow();
    });
  });

  describe('generateRecoveryCodes', () => {
    it('should generate correct number of codes', () => {
      const codes = generateRecoveryCodes(10);
      expect(codes.length).toBe(10);
    });

    it('should generate codes in correct format', () => {
      const codes = generateRecoveryCodes(5);
      codes.forEach(code => {
        expect(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)).toBe(true);
      });
    });

    it('should generate unique codes', () => {
      const codes = generateRecoveryCodes(10);
      const uniqueCodes = new Set(codes);
      expect(uniqueCodes.size).toBe(10);
    });
  });
});

