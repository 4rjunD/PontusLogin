/**
 * WebAuthn Registration Verification
 * 
 * Verify and store a new passkey registration
 */

import { NextRequest } from 'next/server';
import { getWebAuthnService } from '@/auth/lib/services/webauthn.service';
import { getSessionService } from '@/auth/lib/services/session.service';
import { getAlertService } from '@/auth/lib/services/alert.service';
import { extractRequestContext } from '@/auth/lib/middleware/request-context';
import { errorResponse, successResponse } from '@/auth/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    // WebAuthn is already protected by session authentication
    // CSRF not needed here as WebAuthn has built-in origin validation
    
    // Verify user is authenticated
    const sessionService = getSessionService();
    const cookieHeader = request.headers.get('cookie');
    const session = await sessionService.validateSession(cookieHeader);

    if (!session) {
      return errorResponse('unauthorized', 'Authentication required', 401);
    }

    const body = await request.json();
    const { response, deviceName } = body;

    if (!response || !deviceName) {
      return errorResponse('invalid_request', 'Missing required fields', 400);
    }

    // Verify registration
    const webAuthnService = getWebAuthnService();
    const credential = await webAuthnService.verifyRegistration({
      userId: session.user.id,
      response,
      deviceName,
    });

    // Send alert
    const context = extractRequestContext(request);
    const alertService = getAlertService();
    await alertService.sendAlert({
      userId: session.user.id,
      alertType: 'webauthn_added',
      ip: context.ip,
      deviceInfo: deviceName,
      metadata: { deviceName },
    });

    return successResponse({
      credential_id: credential.id,
      device_name: credential.device_name,
    });
  } catch (error: any) {
    console.error('WebAuthn registration verify error:', error);
    return errorResponse('verification_failed', error.message || 'Verification failed', 400);
  }
}

