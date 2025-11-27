/**
 * WebAuthn Registration Options
 * 
 * Generate options for registering a new passkey
 * User must be authenticated to register
 */

import { NextRequest } from 'next/server';
import { getWebAuthnService } from '@/auth/lib/services/webauthn.service';
import { getSessionService } from '@/auth/lib/services/session.service';
import { errorResponse, successResponse } from '@/auth/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    // WebAuthn is already protected by session authentication
    // CSRF not needed here as it's not a traditional form submission
    
    // Verify user is authenticated
    const sessionService = getSessionService();
    const cookieHeader = request.headers.get('cookie');
    const session = await sessionService.validateSession(cookieHeader);

    if (!session) {
      return errorResponse('unauthorized', 'Authentication required', 401);
    }

    // Parse request body (optional)
    let body: any = {};
    try {
      const text = await request.text();
      if (text) {
        body = JSON.parse(text);
      }
    } catch (e) {
      // If body parsing fails, use empty object
      body = {};
    }

    const { authenticatorType } = body;

    // Generate registration options
    const webAuthnService = getWebAuthnService();
    const options = await webAuthnService.generateRegistrationOptions({
      userId: session.user.id,
      email: session.user.email,
      authenticatorType,
    });

    return successResponse(options);
  } catch (error: any) {
    console.error('WebAuthn registration options error:', error);
    return errorResponse('internal_error', error.message || 'An error occurred', 500);
  }
}

