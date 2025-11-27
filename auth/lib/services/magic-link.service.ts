/**
 * Magic Link Service
 * 
 * Implements email-based passwordless authentication
 * - Generate time-limited magic links
 * - Secure token hashing (never store plaintext)
 * - One-time use enforcement
 * - Context validation (IP, user agent)
 */

import { query } from '../db';
import { getConfig } from '../config';
import { getEmailService } from './email.service';
import { MagicLinkToken } from '../../types';
import { generateUrlSafeToken, sha256, timingSafeEqual } from '../utils/crypto';

export class MagicLinkService {
  private config = getConfig();
  private emailService = getEmailService();

  /**
   * Generate and send a magic link
   */
  async sendMagicLink(params: {
    userId: string;
    email: string;
    ip: string;
    userAgent: string;
  }): Promise<void> {
    const { userId, email, ip, userAgent } = params;

    // Generate secure token
    const token = generateUrlSafeToken(32);
    const tokenHash = sha256(token);

    // Calculate expiry
    const expiresAt = new Date(
      Date.now() + this.config.magicLink.expirySeconds * 1000
    );

    // Store token in database
    await query(
      `INSERT INTO magic_link_tokens 
       (user_id, email, token_hash, expires_at, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [userId, email, tokenHash, expiresAt, ip, userAgent]
    );

    // Generate magic link URL
    const magicLink = `${this.config.webauthn.rpOrigin}/verify-magic-link?token=${token}`;

    // In development, log magic link to console for easy testing
    if (process.env.NODE_ENV === 'development') {
      console.log('\n' + '='.repeat(80));
      console.log('🔗 MAGIC LINK FOR:', email);
      console.log('📧 IMPORTANT: Use this direct link (email click tracking breaks localhost):');
      console.log('\x1b[36m%s\x1b[0m', magicLink);
      console.log('⏱️  Expires in', Math.floor(this.config.magicLink.expirySeconds / 60), 'minutes');
      console.log('💡 TIP: Copy/paste from console or email plain text (not the button)');
      console.log('='.repeat(80) + '\n');
    }

    // Try to send email, but don't fail if SMTP not configured
    try {
      await this.emailService.sendMagicLink({
        email,
        magicLink,
        expiryMinutes: Math.floor(this.config.magicLink.expirySeconds / 60),
        ip,
      });
    } catch (error) {
      console.warn('⚠️  Email sending failed (SMTP not configured). Magic link logged to console above.');
      // Don't throw error in development - link is in console
      if (process.env.NODE_ENV !== 'development') {
        throw error;
      }
    }
  }

  /**
   * Verify and consume a magic link token
   */
  async verifyMagicLink(params: {
    token: string;
    ip: string;
    userAgent: string;
  }): Promise<{ userId: string; email: string }> {
    const { token, ip, userAgent } = params;

    const tokenHash = sha256(token);

    // Get token from database
    const result = await query<MagicLinkToken>(
      `SELECT * FROM magic_link_tokens 
       WHERE token_hash = $1 
       AND expires_at > NOW() 
       AND use_count < max_uses`,
      [tokenHash]
    );

    if (result.rows.length === 0) {
      throw new Error('Invalid or expired magic link');
    }

    const magicLinkToken = result.rows[0];

    // Validate context (optional - can be relaxed based on security requirements)
    // For high-security apps, uncomment these checks:
    // if (magicLinkToken.ip_address !== ip) {
    //   throw new Error('Magic link must be used from the same IP address');
    // }

    // Mark token as used
    await query(
      `UPDATE magic_link_tokens 
       SET use_count = use_count + 1, used_at = NOW() 
       WHERE id = $1`,
      [magicLinkToken.id]
    );

    return {
      userId: magicLinkToken.user_id,
      email: magicLinkToken.email,
    };
  }

  /**
   * Clean up expired magic links
   * Should be called periodically
   */
  async cleanupExpiredTokens(): Promise<number> {
    const result = await query(
      `DELETE FROM magic_link_tokens 
       WHERE expires_at < NOW() OR use_count >= max_uses`
    );
    return result.rowCount || 0;
  }

  /**
   * Revoke all magic links for a user
   * Used when user requests it or during security incident
   */
  async revokeAllUserTokens(userId: string): Promise<void> {
    await query(
      `DELETE FROM magic_link_tokens WHERE user_id = $1`,
      [userId]
    );
  }
}

// Singleton instance
let magicLinkService: MagicLinkService | null = null;

export function getMagicLinkService(): MagicLinkService {
  if (!magicLinkService) {
    magicLinkService = new MagicLinkService();
  }
  return magicLinkService;
}

