/**
 * Cryptographic Utilities
 * Secure hashing, token generation, and encryption utilities
 */

import crypto from 'crypto';
import argon2 from 'argon2';
import { nanoid } from 'nanoid';

/**
 * Generate cryptographically secure random token
 * @param length - Token length (default: 32 bytes = 64 hex chars)
 */
export function generateSecureToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate URL-safe random token
 * @param length - Token length (default: 32 characters)
 */
export function generateUrlSafeToken(length: number = 32): string {
  return nanoid(length);
}

/**
 * Hash a string using SHA-256
 * Used for token hashing (not passwords!)
 */
export function sha256(data: string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Hash a password using Argon2id
 * Argon2id is the recommended algorithm for password hashing (OWASP, 2023)
 */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536, // 64 MiB
    timeCost: 3,
    parallelism: 4,
  });
}

/**
 * Verify a password against an Argon2id hash
 */
export async function verifyPassword(
  hash: string,
  password: string
): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch (error) {
    return false;
  }
}

/**
 * Generate a device fingerprint hash
 * Combines multiple browser/device characteristics
 */
export function generateDeviceFingerprint(components: {
  userAgent: string;
  timezone?: string;
  language?: string;
  screen?: string;
  canvas?: string;
}): string {
  const data = [
    components.userAgent,
    components.timezone || '',
    components.language || '',
    components.screen || '',
    components.canvas || '',
  ].join('|');
  
  return sha256(data);
}

/**
 * Time-safe string comparison
 * Prevents timing attacks
 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Encrypt sensitive data using AES-256-GCM
 * Used for encrypting TOTP secrets in database
 */
export function encrypt(text: string, key: string): string {
  // Derive encryption key from provided key
  const derivedKey = crypto.scryptSync(key, 'salt', 32);
  
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey, iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  // Return IV + AuthTag + Encrypted Data
  return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
}

/**
 * Decrypt data encrypted with encrypt()
 */
export function decrypt(encryptedData: string, key: string): string {
  const parts = encryptedData.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted data format');
  }
  
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = parts[2];
  
  const derivedKey = crypto.scryptSync(key, 'salt', 32);
  
  const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}

/**
 * Generate recovery codes
 * Returns array of human-readable recovery codes
 */
export function generateRecoveryCodes(count: number = 10): string[] {
  const codes: string[] = [];
  
  for (let i = 0; i < count; i++) {
    // Generate 8-character codes (xxxx-xxxx format)
    const code = nanoid(8).toUpperCase();
    const formatted = code.slice(0, 4) + '-' + code.slice(4);
    codes.push(formatted);
  }
  
  return codes;
}

/**
 * Hash recovery codes for storage
 */
export async function hashRecoveryCodes(codes: string[]): Promise<string[]> {
  return Promise.all(codes.map(code => hashPassword(code)));
}

/**
 * Verify a recovery code against hashed codes
 * Returns the index of the matched code, or -1 if not found
 */
export async function verifyRecoveryCode(
  code: string,
  hashedCodes: string[]
): Promise<number> {
  for (let i = 0; i < hashedCodes.length; i++) {
    if (await verifyPassword(hashedCodes[i], code)) {
      return i;
    }
  }
  return -1;
}

