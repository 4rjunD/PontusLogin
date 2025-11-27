/**
 * Session Info Endpoint
 * 
 * Get current session information
 */

import { NextRequest } from 'next/server';
import { getSessionService } from '@/auth/lib/services/session.service';
import { errorResponse, successResponse } from '@/auth/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const sessionService = getSessionService();
    const cookieHeader = request.headers.get('cookie');
    const session = await sessionService.validateSession(cookieHeader);

    if (!session) {
      return errorResponse('unauthorized', 'Not authenticated', 401);
    }

    return successResponse({
      session_id: session.session_id,
      user: session.user,
      device: session.device,
      expires_at: session.expires_at,
      requires_step_up: session.requires_step_up,
    });
  } catch (error: any) {
    console.error('Session info error:', error);
    return errorResponse('internal_error', 'An error occurred', 500);
  }
}

