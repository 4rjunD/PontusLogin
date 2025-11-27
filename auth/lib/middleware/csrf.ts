/**
 * CSRF Protection Middleware
 * 
 * Implements double-submit cookie pattern for CSRF protection
 * - Generates CSRF tokens
 * - Validates tokens on state-changing requests
 * - Secure, HttpOnly cookie + header validation
 */

import { serialize, parse } from 'cookie';
import crypto from 'crypto';
import { timingSafeEqual } from '../utils/crypto';

const CSRF_COOKIE_NAME = 'pontus_csrf';
const CSRF_HEADER_NAME = 'x-csrf-token';
const CSRF_TOKEN_LENGTH = 32;

/**
 * Generate a CSRF token
 */
export function generateCSRFToken(): string {
  return crypto.randomBytes(CSRF_TOKEN_LENGTH).toString('hex');
}

/**
 * Create CSRF cookie
 */
export function createCSRFCookie(token: string): string {
  return serialize(CSRF_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 86400, // 24 hours
  });
}

/**
 * Extract CSRF token from cookies
 */
export function getCSRFTokenFromCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  
  const cookies = parse(cookieHeader);
  return cookies[CSRF_COOKIE_NAME] || null;
}

/**
 * Extract CSRF token from request headers
 */
export function getCSRFTokenFromHeader(headers: Headers): string | null {
  return headers.get(CSRF_HEADER_NAME);
}

/**
 * Validate CSRF token
 * Compares cookie token with header token using timing-safe comparison
 */
export function validateCSRFToken(cookieToken: string | null, headerToken: string | null): boolean {
  if (!cookieToken || !headerToken) {
    return false;
  }

  if (cookieToken.length !== headerToken.length) {
    return false;
  }

  return timingSafeEqual(cookieToken, headerToken);
}

/**
 * Verify CSRF for a request
 * Returns true if valid, false if invalid
 */
export function verifyCSRF(request: Request): boolean {
  const method = request.method.toUpperCase();
  
  // Only validate POST, PUT, DELETE, PATCH
  if (!['POST', 'PUT', 'DELETE', 'PATCH'].includes(method)) {
    return true;
  }

  const cookieHeader = request.headers.get('cookie');
  const cookieToken = getCSRFTokenFromCookie(cookieHeader);
  const headerToken = getCSRFTokenFromHeader(request.headers);

  return validateCSRFToken(cookieToken, headerToken);
}

