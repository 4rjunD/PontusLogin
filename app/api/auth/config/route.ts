/**
 * Public Config Endpoint
 * 
 * Returns public configuration for frontend
 */

import { NextRequest } from 'next/server';
import { getCaptchaService } from '@/auth/lib/services/captcha.service';
import { getConfig } from '@/auth/lib/config';
import { successResponse } from '@/auth/lib/utils/api-response';

export async function GET(request: NextRequest) {
  const captchaService = getCaptchaService();
  const config = getConfig();

  return successResponse({
    turnstile_site_key: captchaService.getSiteKey(),
    webauthn: {
      rp_id: config.webauthn.rpId,
      rp_name: config.webauthn.rpName,
    },
  });
}

