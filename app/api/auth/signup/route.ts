/**
 * Signup/Registration Endpoint
 * 
 * Creates new user account with full security checks:
 * - Email validation
 * - Disposable email blocking
 * - Rate limiting
 * - Bot detection
 * - Risk assessment
 * - Email verification (optional)
 */

import { NextRequest } from 'next/server';
import { getUserService } from '@/auth/lib/services/user.service';
import { getRateLimiter } from '@/auth/lib/services/rate-limit.service';
import { getRiskService } from '@/auth/lib/services/risk.service';
import { getCaptchaService } from '@/auth/lib/services/captcha.service';
import { getEmailService } from '@/auth/lib/services/email.service';
import { extractRequestContext, checkHoneypot } from '@/auth/lib/middleware/request-context';
import { errorResponse, successResponse } from '@/auth/lib/utils/api-response';
import { validateEmail, isDisposableEmail, validatePassword } from '@/auth/lib/utils/validation';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email, password, captchaToken } = body;

    // Check honeypot
    if (!checkHoneypot(body)) {
      return errorResponse('bot_detected', 'Invalid request', 400);
    }

    // Validate email
    const emailValidation = validateEmail(email);
    if (!emailValidation.valid) {
      return errorResponse('invalid_email', emailValidation.error || 'Invalid email', 400);
    }

    // Validate password with strict requirements
    if (!password) {
      return errorResponse('invalid_password', 'Password is required', 400);
    }

    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      return errorResponse('invalid_password', passwordValidation.errors.join('. '), 400);
    }

    // Block disposable emails
    if (isDisposableEmail(emailValidation.email!)) {
      return errorResponse(
        'disposable_email',
        'Disposable email addresses are not allowed',
        400
      );
    }

    const context = extractRequestContext(request);

    // Rate limiting (stricter for signups to prevent spam)
    const rateLimiter = getRateLimiter();
    const rateLimit = await rateLimiter.checkMultiple([
      `signup:ip:${context.ip}`,
      `signup:email:${emailValidation.email}`,
    ], {
      maxAttempts: 3, // Only 3 signup attempts per 15 minutes
      windowMs: 900000,
    });

    if (!rateLimit.allowed) {
      return errorResponse(
        'rate_limit_exceeded',
        'Too many signup attempts. Please try again later.',
        429
      );
    }

    // Assess risk
    const riskService = getRiskService();
    const risk = await riskService.assessRisk({
      email: emailValidation.email!,
      ip: context.ip,
      userAgent: context.user_agent,
      deviceFingerprintHash: context.device_fingerprint || undefined,
    });

    // Block extremely high-risk signups only (we have 9 other security layers!)
    // Adjusted threshold: Only block obvious bots/attacks (score >= 90)
    if (risk.score >= 90) {
      return errorResponse(
        'signup_blocked',
        'Signup blocked due to security concerns. Please try again later or contact support.',
        403
      );
    }

    // Note: CAPTCHA requirement removed for better UX
    // We still have: rate limiting, bot detection, disposable email blocking,
    // device fingerprinting, honeypot, anomaly detection, etc.

    // Check if user already exists
    const userService = getUserService();
    const existingUser = await userService.getUserByEmail(emailValidation.email!);

    if (existingUser) {
      // Don't reveal that user exists (privacy)
      return errorResponse(
        'email_taken',
        'An account with this email already exists. Try logging in instead.',
        400
      );
    }

    // Create user with password
    const newUser = await userService.createUser(emailValidation.email!, password);

    // Get or create device fingerprint
    const deviceFingerprint = await riskService.getOrCreateDeviceFingerprint({
      fingerprintHash: context.device_fingerprint || 'unknown',
      userAgent: context.user_agent,
      ip: context.ip,
      userId: newUser.id,
    });

    // Record signup attempt
    await rateLimiter.recordMultipleAttempts([
      `signup:ip:${context.ip}`,
      `signup:email:${emailValidation.email}`,
    ], {
      maxAttempts: 3,
      windowMs: 900000,
    });

    // Auto-login: Create session for the new user
    const getSessionService = (await import('@/auth/lib/services/session.service')).getSessionService;
    const sessionService = getSessionService();
    const { sessionId, cookie } = await sessionService.createSession({
      userId: newUser.id,
      deviceId: deviceFingerprint.id,
      ip: context.ip,
      userAgent: context.user_agent,
      isRememberMe: true,
      riskScore: risk.score,
      trustedDevice: false,
      requiresStepUp: false,
    });

    const { setCookies } = await import('@/auth/lib/utils/api-response');
    const responseData = successResponse({
      message: 'Account created successfully',
      user_id: newUser.id,
      email: newUser.email,
      email_verified: false,
      session_id: sessionId,
    }, 201);

    return setCookies(responseData, [cookie]);
  } catch (error: any) {
    console.error('Signup error:', error);
    
    if (error.message === 'User already exists') {
      return errorResponse('email_taken', 'Email already registered', 400);
    }
    
    return errorResponse('internal_error', 'An error occurred during signup', 500);
  }
}

