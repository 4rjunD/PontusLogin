/**
 * Verify Magic Link
 * 
 * Verify magic link token and create session
 */

import { NextRequest } from 'next/server';
import { getMagicLinkService } from '@/auth/lib/services/magic-link.service';
import { getSessionService } from '@/auth/lib/services/session.service';
import { getUserService } from '@/auth/lib/services/user.service';
import { getRiskService } from '@/auth/lib/services/risk.service';
import { getAlertService } from '@/auth/lib/services/alert.service';
import { extractRequestContext } from '@/auth/lib/middleware/request-context';
import { errorResponse, successResponse, setCookies } from '@/auth/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { token, rememberMe } = body;

    if (!token) {
      return errorResponse('invalid_request', 'Token is required', 400);
    }

    const context = extractRequestContext(request);

    // Verify magic link
    const magicLinkService = getMagicLinkService();
    const { userId, email } = await magicLinkService.verifyMagicLink({
      token,
      ip: context.ip,
      userAgent: context.user_agent,
    });

    // Get user
    const userService = getUserService();
    const user = await userService.getUserById(userId);
    if (!user) {
      return errorResponse('user_not_found', 'User not found', 404);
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
      userId,
    });

    // Get or create device fingerprint
    const deviceFingerprint = await riskService.getOrCreateDeviceFingerprint({
      fingerprintHash: context.device_fingerprint || 'unknown',
      userAgent: context.user_agent,
      ip: context.ip,
      userId,
    });

    // Record successful login
    await riskService.recordSuccessfulLogin(deviceFingerprint.fingerprint_hash);
    await userService.updateLastLogin(userId);
    await userService.resetFailedAttempts(userId);

    // Record login attempt
    await userService.recordLoginAttempt({
      userId,
      email,
      attemptType: 'magic_link',
      success: true,
      ip: context.ip,
      userAgent: context.user_agent,
      deviceFingerprintId: deviceFingerprint.id,
      riskScore: risk.score,
      captchaSolved: false,
    });

    // Create session
    const sessionService = getSessionService();
    const { sessionId, cookie } = await sessionService.createSession({
      userId,
      deviceId: deviceFingerprint.id,
      ip: context.ip,
      userAgent: context.user_agent,
      isRememberMe: rememberMe || false,
      riskScore: risk.score,
      trustedDevice: deviceFingerprint.is_trusted,
      requiresStepUp: risk.actions.require_step_up_auth,
    });

    // Send new device alert if needed
    if (risk.factors.new_device || risk.factors.new_location) {
      const alertService = getAlertService();
      try {
        await alertService.sendAlert({
          userId,
          alertType: 'new_device',
          ip: context.ip,
          deviceInfo: context.user_agent,
        });
      } catch (error) {
        // Don't fail login if alert email can't be sent (e.g., SMTP not configured in dev)
        console.warn('⚠️  Failed to send new device alert email (non-critical):', error);
      }
    }

    const responseData = successResponse({
      session_id: sessionId,
      user: {
        id: user.id,
        email: user.email,
        email_verified: user.email_verified,
      },
    });

    return setCookies(responseData, [cookie]);
  } catch (error: any) {
    console.error('Verify magic link error:', error);
    return errorResponse('verification_failed', error.message || 'Invalid or expired magic link', 400);
  }
}

