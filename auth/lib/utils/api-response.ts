/**
 * API Response Utilities
 * 
 * Standardized response format for API endpoints
 */

import { AuthResponse } from '../../types';

/**
 * Success response
 */
export function successResponse<T>(data: T, status: number = 200): Response {
  return Response.json(
    {
      success: true,
      data,
    } as AuthResponse<T>,
    { status }
  );
}

/**
 * Error response
 */
export function errorResponse(
  code: string,
  message: string,
  status: number = 400,
  details?: any
): Response {
  return Response.json(
    {
      success: false,
      error: {
        code,
        message,
        details,
      },
    } as AuthResponse,
    { status }
  );
}

/**
 * Add headers to response
 */
export function addHeaders(response: Response, headers: Record<string, string>): Response {
  const newResponse = new Response(response.body, response);
  
  for (const [key, value] of Object.entries(headers)) {
    newResponse.headers.set(key, value);
  }
  
  return newResponse;
}

/**
 * Set cookies on response
 */
export function setCookies(response: Response, cookies: string[]): Response {
  const newResponse = new Response(response.body, response);
  
  for (const cookie of cookies) {
    newResponse.headers.append('Set-Cookie', cookie);
  }
  
  return newResponse;
}

