/**
 * Request Context Extraction
 * 
 * Extracts security-relevant information from HTTP requests
 * - IP address (with proxy support)
 * - User agent
 * - Device fingerprint
 * - Honeypot field
 */

import { RequestContext } from '../../types';
import { sanitizeUserAgent, sanitizeFingerprint, isHoneypotClean } from '../utils/validation';
import { getCSRFTokenFromHeader } from './csrf';

/**
 * Extract request context for security checks
 */
export function extractRequestContext(request: Request): RequestContext {
  const headers = request.headers;

  // Get IP address (support common proxy headers)
  const ip = 
    headers.get('cf-connecting-ip') || // Cloudflare
    headers.get('x-real-ip') ||
    headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    'unknown';

  // Get user agent
  const userAgent = sanitizeUserAgent(headers.get('user-agent') || 'unknown');

  // Get device fingerprint from header (sent by frontend)
  const deviceFingerprintRaw = headers.get('x-device-fingerprint');
  const deviceFingerprint = deviceFingerprintRaw 
    ? sanitizeFingerprint(deviceFingerprintRaw)
    : null;

  // Get CSRF token
  const csrfToken = getCSRFTokenFromHeader(headers);

  // Get captcha token (from request body, will be extracted later)
  const captchaToken = null; // Will be extracted from body in route handlers

  // Honeypot will be checked in request body
  const honeypot = null; // Will be extracted from body in route handlers

  return {
    ip,
    user_agent: userAgent,
    device_fingerprint: deviceFingerprint,
    csrf_token: csrfToken,
    captcha_token: captchaToken,
    honeypot,
  };
}

/**
 * Check honeypot field from request body
 * Returns true if honeypot is clean (not filled by bot)
 */
export function checkHoneypot(body: any): boolean {
  // Honeypot field should be named something innocent like "website" or "phone"
  const honeypotField = body?.website || body?.phone || body?.url;
  return isHoneypotClean(honeypotField);
}

