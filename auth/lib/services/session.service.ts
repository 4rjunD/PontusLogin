/**
 * Session Management Service
 * 
 * Manages user sessions with secure, HttpOnly cookies
 * - Creates and validates sessions
 * - Handles session expiry and refresh
 * - Supports "remember me" functionality
 * - Session invalidation on security events
 */

import { serialize, parse } from 'cookie';
import crypto from 'crypto';
import { query } from '../db';
import { getConfig } from '../config';
import { Session, SessionInfo, User, DeviceFingerprint } from '../../types';
import { timingSafeEqual, sha256 } from '../utils/crypto';

export interface CreateSessionParams {
  userId: string;
  deviceId: string;
  ip: string;
  userAgent: string;
  isRememberMe?: boolean;
  riskScore: number;
  trustedDevice: boolean;
  requiresStepUp?: boolean;
}

export class SessionService {
  private config = getConfig();

  /**
   * Create a new session
   * Returns session ID and cookie string
   */
  async createSession(params: CreateSessionParams): Promise<{ sessionId: string; cookie: string }> {
    const maxAge = params.isRememberMe 
      ? this.config.session.rememberMaxAge 
      : this.config.session.maxAge;

    const expiresAt = new Date(Date.now() + maxAge * 1000);

    // Create session in database
    const result = await query<Session>(
      `INSERT INTO sessions 
       (user_id, device_id, ip_address, user_agent, expires_at, is_remember_me, risk_score, trusted_device, requires_step_up)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        params.userId,
        params.deviceId,
        params.ip,
        params.userAgent,
        expiresAt,
        params.isRememberMe || false,
        params.riskScore,
        params.trustedDevice,
        params.requiresStepUp || false,
      ]
    );

    const session = result.rows[0];

    // Generate signed session cookie
    const cookieValue = this.signSessionId(session.id);
    const cookie = this.serializeCookie(cookieValue, maxAge);

    return {
      sessionId: session.id,
      cookie,
    };
  }

  /**
   * Validate and retrieve session from cookie
   */
  async validateSession(cookieHeader: string | null): Promise<SessionInfo | null> {
    if (!cookieHeader) {
      return null;
    }

    // Parse cookie
    const cookies = parse(cookieHeader);
    const signedSessionId = cookies[this.config.cookie.name];

    if (!signedSessionId) {
      return null;
    }

    // Verify signature and extract session ID
    const sessionId = this.verifySessionId(signedSessionId);
    if (!sessionId) {
      return null;
    }

    // Get session from database
    const result = await query<Session>(
      `SELECT s.*, u.email, u.email_verified, u.totp_enabled, u.require_webauthn,
              d.is_trusted as device_trusted
       FROM sessions s
       JOIN users u ON s.user_id = u.id
       JOIN device_fingerprints d ON s.device_id = d.id
       WHERE s.id = $1 AND s.expires_at > NOW()`,
      [sessionId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const row = result.rows[0] as any;

    // Update last activity
    await this.updateLastActivity(sessionId);

    return {
      session_id: row.id,
      user: {
        id: row.user_id,
        email: row.email,
        email_verified: row.email_verified,
        totp_enabled: row.totp_enabled,
        require_webauthn: row.require_webauthn,
      },
      device: {
        id: row.device_id,
        trusted: row.device_trusted,
      },
      expires_at: row.expires_at,
      requires_step_up: row.requires_step_up,
    };
  }

  /**
   * Invalidate a specific session
   */
  async invalidateSession(sessionId: string): Promise<void> {
    await query(
      `DELETE FROM sessions WHERE id = $1`,
      [sessionId]
    );
  }

  /**
   * Invalidate all sessions for a user
   */
  async invalidateAllUserSessions(userId: string): Promise<void> {
    await query(
      `DELETE FROM sessions WHERE user_id = $1`,
      [userId]
    );
  }

  /**
   * Invalidate all sessions except current
   */
  async invalidateOtherSessions(userId: string, currentSessionId: string): Promise<void> {
    await query(
      `DELETE FROM sessions WHERE user_id = $1 AND id != $2`,
      [userId, currentSessionId]
    );
  }

  /**
   * Get all active sessions for a user
   */
  async getUserSessions(userId: string): Promise<Array<{
    id: string;
    created_at: Date;
    last_activity_at: Date;
    ip_address: string;
    user_agent: string;
    is_current: boolean;
  }>> {
    const result = await query(
      `SELECT id, created_at, last_activity_at, ip_address, user_agent
       FROM sessions
       WHERE user_id = $1 AND expires_at > NOW()
       ORDER BY last_activity_at DESC`,
      [userId]
    );

    return result.rows.map((row: any) => ({
      ...row,
      is_current: false, // Will be set by caller if needed
    }));
  }

  /**
   * Set step-up requirement for session
   * Used when user attempts sensitive operation
   */
  async requireStepUp(sessionId: string): Promise<void> {
    await query(
      `UPDATE sessions SET requires_step_up = true WHERE id = $1`,
      [sessionId]
    );
  }

  /**
   * Clear step-up requirement after successful re-authentication
   */
  async clearStepUp(sessionId: string): Promise<void> {
    await query(
      `UPDATE sessions SET requires_step_up = false WHERE id = $1`,
      [sessionId]
    );
  }

  /**
   * Update session last activity timestamp
   */
  private async updateLastActivity(sessionId: string): Promise<void> {
    // Use async query without awaiting to avoid blocking
    query(
      `UPDATE sessions SET last_activity_at = NOW() WHERE id = $1`,
      [sessionId]
    ).catch(err => {
      console.error('Failed to update session activity:', err);
    });
  }

  /**
   * Clean up expired sessions
   * Should be called periodically (cron job)
   */
  async cleanupExpiredSessions(): Promise<number> {
    const result = await query(
      `DELETE FROM sessions WHERE expires_at < NOW()`
    );
    return result.rowCount || 0;
  }

  /**
   * Sign session ID with HMAC
   */
  private signSessionId(sessionId: string): string {
    const signature = crypto
      .createHmac('sha256', this.config.cookie.secret)
      .update(sessionId)
      .digest('hex');
    
    return `${sessionId}.${signature}`;
  }

  /**
   * Verify session ID signature
   * Returns session ID if valid, null otherwise
   */
  private verifySessionId(signedSessionId: string): string | null {
    const parts = signedSessionId.split('.');
    if (parts.length !== 2) {
      return null;
    }

    const [sessionId, signature] = parts;

    const expectedSignature = crypto
      .createHmac('sha256', this.config.cookie.secret)
      .update(sessionId)
      .digest('hex');

    if (!timingSafeEqual(signature, expectedSignature)) {
      return null;
    }

    return sessionId;
  }

  /**
   * Serialize session cookie
   */
  private serializeCookie(value: string, maxAge: number): string {
    return serialize(this.config.cookie.name, value, {
      httpOnly: true, // Prevent JavaScript access
      secure: process.env.NODE_ENV === 'production', // HTTPS only in production
      sameSite: 'strict', // CSRF protection
      maxAge,
      path: '/',
    });
  }

  /**
   * Generate logout cookie (expires immediately)
   */
  getLogoutCookie(): string {
    return serialize(this.config.cookie.name, '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 0,
      path: '/',
    });
  }
}

// Singleton instance
let sessionService: SessionService | null = null;

export function getSessionService(): SessionService {
  if (!sessionService) {
    sessionService = new SessionService();
  }
  return sessionService;
}

