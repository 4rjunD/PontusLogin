/**
 * Request Signature Service
 * 
 * Cryptographically signs requests to prevent:
 * - Replay attacks
 * - Request tampering
 * - Man-in-the-middle modifications
 * 
 * Similar to AWS Signature V4 but simplified
 */

import crypto from 'crypto';
import { timingSafeEqual, sha256 } from '../utils/crypto';
import { getRedis } from '../redis';

export interface SignatureVerification {
  valid: boolean;
  errorCode?: string;
}

export class RequestSignatureService {
  private redis = getRedis();

  /**
   * Generate a signing key for the client
   * Client uses this to sign requests
   */
  async generateSigningKey(sessionId: string): Promise<string> {
    const signingKey = crypto.randomBytes(32).toString('hex');
    
    // Store in Redis with 1 hour expiry
    await this.redis.setex(`signing_key:${sessionId}`, 3600, signingKey);
    
    return signingKey;
  }

  /**
   * Verify request signature
   * 
   * Client should send:
   * - X-Request-Signature: HMAC-SHA256 of (timestamp + method + path + body)
   * - X-Request-Timestamp: Unix timestamp in milliseconds
   */
  async verifySignature(params: {
    sessionId?: string;
    signature: string;
    timestamp: string;
    method: string;
    path: string;
    body: string;
  }): Promise<SignatureVerification> {
    try {
      // Check timestamp (prevent replay attacks)
      const requestTime = parseInt(params.timestamp);
      const now = Date.now();
      const timeDiff = Math.abs(now - requestTime);

      if (timeDiff > 300000) {
        // Request is older than 5 minutes
        return { valid: false, errorCode: 'timestamp_expired' };
      }

      if (requestTime > now + 60000) {
        // Request is from future (clock skew tolerance: 1 minute)
        return { valid: false, errorCode: 'invalid_timestamp' };
      }

      // Check if signature was already used (prevent replay)
      const signatureKey = `used_signature:${sha256(params.signature)}`;
      const alreadyUsed = await this.redis.get(signatureKey);
      
      if (alreadyUsed) {
        return { valid: false, errorCode: 'signature_replayed' };
      }

      // Get signing key (if user is authenticated)
      let signingKey: string;
      
      if (params.sessionId) {
        const key = await this.redis.get(`signing_key:${params.sessionId}`);
        if (!key) {
          return { valid: false, errorCode: 'signing_key_not_found' };
        }
        signingKey = key;
      } else {
        // For unauthenticated requests, use a shared secret
        // In production, you might want to issue temporary keys
        signingKey = process.env.COOKIE_SECRET || 'fallback-key';
      }

      // Compute expected signature
      const stringToSign = [
        params.timestamp,
        params.method,
        params.path,
        params.body,
      ].join('\n');

      const expectedSignature = crypto
        .createHmac('sha256', signingKey)
        .update(stringToSign)
        .digest('hex');

      // Compare signatures (timing-safe)
      if (!timingSafeEqual(expectedSignature, params.signature)) {
        return { valid: false, errorCode: 'invalid_signature' };
      }

      // Mark signature as used (prevent replay)
      await this.redis.setex(signatureKey, 600, '1'); // 10 minute window

      return { valid: true };
    } catch (error) {
      console.error('Signature verification error:', error);
      return { valid: false, errorCode: 'verification_error' };
    }
  }

  /**
   * Clean up old signing keys
   */
  async cleanupOldKeys(): Promise<void> {
    // Keys auto-expire in Redis, so no cleanup needed
    // This is just a placeholder for future enhancements
  }
}

// Singleton
let signatureService: RequestSignatureService | null = null;

export function getRequestSignatureService(): RequestSignatureService {
  if (!signatureService) {
    signatureService = new RequestSignatureService();
  }
  return signatureService;
}

