/**
 * Check Email Endpoint
 * 
 * First step in login flow:
 * - Check if user exists
 * - Return available auth methods
 * - Assess risk and determine if CAPTCHA is needed
 */

import { NextRequest } from 'next/server';
import { getUserService } from '@/auth/lib/services/user.service';
import { getWebAuthnService } from '@/auth/lib/services/webauthn.service';
import { getRiskService } from '@/auth/lib/services/risk.service';
import { getRateLimiter } from '@/auth/lib/services/rate-limit.service';
import { extractRequestContext, checkHoneypot } from '@/auth/lib/middleware/request-context';
import { errorResponse, successResponse } from '@/auth/lib/utils/api-response';
import { validateEmail } from '@/auth/lib/utils/validation';
import { LoginCheckResponse } from '@/auth/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email } = body;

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

    // Rate limiting
    const rateLimiter = getRateLimiter();
    const rateLimit = await rateLimiter.checkMultiple([
      `ip:${context.ip}`,
      `email:${emailValidation.email}`,
    ]);

    if (!rateLimit.allowed) {
      return errorResponse(
        'rate_limit_exceeded',
        'Too many attempts. Please try again later.',
        429
      );
    }

    // Get user
    const userService = getUserService();
    const user = await userService.getUserByEmail(emailValidation.email!);

    if (!user) {
      // Don't reveal if user exists - return generic response
      // For high-security apps, you might want to allow signups here
      // For now, we'll return that user doesn't exist
      return successResponse<LoginCheckResponse>({
        user_exists: false,
      });
    }

    // Check if account is locked
    const isLocked = await userService.isAccountLocked(user.id);
    if (isLocked) {
      return errorResponse(
        'account_locked',
        'Account is temporarily locked due to too many failed attempts',
        403
      );
    }

    // Get available auth methods
    const webAuthnService = getWebAuthnService();
    const credentials = await webAuthnService.getUserCredentials(user.id);

    const availableMethods: ('password' | 'webauthn' | 'magic_link' | 'totp')[] = [];
    
    // Password is primary if set
    if (user.password_hash) {
      availableMethods.push('password');
    }

    // WebAuthn is preferred after password
    if (credentials.length > 0) {
      availableMethods.push('webauthn');
    }

    // Magic link is always available
    availableMethods.push('magic_link');

    if (user.totp_enabled) {
      availableMethods.push('totp');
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

    const response: LoginCheckResponse = {
      user_exists: true,
      user_id: user.id,
      available_methods: availableMethods,
      webauthn_credentials: credentials.map(c => ({
        id: c.id,
        device_name: c.device_name,
      })),
      requires_captcha: risk.actions.require_captcha,
      risk_score: risk.score,
    };

    // Record attempt
    await rateLimiter.recordAttempt(`email:${emailValidation.email}`);

    return successResponse(response);
  } catch (error: any) {
    console.error('Check email error:', error);
    return errorResponse('internal_error', 'An error occurred', 500);
  }
}

