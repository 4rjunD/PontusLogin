/**
 * Sessions Management Endpoint
 * 
 * Get all active sessions for current user
 * Logout from all devices
 */

import { NextRequest } from 'next/server';
import { getSessionService } from '@/auth/lib/services/session.service';
import { verifyCSRF } from '@/auth/lib/middleware/csrf';
import { errorResponse, successResponse, setCookies } from '@/auth/lib/utils/api-response';

export async function GET(request: NextRequest) {
  try {
    const sessionService = getSessionService();
    const cookieHeader = request.headers.get('cookie');
    const session = await sessionService.validateSession(cookieHeader);

    if (!session) {
      return errorResponse('unauthorized', 'Not authenticated', 401);
    }

    const sessions = await sessionService.getUserSessions(session.user.id);

    // Mark current session
    const sessionsWithCurrent = sessions.map(s => ({
      ...s,
      is_current: s.id === session.session_id,
    }));

    return successResponse({ sessions: sessionsWithCurrent });
  } catch (error: any) {
    console.error('Get sessions error:', error);
    return errorResponse('internal_error', 'An error occurred', 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    // Verify CSRF
    if (!verifyCSRF(request)) {
      return errorResponse('csrf_invalid', 'CSRF validation failed', 403);
    }

    const sessionService = getSessionService();
    const cookieHeader = request.headers.get('cookie');
    const session = await sessionService.validateSession(cookieHeader);

    if (!session) {
      return errorResponse('unauthorized', 'Not authenticated', 401);
    }

    // Logout from all devices
    await sessionService.invalidateAllUserSessions(session.user.id);

    const logoutCookie = sessionService.getLogoutCookie();
    const responseData = successResponse({ message: 'Logged out from all devices' });
    
    return setCookies(responseData, [logoutCookie]);
  } catch (error: any) {
    console.error('Logout all error:', error);
    return errorResponse('internal_error', 'An error occurred', 500);
  }
}

