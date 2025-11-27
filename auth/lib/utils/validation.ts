/**
 * Input Validation Utilities
 * Validate and sanitize user inputs to prevent injection attacks
 */

import { z } from 'zod';

/**
 * Email validation schema
 */
export const emailSchema = z
  .string()
  .email('Invalid email format')
  .max(255, 'Email too long')
  .transform(email => email.toLowerCase().trim());

/**
 * Validate email address
 */
export function validateEmail(email: string): { valid: boolean; email?: string; error?: string } {
  try {
    const validated = emailSchema.parse(email);
    return { valid: true, email: validated };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { valid: false, error: error.errors[0].message };
    }
    return { valid: false, error: 'Invalid email' };
  }
}

/**
 * Strict password validation
 * Requirements:
 * - Minimum 12 characters
 * - At least one uppercase letter
 * - At least one lowercase letter
 * - At least one number
 * - At least one special character
 */
export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
  strength: 'weak' | 'medium' | 'strong';
}

export function validatePassword(password: string): PasswordValidationResult {
  const errors: string[] = [];
  let strength: 'weak' | 'medium' | 'strong' = 'weak';

  // Minimum length
  if (password.length < 12) {
    errors.push('Password must be at least 12 characters long');
  }

  // Maximum length (prevent DOS)
  if (password.length > 128) {
    errors.push('Password is too long (max 128 characters)');
  }

  // Uppercase letter
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }

  // Lowercase letter
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }

  // Number
  if (!/\d/.test(password)) {
    errors.push('Password must contain at least one number');
  }

  // Special character
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
    errors.push('Password must contain at least one special character (!@#$%^&*()_+-=[]{};\':"|,.<>?/)');
  }

  // Check for common patterns
  const commonPatterns = [
    /^(.)\1+$/, // All same character
    /^(012|123|234|345|456|567|678|789|890)+/, // Sequential numbers
    /^(abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz)+/i, // Sequential letters
    /password|pass123|admin|qwerty|123456/i, // Common weak passwords
  ];

  for (const pattern of commonPatterns) {
    if (pattern.test(password)) {
      errors.push('Password contains common patterns and is too predictable');
      break;
    }
  }

  // Calculate strength
  if (errors.length === 0) {
    if (password.length >= 16 && /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]{2,}/.test(password)) {
      strength = 'strong';
    } else if (password.length >= 12) {
      strength = 'medium';
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    strength,
  };
}

/**
 * Device name validation schema
 */
export const deviceNameSchema = z
  .string()
  .min(1, 'Device name required')
  .max(100, 'Device name too long')
  .regex(/^[a-zA-Z0-9\s\-_.]+$/, 'Device name contains invalid characters')
  .transform(name => name.trim());

/**
 * TOTP code validation schema (6 digits)
 */
export const totpCodeSchema = z
  .string()
  .regex(/^\d{6}$/, 'TOTP code must be 6 digits');

/**
 * Recovery code validation schema
 */
export const recoveryCodeSchema = z
  .string()
  .regex(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/, 'Invalid recovery code format')
  .transform(code => code.toUpperCase());

/**
 * UUID validation schema
 */
export const uuidSchema = z
  .string()
  .uuid('Invalid ID format');

/**
 * IP address validation (IPv4 or IPv6)
 */
export function isValidIP(ip: string): boolean {
  // IPv4 pattern
  const ipv4Pattern = /^(\d{1,3}\.){3}\d{1,3}$/;
  // IPv6 pattern (simplified)
  const ipv6Pattern = /^([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}$/;
  
  if (ipv4Pattern.test(ip)) {
    const parts = ip.split('.');
    return parts.every(part => {
      const num = parseInt(part, 10);
      return num >= 0 && num <= 255;
    });
  }
  
  return ipv6Pattern.test(ip);
}

/**
 * Sanitize user agent string
 * Remove potentially dangerous characters
 */
export function sanitizeUserAgent(ua: string): string {
  // Remove null bytes and control characters
  return ua.replace(/[\x00-\x1F\x7F]/g, '').slice(0, 500);
}

/**
 * Check if honeypot field is empty (as it should be)
 * Non-empty honeypot indicates bot activity
 */
export function isHoneypotClean(value: any): boolean {
  return !value || value === '' || value === null || value === undefined;
}

/**
 * Validate CSRF token format
 */
export function isValidCSRFToken(token: string): boolean {
  // CSRF tokens should be 32+ character alphanumeric strings
  return /^[a-zA-Z0-9_-]{32,}$/.test(token);
}

/**
 * Sanitize device fingerprint
 */
export function sanitizeFingerprint(fingerprint: string): string {
  // Only allow hex characters (SHA-256 output)
  return fingerprint.replace(/[^a-f0-9]/gi, '').slice(0, 64);
}

/**
 * Check if email is from a disposable email provider
 * Basic implementation - in production, use a comprehensive list
 */
export function isDisposableEmail(email: string): boolean {
  const disposableDomains = [
    'tempmail.com',
    'guerrillamail.com',
    '10minutemail.com',
    'throwaway.email',
    'mailinator.com',
    'trashmail.com',
  ];
  
  const domain = email.split('@')[1]?.toLowerCase();
  return disposableDomains.includes(domain);
}

/**
 * Rate limit key sanitization
 * Ensures safe Redis key names
 */
export function sanitizeRateLimitKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9:._-]/g, '_').slice(0, 200);
}

