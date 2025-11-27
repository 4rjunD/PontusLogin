/**
 * WebAuthn Authentication Options
 * 
 * Generate options for passkey authentication
 */

import { NextRequest } from 'next/server';
import { getWebAuthnService } from '@/auth/lib/services/webauthn.service';
import { errorResponse, successResponse } from '@/auth/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { email } = body;

    // Generate authentication options
    const webAuthnService = getWebAuthnService();
    const options = await webAuthnService.generateAuthenticationOptions({
      email,
    });

    return successResponse(options);
  } catch (error: any) {
    console.error('WebAuthn auth options error:', error);
    return errorResponse('internal_error', error.message || 'An error occurred', 500);
  }
}

