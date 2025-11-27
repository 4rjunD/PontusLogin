/**
 * Password Login Endpoint
 * 
 * Handles email + password authentication
 */

import { NextRequest } from 'next/server';
import { getUserService } from '@/auth/lib/services/user.service';
import { getSessionService } from '@/auth/lib/services/session.service';
import { getRiskService } from '@/auth/lib/services/risk.service';
import { getRateLimiter } from '@/auth/lib/services/rate-limit.service';
import { getAlertService } from '@/auth/lib/services/alert.service';
import { extractRequestContext } from '@/auth/lib/middleware/request-context';
import { errorResponse, successResponse, setCookies } from '@/auth/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, rememberMe } = body;

    if (!email || !password) {
      return errorResponse('invalid_request', 'Email and password are required', 400);
    }

    const context = extractRequestContext(request);

    // Rate limiting
    const rateLimiter = getRateLimiter();
    const rateLimit = await rateLimiter.checkMultiple([
      `login:ip:${context.ip}`,
      `login:email:${email}`,
    ]);

    if (!rateLimit.allowed) {
      return errorResponse(
        'rate_limit_exceeded',
        'Too many login attempts. Please try again later.',
        429
      );
    }

    // Verify password
    const userService = getUserService();
    const user = await userService.verifyPassword(email, password);

    if (!user) {
      // Record failed attempt
      await rateLimiter.recordMultipleAttempts([
        `login:ip:${context.ip}`,
        `login:email:${email}`,
      ]);

      await userService.incrementFailedAttempts(email);

      return errorResponse('invalid_credentials', 'Invalid email or password', 401);
    }

    // Check if account is locked
    const isLocked = await userService.isAccountLocked(user.id);
    if (isLocked) {
      return errorResponse('account_locked', 'Account is temporarily locked', 403);
    }

    // Assess risk
    const riskService = getRiskService();
    const risk = await riskService.assessRisk({
      email,
      ip: context.ip,
      userAgent: context.user_agent,
      deviceFingerprintHash: context.device_fingerprint || undefined,
      userId: user.id,
    });

    // Get or create device fingerprint
    const deviceFingerprint = await riskService.getOrCreateDeviceFingerprint({
      fingerprintHash: context.device_fingerprint || 'unknown',
      userAgent: context.user_agent,
      ip: context.ip,
      userId: user.id,
    });

    // Password verified! Now send magic link for 2nd factor authentication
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
        message: 'Password verified. Check your email for a verification link to complete login.',
        email: user.email,
      });
    } catch (error: any) {
      console.error('Failed to send verification email:', error);
      return errorResponse('email_failed', 'Password verified but failed to send verification email. Please try again.', 500);
    }
  } catch (error: any) {
    console.error('Login error:', error);
    return errorResponse('internal_error', 'An error occurred during login', 500);
  }
}

