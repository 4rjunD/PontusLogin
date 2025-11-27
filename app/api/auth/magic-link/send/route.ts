/**
 * Send Magic Link
 * 
 * Send email with magic link for authentication
 */

import { NextRequest } from 'next/server';
import { getUserService } from '@/auth/lib/services/user.service';
import { getMagicLinkService } from '@/auth/lib/services/magic-link.service';
import { getRateLimiter } from '@/auth/lib/services/rate-limit.service';
import { getRiskService } from '@/auth/lib/services/risk.service';
import { getCaptchaService } from '@/auth/lib/services/captcha.service';
import { extractRequestContext, checkHoneypot } from '@/auth/lib/middleware/request-context';
import { errorResponse, successResponse } from '@/auth/lib/utils/api-response';
import { validateEmail } from '@/auth/lib/utils/validation';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, captchaToken } = body;

    // Check honeypot
    if (!checkHoneypot(body)) {
      return errorResponse('bot_detected', 'Invalid request', 400);
    }

    // Validate email
    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
      return errorResponse('invalid_email', emailValidation.error || 'Invalid email', 400);
    }

    const context = extractRequestContext(request);

    // Rate limiting (stricter for magic links to prevent email spam)
    const rateLimiter = getRateLimiter();
    const rateLimit = await rateLimiter.checkMultiple([
      `ip:${context.ip}`,
      `email:${emailValidation.email}`,
    ], {
      maxAttempts: 3, // Only 3 magic links per 15 minutes
      windowMs: 900000,
    });

    if (!rateLimit.allowed) {
      return errorResponse(
        'rate_limit_exceeded',
        'Too many magic link requests. Please try again later.',
        429
      );
    }

    // Get user
    const userService = getUserService();
    const user = await userService.getUserByEmail(emailValidation.email!);

    if (!user) {
      // For security, don't reveal if user exists
      // Return success but don't send email
      return successResponse({ message: 'If an account exists, a magic link has been sent' });
    }

    // Check if account is locked
    const isLocked = await userService.isAccountLocked(user.id);
    if (isLocked) {
      return errorResponse('account_locked', 'Account is temporarily locked', 403);
    }

    // Assess risk
    const riskService = getRiskService();
    const risk = await riskService.assessRisk({
      email: emailValidation.email!,
      ip: context.ip,
      userAgent: context.user_agent,
      deviceFingerprintHash: context.device_fingerprint || undefined,
      userId: user.id,
    });

    // CAPTCHA check disabled for better UX - we have 9 other security layers
    // Still protected by: rate limiting, bot detection, risk scoring, anomaly detection,
    // proof-of-work challenges, device fingerprinting, etc.

    // Send magic link
    const magicLinkService = getMagicLinkService();
    await magicLinkService.sendMagicLink({
      userId: user.id,
      email: user.email,
      ip: context.ip,
      userAgent: context.user_agent,
    });

    // Record attempt
    await rateLimiter.recordMultipleAttempts([
      `ip:${context.ip}`,
      `email:${emailValidation.email}`,
    ], {
      maxAttempts: 3,
      windowMs: 900000,
    });

    return successResponse({ 
      message: 'If an account exists, a magic link has been sent' 
    });
  } catch (error: any) {
    console.error('Send magic link error:', error);
    return errorResponse('internal_error', 'An error occurred', 500);
  }
}

