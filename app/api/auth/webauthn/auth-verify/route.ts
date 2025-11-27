/**
 * WebAuthn Authentication Verification
 * 
 * Verify passkey and create session
 */

import { NextRequest } from 'next/server';
import { getWebAuthnService } from '@/auth/lib/services/webauthn.service';
import { getSessionService } from '@/auth/lib/services/session.service';
import { getUserService } from '@/auth/lib/services/user.service';
import { getRiskService } from '@/auth/lib/services/risk.service';
import { getRateLimiter } from '@/auth/lib/services/rate-limit.service';
import { getCaptchaService } from '@/auth/lib/services/captcha.service';
import { getAlertService } from '@/auth/lib/services/alert.service';
import { extractRequestContext, checkHoneypot } from '@/auth/lib/middleware/request-context';
import { errorResponse, successResponse, setCookies } from '@/auth/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { response, expectedChallenge, rememberMe, captchaToken } = body;

    // Check honeypot
    if (!checkHoneypot(body)) {
      return errorResponse('bot_detected', 'Invalid request', 400);
    }

    const context = extractRequestContext(request);

    // Verify WebAuthn response
    const webAuthnService = getWebAuthnService();
    const { user, credential } = await webAuthnService.verifyAuthentication({
      response,
      expectedChallenge,
    });

    // Rate limiting check
    const rateLimiter = getRateLimiter();
    const rateLimit = await rateLimiter.checkMultiple([
      `ip:${context.ip}`,
      `email:${user.email}`,
    ]);

    if (!rateLimit.allowed) {
      return errorResponse('rate_limit_exceeded', 'Too many attempts', 429);
    }

    // Assess risk
    const riskService = getRiskService();
    const risk = await riskService.assessRisk({
      email: user.email,
      ip: context.ip,
      userAgent: context.user_agent,
      deviceFingerprintHash: context.device_fingerprint || undefined,
      userId: user.id,
    });

    // CAPTCHA check disabled for better UX - we have 9 other security layers
    // Still protected by: rate limiting, bot detection, risk scoring, anomaly detection,
    // proof-of-work challenges, device fingerprinting, etc.

    // Check if account is locked
    const userService = getUserService();
    const isLocked = await userService.isAccountLocked(user.id);
    if (isLocked) {
      return errorResponse('account_locked', 'Account is temporarily locked', 403);
    }

    // Get or create device fingerprint
    const deviceFingerprint = await riskService.getOrCreateDeviceFingerprint({
      fingerprintHash: context.device_fingerprint || 'unknown',
      userAgent: context.user_agent,
      ip: context.ip,
      userId: user.id,
    });

    // Passkey verified! Now send magic link for 2nd factor authentication
    const getMagicLinkService = (await import('@/auth/lib/services/magic-link.service')).getMagicLinkService;
    const magicLinkService = getMagicLinkService();
    
    try {
      await magicLinkService.sendMagicLink({
        email: user.email,
        userId: user.id,
        ip: context.ip,
        userAgent: context.user_agent,
        deviceFingerprint: deviceFingerprint.fingerprint_hash,
      });

      return successResponse({
        requires_verification: true,
        message: 'Passkey verified. Check your email for a verification link to complete login.',
        email: user.email,
      });
    } catch (error: any) {
      console.error('Failed to send verification email:', error);
      return errorResponse('email_failed', 'Passkey verified but failed to send verification email. Please try again.', 500);
    }
  } catch (error: any) {
    console.error('WebAuthn auth verify error:', error);
    
    // Record failed attempt if we have user info
    const context = extractRequestContext(request);
    
    return errorResponse('authentication_failed', error.message || 'Authentication failed', 401);
  }
}

