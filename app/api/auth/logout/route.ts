/**
 * Logout Endpoint
 * 
 * Invalidate current session
 */

import { NextRequest } from 'next/server';
import { getSessionService } from '@/auth/lib/services/session.service';
import { verifyCSRF } from '@/auth/lib/middleware/csrf';
import { errorResponse, successResponse, setCookies } from '@/auth/lib/utils/api-response';

export async function POST(request: NextRequest) {
  try {
    // Verify CSRF
    if (!verifyCSRF(request)) {
      return errorResponse('csrf_invalid', 'CSRF validation failed', 403);
    }

    const sessionService = getSessionService();
    const cookieHeader = request.headers.get('cookie');
    const session = await sessionService.validateSession(cookieHeader);

    if (session) {
      await sessionService.invalidateSession(session.session_id);
    }

    const logoutCookie = sessionService.getLogoutCookie();
    const responseData = successResponse({ message: 'Logged out successfully' });
    
    return setCookies(responseData, [logoutCookie]);
  } catch (error: any) {
    console.error('Logout error:', error);
    return errorResponse('internal_error', 'An error occurred', 500);
  }
}

