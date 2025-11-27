/**
 * CSRF Token Endpoint
 * 
 * Generate and return CSRF token
 */

import { NextRequest } from 'next/server';
import { generateCSRFToken, createCSRFCookie } from '@/auth/lib/middleware/csrf';
import { successResponse, setCookies } from '@/auth/lib/utils/api-response';

export async function GET(request: NextRequest) {
  const token = generateCSRFToken();
  const cookie = createCSRFCookie(token);
  
  const responseData = successResponse({ token });
  return setCookies(responseData, [cookie]);
}

